const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const crypto = require('crypto');
const CodeSubmission = require('../models/CodeSubmission');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const SUPPORTED_LANGUAGES = {
  javascript: {
    extension: 'js',
    image: 'node:20-bullseye',
    command: (filename) => `node ${filename}`,
    fallback: true,
  },
  python: {
    extension: 'py',
    image: 'python:3.12-slim',
    command: (filename) => `python ${filename}`,
  },
  java: {
    extension: 'java',
    image: 'openjdk:21-slim',
    command: (filename) => `javac ${filename} && java Main`,
  },
  cpp: {
    extension: 'cpp',
    image: 'gcc:latest',
    command: (filename) => `g++ -O2 ${filename} -o /workspace/main && /workspace/main`,
  },
};

class CodeExecutionService {
  constructor() {
    this.queue = [];
    this.isProcessing = false;
    this.tempRoot = path.join(__dirname, '..', 'tmp');
    fs.mkdirSync(this.tempRoot, { recursive: true });
  }

  async executeCode(userId, { language, source, problemTitle, tests = [] }) {
    if (!SUPPORTED_LANGUAGES[language]) {
      throw ApiError.badRequest('Unsupported language');
    }

    const executionResult = await this.enqueue({ language, source, tests });
    const record = await CodeSubmission.create({
      userId,
      problemTitle,
      language,
      source,
      testCases: executionResult.testResults.map((test) => ({
        input: test.input,
        expectedOutput: test.expectedOutput,
        hidden: test.hidden,
        passed: test.passed,
        output: test.output,
      })),
      execution: {
        success: executionResult.success,
        output: executionResult.output,
        error: executionResult.error,
        elapsedMs: executionResult.elapsedMs,
        memoryUsage: executionResult.memoryUsage,
      },
    });

    return {
      submissionId: record._id,
      language,
      problemTitle,
      success: executionResult.success,
      output: executionResult.output,
      error: executionResult.error,
      elapsedMs: executionResult.elapsedMs,
      memoryUsage: executionResult.memoryUsage,
      testResults: executionResult.testResults,
    };
  }

  enqueue(job) {
    return new Promise((resolve, reject) => {
      this.queue.push({ job, resolve, reject });
      this.processQueue();
    });
  }

  async processQueue() {
    if (this.isProcessing || this.queue.length === 0) return;
    this.isProcessing = true;

    const { job, resolve, reject } = this.queue.shift();
    try {
      const result = await this.runJob(job);
      resolve(result);
    } catch (error) {
      reject(error);
    } finally {
      this.isProcessing = false;
      setImmediate(() => this.processQueue());
    }
  }

  async runJob({ language, source, tests }) {
    const config = SUPPORTED_LANGUAGES[language];
    const id = crypto.randomUUID();
    const jobDir = path.join(this.tempRoot, `code-${Date.now()}-${id}`);
    fs.mkdirSync(jobDir, { recursive: true });

    const sourceFilename = language === 'java' ? 'Main.java' : `main.${config.extension}`;
    const sourcePath = path.join(jobDir, sourceFilename);
    fs.writeFileSync(sourcePath, source, 'utf8');

    const startTimestamp = Date.now();
    const testResults = [];
    let overallOutput = '';
    let overallError = null;
    let success = true;
    let memoryUsage = '200MB';

    try {
      for (const test of tests.length > 0 ? tests : [{ input: '', expectedOutput: '' }]) {
        const execution = await this.runContainer({
          language,
          jobDir,
          filename: sourceFilename,
          stdin: test.input || '',
          timeoutMs: 10000,
        });

        const passed = typeof test.expectedOutput === 'string'
          ? execution.output.trim() === test.expectedOutput.trim()
          : false;

        testResults.push({
          input: test.input || '',
          expectedOutput: test.expectedOutput || '',
          hidden: Boolean(test.hidden),
          output: execution.output,
          passed,
          error: execution.error,
          elapsedMs: execution.elapsedMs,
        });

        if (!execution.success) {
          success = false;
          overallError = execution.error;
          break;
        }

        if (tests.length === 0) {
          overallOutput = execution.output;
        }
      }
    } finally {
      this.cleanupDirectory(jobDir);
    }

    const elapsedMs = Date.now() - startTimestamp;

    if (!success) {
      return {
        success: false,
        output: overallOutput,
        error: overallError || 'Execution failed',
        elapsedMs,
        memoryUsage,
        testResults,
      };
    }

    const visibleResults = testResults.map((result) => ({
      input: result.input,
      expectedOutput: result.expectedOutput,
      hidden: result.hidden,
      output: result.output,
      passed: result.passed,
    }));

    return {
      success: true,
      output: visibleResults.length === 1 && tests.length === 0 ? visibleResults[0].output : undefined,
      error: null,
      elapsedMs,
      memoryUsage,
      testResults: visibleResults,
    };
  }

  async runContainer({ language, jobDir, filename, stdin, timeoutMs }) {
    const config = SUPPORTED_LANGUAGES[language];
    const entryCommand = config.command(filename);
    const dockerArgs = [
      'run',
      '--rm',
      '-i',
      '--network',
      'none',
      '--memory',
      '256m',
      '--pids-limit',
      '64',
      '-v',
      `${jobDir}:/workspace`,
      '-w',
      '/workspace',
      config.image,
      'sh',
      '-c',
      `${entryCommand}`,
    ];

    const result = await this.executeProcess('docker', dockerArgs, stdin, timeoutMs);
    if (result.success) return result;

    if (config.fallback && process.env.NODE_ENV !== 'production') {
      logger.warn('Docker execution failed, falling back to local execution for JavaScript');
      return await this.executeLocalJS({ jobDir, filename, stdin, timeoutMs });
    }

    return result;
  }

  executeProcess(command, args, stdin, timeoutMs) {
    return new Promise((resolve) => {
      const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      let finished = false;
      const timer = setTimeout(() => {
        if (!finished) {
          finished = true;
          child.kill('SIGKILL');
          resolve({ success: false, output: stdout.trim(), error: 'Execution timed out', elapsedMs: timeoutMs });
        }
      }, timeoutMs);

      child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
      child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

      child.on('error', (error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve({ success: false, output: stdout.trim(), error: error.message, elapsedMs: Date.now() - (Date.now() - timeoutMs) });
      });

      child.on('close', (code) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        const outputText = stdout.trim();
        const errorText = stderr.trim();
        if (code !== 0) {
          return resolve({ success: false, output: outputText, error: errorText || `Process exited with code ${code}`, elapsedMs: Date.now() - (Date.now() - timeoutMs) });
        }
        return resolve({ success: true, output: outputText, error: null, elapsedMs: Date.now() - (Date.now() - timeoutMs) });
      });

      if (stdin) {
        child.stdin.write(stdin);
      }
      child.stdin.end();
    });
  }

  async executeLocalJS({ jobDir, filename, stdin, timeoutMs }) {
    const scriptPath = path.join(jobDir, filename);
    return this.executeProcess('node', [scriptPath], stdin, timeoutMs);
  }

  cleanupDirectory(directoryPath) {
    try {
      if (fs.existsSync(directoryPath)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
      }
    } catch (error) {
      logger.warn(`Failed to cleanup code execution temp directory: ${directoryPath}`);
    }
  }
}

module.exports = new CodeExecutionService();
