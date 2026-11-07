const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const CodeSubmission = require('../models/CodeSubmission');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

// Security & Isolation Constraints
const MAX_OUTPUT_BYTES = 64 * 1024; // 64 KB maximum stdout/stderr limit
const DEFAULT_TIMEOUT_MS = 5000;    // 5.0 seconds maximum execution wall-clock time
const MAX_QUEUE_WAIT_MS = 20000;    // 20.0 seconds maximum queue wait time
const MAX_CONCURRENT_JOBS = 3;      // Max concurrent sandboxed runners

const JUDGE0_LANGUAGE_IDS = {
  javascript: parseInt(process.env.JUDGE0_JS_ID, 10) || 63, // Node.js 12.14.0
  typescript: parseInt(process.env.JUDGE0_TS_ID, 10) || 74, // TypeScript 3.7.4
  python: parseInt(process.env.JUDGE0_PY_ID, 10) || 71,     // Python 3.8.1
  java: parseInt(process.env.JUDGE0_JAVA_ID, 10) || 62,     // Java OpenJDK 13.0.1
  cpp: parseInt(process.env.JUDGE0_CPP_ID, 10) || 54,       // C++ GCC 9.2.0
  c: parseInt(process.env.JUDGE0_C_ID, 10) || 50,           // C GCC 9.2.0
  go: parseInt(process.env.JUDGE0_GO_ID, 10) || 60,         // Go 1.13.5
  csharp: parseInt(process.env.JUDGE0_CS_ID, 10) || 51,     // C# Mono 6.6.0
  r: parseInt(process.env.JUDGE0_R_ID, 10) || 80,           // R 4.0.0
  sql: parseInt(process.env.JUDGE0_SQL_ID, 10) || 82,       // SQLite 3.27.2
};

// Pinned, trusted minimal runtime images
const SUPPORTED_LANGUAGES = {
  javascript: {
    extension: 'js',
    image: 'node:20.18.0-alpine3.20',
    command: (filename) => `node /workspace/${filename}`,
  },
  typescript: {
    extension: 'ts',
    image: 'node:20.18.0-alpine3.20',
    command: (filename) => `node /workspace/${filename}`,
  },
  python: {
    extension: 'py',
    image: 'python:3.12.7-alpine3.20',
    command: (filename) => `python3 /workspace/${filename}`,
  },
  java: {
    extension: 'java',
    image: 'eclipse-temurin:21.0.5_11-jre-alpine',
    command: (filename) => `cp /workspace/${filename} /tmp/Main.java && javac /tmp/Main.java && java -cp /tmp Main`,
  },
  cpp: {
    extension: 'cpp',
    image: 'gcc:14.2.0-alpine3.20',
    command: (filename) => `g++ -O2 /workspace/${filename} -o /tmp/main && /tmp/main`,
  },
  c: {
    extension: 'c',
    image: 'gcc:14.2.0-alpine3.20',
    command: (filename) => `gcc -O2 /workspace/${filename} -o /tmp/main && /tmp/main`,
  },
  go: {
    extension: 'go',
    image: 'golang:1.23-alpine3.20',
    command: (filename) => `go run /workspace/${filename}`,
  },
  csharp: {
    extension: 'cs',
    image: 'mcr.microsoft.com/dotnet/sdk:8.0-alpine',
    command: (filename) => `dotnet run /workspace/${filename}`,
  },
  r: {
    extension: 'r',
    image: 'r-base:4.4.1',
    command: (filename) => `Rscript /workspace/${filename}`,
  },
  sql: {
    extension: 'sql',
    image: 'alpine:3.20',
    command: (filename) => `sqlite3 /tmp/db.sqlite < /workspace/${filename}`,
  },
};

function truncateOutput(text) {
  if (!text || typeof text !== 'string') return '';
  if (text.length > MAX_OUTPUT_BYTES) {
    return text.slice(0, MAX_OUTPUT_BYTES) + '\n[Output truncated at 64 KB limit]';
  }
  return text;
}

class CodeExecutionService {
  constructor() {
    this.queue = [];
    this.activeWorkers = 0;
    this.maxConcurrency = MAX_CONCURRENT_JOBS;
    this.tempRoot = path.join(__dirname, '..', 'tmp');
    this.dockerAvailable = null;
    this.dockerLastChecked = 0;

    try {
      fs.mkdirSync(this.tempRoot, { recursive: true });
    } catch {
      // tmp root already exists
    }
  }

  /**
   * Main entry point for executing user code against isolated environments.
   * Untrusted code NEVER executes on the host backend server.
   *
   * @param {string|object} userIdentity - MongoDB ObjectId string or user context { id, mongoId }
   * @param {object} payload - { language, source, problemTitle, tests }
   */
  async executeCode(userIdentity, { language, source, problemTitle, tests = [], input = '' }) {
    if (!SUPPORTED_LANGUAGES[language]) {
      throw ApiError.badRequest(`Unsupported language: ${language}. Supported languages: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`);
    }

    if (!source || typeof source !== 'string' || source.trim().length === 0) {
      throw ApiError.badRequest('Source code is required');
    }

    // Support single stdin string if tests array is not provided
    const effectiveTests = (Array.isArray(tests) && tests.length > 0)
      ? tests
      : [{ input: input || '', expectedOutput: '' }];

    // Resolve identity consistently
    let mongoUserId = null;
    let userUuid = null;

    if (typeof userIdentity === 'string') {
      if (mongoose.Types.ObjectId.isValid(userIdentity)) {
        mongoUserId = userIdentity;
      } else {
        userUuid = userIdentity;
      }
    } else if (userIdentity && typeof userIdentity === 'object') {
      if (userIdentity.mongoId && mongoose.Types.ObjectId.isValid(userIdentity.mongoId)) {
        mongoUserId = userIdentity.mongoId;
      } else if (userIdentity._id && mongoose.Types.ObjectId.isValid(userIdentity._id)) {
        mongoUserId = userIdentity._id;
      }
      userUuid = userIdentity.id || userIdentity.uuid;
    }

    // Attempt Mongo resolution if userUuid is known but mongoUserId is missing
    if (!mongoUserId && userUuid) {
      try {
        const u = await User.findOne({ supabaseId: userUuid }).select('_id');
        if (u) mongoUserId = u._id;
      } catch {
        // Continue without blocking execution
      }
    }

    // Submit to isolated queue
    const executionResult = await this.enqueue({ language, source, tests: effectiveTests });

    let submissionId = null;
    try {
      const record = await CodeSubmission.create({
        userId: mongoUserId || undefined,
        userUuid: userUuid || undefined,
        problemTitle: problemTitle || 'Coding Playground Submission',
        language,
        source,
        testCases: executionResult.testResults.map((test) => ({
          input: test.input,
          expectedOutput: test.expectedOutput,
          hidden: test.hidden,
          passed: test.passed,
          output: truncateOutput(test.output),
        })),
        execution: {
          success: executionResult.success,
          output: truncateOutput(executionResult.output),
          error: truncateOutput(executionResult.error),
          elapsedMs: executionResult.elapsedMs,
          memoryUsage: executionResult.memoryUsage,
        },
      });
      submissionId = record._id;
    } catch (dbErr) {
      logger.warn(`Failed to persist CodeSubmission record: ${dbErr.message}`);
    }

    return {
      submissionId,
      language,
      problemTitle,
      success: executionResult.success,
      output: truncateOutput(executionResult.output),
      error: executionResult.error ? truncateOutput(executionResult.error) : null,
      elapsedMs: executionResult.elapsedMs,
      memoryUsage: executionResult.memoryUsage,
      testResults: executionResult.testResults,
      executionEngine: executionResult.engine,
    };
  }

  enqueue(job) {
    return new Promise((resolve, reject) => {
      this.queue.push({
        job,
        resolve,
        reject,
        enqueuedAt: Date.now(),
      });
      this.processQueue();
    });
  }

  async processQueue() {
    if (this.activeWorkers >= this.maxConcurrency || this.queue.length === 0) {
      return;
    }

    const { job, resolve, reject, enqueuedAt } = this.queue.shift();

    // Check queue timeout
    if (Date.now() - enqueuedAt > MAX_QUEUE_WAIT_MS) {
      reject(ApiError.serviceUnavailable('Code execution queue timeout. System is under peak load.'));
      setImmediate(() => this.processQueue());
      return;
    }

    this.activeWorkers++;

    try {
      const result = await this.runJob(job);
      resolve(result);
    } catch (error) {
      reject(error);
    } finally {
      this.activeWorkers--;
      setImmediate(() => this.processQueue());
    }
  }

  /**
   * Orchestrates job execution using Judge0 API (Primary) or Hardened Isolated Docker Container (Secondary).
   * Strictly disallows host execution fallback.
   */
  async runJob({ language, source, tests }) {
    const isJudge0Configured = Boolean(env.JUDGE0_API_URL && env.JUDGE0_API_URL.trim());
    const isDockerHealthy = await this.checkDockerAvailability();

    if (!isJudge0Configured && !isDockerHealthy) {
      throw ApiError.serviceUnavailable(
        'Isolated code execution sandbox is offline. Untrusted code cannot be executed on the host.'
      );
    }

    if (isJudge0Configured) {
      return this.runViaJudge0({ language, source, tests });
    }

    return this.runViaDocker({ language, source, tests });
  }

  /**
   * Primary Execution Strategy: Remote Judge0 API
   * Runs in an external, isolated sandbox cluster with strict CPU, memory, and network boundaries.
   */
  async runViaJudge0({ language, source, tests }) {
    const languageId = JUDGE0_LANGUAGE_IDS[language];
    if (!languageId) {
      throw ApiError.badRequest(`Language ${language} is not mapped to a Judge0 language ID`);
    }

    const startTimestamp = Date.now();
    const testCasesToRun = tests.length > 0 ? tests : [{ input: '', expectedOutput: '' }];
    const testResults = [];
    let success = true;
    let overallError = null;
    let overallOutput = '';
    let maxMemoryBytes = 0;

    for (const test of testCasesToRun) {
      const submissionPayload = {
        source_code: source,
        language_id: languageId,
        stdin: test.input || '',
        expected_output: test.expectedOutput || undefined,
        cpu_time_limit: 5.0,
        cpu_extra_time: 1.0,
        wall_time_limit: 10.0,
        memory_limit: 128000, // 128 MB
        max_file_size: 1024,
        enable_network: false, // Disallow network access
      };

      const result = await this.callJudge0(submissionPayload);

      // Stream-level memory capping on Judge0 results
      const rawStdout = result.stdout || '';
      const rawStderr = result.stderr || result.compile_output || '';
      const stdout = rawStdout.length > MAX_OUTPUT_BYTES
        ? rawStdout.slice(0, MAX_OUTPUT_BYTES) + '\n[Output truncated at 64 KB limit]'
        : rawStdout;
      const stderr = rawStderr.length > MAX_OUTPUT_BYTES
        ? rawStderr.slice(0, MAX_OUTPUT_BYTES) + '\n[Error output truncated at 64 KB limit]'
        : rawStderr;

      const isPassed = typeof test.expectedOutput === 'string' && test.expectedOutput.length > 0
        ? stdout.trim() === test.expectedOutput.trim()
        : result.status?.id === 3; // 3 = Accepted

      if (result.memory && result.memory > maxMemoryBytes) {
        maxMemoryBytes = result.memory;
      }

      // Check Judge0 status:
      // Status 3: Accepted
      // Status 4: Wrong Answer
      // Status 5: Time Limit Exceeded
      // Status 6: Compilation Error
      // Status 7-11: Runtime Error
      // Status 12: Other Runtime Error / Memory Limit Exceeded
      const hasError = result.status?.id > 3;
      let errorMsg = null;
      if (hasError) {
        if (result.status?.id === 5) {
          errorMsg = 'Time Limit Exceeded (5.0s limit)';
        } else if (result.status?.id === 6) {
          errorMsg = `Compilation Error: ${stderr || result.message || 'Build failed'}`;
        } else if (result.status?.id === 12 || (result.status?.description || '').toLowerCase().includes('memory')) {
          errorMsg = 'Memory Limit Exceeded (128MB limit)';
        } else {
          errorMsg = stderr || result.message || result.status?.description || 'Execution failed';
        }
      }

      testResults.push({
        input: test.input || '',
        expectedOutput: test.expectedOutput || '',
        hidden: Boolean(test.hidden),
        output: stdout,
        passed: isPassed,
        error: errorMsg,
        elapsedMs: Math.round(parseFloat(result.time || 0) * 1000),
      });

      if (hasError && result.status?.id !== 4) { // Status 4 is Wrong Answer (test failure, not crash)
        success = false;
        overallError = errorMsg;
        break;
      } else if (!isPassed) {
        success = false;
      }

      if (testCasesToRun.length === 1 && !test.expectedOutput) {
        overallOutput = stdout;
      }
    }

    const elapsedMs = Date.now() - startTimestamp;
    const memoryUsage = maxMemoryBytes > 0 ? `${Math.round(maxMemoryBytes / 1024)}MB` : '< 128MB';

    return {
      success,
      output: overallOutput || (testResults[0]?.output || ''),
      error: overallError,
      elapsedMs,
      memoryUsage,
      testResults,
      engine: 'Judge0 Isolated Cluster',
    };
  }

  async callJudge0(payload) {
    const baseUrl = env.JUDGE0_API_URL.replace(/\/+$/, '');
    const submitUrl = `${baseUrl}/submissions?base64_encoded=false&wait=true`;

    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    if (env.JUDGE0_API_KEY) {
      headers['X-RapidAPI-Key'] = env.JUDGE0_API_KEY;
      try {
        const urlObj = new URL(env.JUDGE0_API_URL);
        headers['X-RapidAPI-Host'] = urlObj.host;
      } catch {
        // Fall through
      }
    }

    if (env.JUDGE0_AUTH_TOKEN) {
      headers['X-Auth-Token'] = env.JUDGE0_AUTH_TOKEN;
    }

    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(submitUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw ApiError.badGateway('Judge0 authentication failed: Invalid or missing API credentials');
      }

      if (response.status >= 500) {
        const errText = await response.text().catch(() => '');
        throw ApiError.badGateway(`Judge0 cluster internal error (HTTP ${response.status}): ${errText.slice(0, 150)}`);
      }

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Judge0 API returned HTTP ${response.status}: ${errText.slice(0, 200)}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw ApiError.gatewayTimeout('Judge0 execution worker timed out');
      }
      if (err instanceof ApiError) {
        throw err;
      }
      throw ApiError.badGateway(`Failed to execute code via Judge0: ${err.message}`);
    } finally {
      clearTimeout(timeoutTimer);
    }
  }

  /**
   * Secondary Execution Strategy: Local Isolated Docker Runner
   * Enforces non-root execution, dropped capabilities, no-new-privileges, ulimits,
   * CPU, memory, read-only root, no network, and tmpfs boundaries.
   */
  async runViaDocker({ language, source, tests }) {
    const config = SUPPORTED_LANGUAGES[language];
    const id = crypto.randomUUID();
    const jobDir = path.join(this.tempRoot, `sandbox-${Date.now()}-${id}`);
    fs.mkdirSync(jobDir, { recursive: true });

    const sourceFilename = language === 'java' ? 'Main.java' : `main.${config.extension}`;
    const sourcePath = path.join(jobDir, sourceFilename);
    fs.writeFileSync(sourcePath, source, 'utf8');

    const startTimestamp = Date.now();
    const testCasesToRun = tests.length > 0 ? tests : [{ input: '', expectedOutput: '' }];
    const testResults = [];
    let overallOutput = '';
    let overallError = null;
    let success = true;

    try {
      for (const test of testCasesToRun) {
        const execution = await this.spawnDockerContainer({
          language,
          jobDir,
          filename: sourceFilename,
          stdin: test.input || '',
          timeoutMs: DEFAULT_TIMEOUT_MS,
        });

        const passed = typeof test.expectedOutput === 'string' && test.expectedOutput.length > 0
          ? execution.output.trim() === test.expectedOutput.trim()
          : execution.success;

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
        } else if (!passed) {
          success = false;
        }

        if (testCasesToRun.length === 1 && !test.expectedOutput) {
          overallOutput = execution.output;
        }
      }
    } finally {
      this.cleanupDirectory(jobDir);
    }

    const elapsedMs = Date.now() - startTimestamp;

    return {
      success,
      output: overallOutput || (testResults[0]?.output || ''),
      error: overallError,
      elapsedMs,
      memoryUsage: '128MB limit',
      testResults,
      engine: 'Hardened Isolated Docker Sandbox',
    };
  }

  buildDockerArgs({ language, jobDir, filename }) {
    const config = SUPPORTED_LANGUAGES[language];
    const entryCommand = config.command(filename);

    return [
      'run',
      '--rm',
      '-i',
      '--network', 'none',
      '--memory', '128m',
      '--memory-swap', '128m',
      '--cpus', '0.5',
      '--pids-limit', '32',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges:true',
      '--user', '65534:65534',
      '--ulimit', 'nproc=32:32',
      '--ulimit', 'nofile=64:64',
      '--ulimit', 'fsize=5000000:5000000',
      '--read-only',
      '--tmpfs', '/tmp:rw,nosuid,size=16m',
      '-v', `${jobDir}:/workspace:ro`,
      '-w', '/tmp',
      config.image,
      'sh',
      '-c',
      `${entryCommand}`,
    ];
  }

  async spawnDockerContainer({ language, jobDir, filename, stdin, timeoutMs }) {
    const dockerArgs = this.buildDockerArgs({ language, jobDir, filename });

    return new Promise((resolve) => {
      const child = spawn('docker', dockerArgs, { stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      let finished = false;
      let stdoutTruncated = false;
      let stderrTruncated = false;

      const timer = setTimeout(() => {
        if (!finished) {
          finished = true;
          child.kill('SIGKILL');
          resolve({
            success: false,
            output: truncateOutput(stdout.trim()),
            error: 'Execution timed out (5s limit)',
            elapsedMs: timeoutMs,
          });
        }
      }, timeoutMs);

      // Stream-level output protection: caps buffer while data is flowing
      child.stdout.on('data', (chunk) => {
        if (stdout.length < MAX_OUTPUT_BYTES) {
          const remaining = MAX_OUTPUT_BYTES - stdout.length;
          stdout += chunk.toString('utf8', 0, remaining);
          if (chunk.length > remaining) {
            stdoutTruncated = true;
            child.stdout.pause();
          }
        } else if (!stdoutTruncated) {
          stdoutTruncated = true;
          child.stdout.pause();
        }
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < MAX_OUTPUT_BYTES) {
          const remaining = MAX_OUTPUT_BYTES - stderr.length;
          stderr += chunk.toString('utf8', 0, remaining);
          if (chunk.length > remaining) {
            stderrTruncated = true;
            child.stderr.pause();
          }
        } else if (!stderrTruncated) {
          stderrTruncated = true;
          child.stderr.pause();
        }
      });

      child.on('error', (error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve({
          success: false,
          output: truncateOutput(stdout.trim()),
          error: `Sandbox execution error: ${error.message}`,
          elapsedMs: timeoutMs,
        });
      });

      child.on('close', (code) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        let outputText = stdout.trim();
        let errorText = stderr.trim();

        if (stdoutTruncated) {
          outputText += '\n[Output truncated at 64 KB limit]';
        }
        if (stderrTruncated) {
          errorText += '\n[Error output truncated at 64 KB limit]';
        }

        if (code !== 0) {
          return resolve({
            success: false,
            output: outputText,
            error: errorText || `Process exited with code ${code}`,
            elapsedMs: timeoutMs,
          });
        }

        return resolve({
          success: true,
          output: outputText,
          error: null,
          elapsedMs: timeoutMs,
        });
      });

      if (stdin) {
        child.stdin.write(stdin);
      }
      child.stdin.end();
    });
  }

  /**
   * Health-checks Docker availability with a 1.5s bounded probe and 30s cache.
   */
  async checkDockerAvailability() {
    const now = Date.now();
    if (this.dockerAvailable !== null && now - this.dockerLastChecked < 30000) {
      return this.dockerAvailable;
    }

    this.dockerLastChecked = now;

    return new Promise((resolve) => {
      const child = spawn('docker', ['version'], { stdio: ['ignore', 'ignore', 'ignore'] });
      let done = false;

      const timeout = setTimeout(() => {
        if (!done) {
          done = true;
          try { child.kill(); } catch {}
          this.dockerAvailable = false;
          resolve(false);
        }
      }, 1500);

      child.on('close', (code) => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        this.dockerAvailable = code === 0;
        resolve(this.dockerAvailable);
      });

      child.on('error', () => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        this.dockerAvailable = false;
        resolve(false);
      });
    });
  }

  cleanupDirectory(directoryPath) {
    try {
      if (fs.existsSync(directoryPath)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
      }
    } catch (error) {
      logger.warn(`Failed to cleanup temp sandbox directory: ${directoryPath}`);
    }
  }
}

module.exports = new CodeExecutionService();
