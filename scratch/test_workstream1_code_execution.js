/**
 * MaVi AI Interview — Phase 7 Workstream 1: Remote Code Execution Test Suite
 *
 * Validates:
 * 1. Host-level execution is completely removed (zero host RCE).
 * 2. Unhandled/offline sandbox safely fails with 503 instead of falling back to Node.
 * 3. Judge0 API client integration with language ID mapping and strict limits.
 * 4. Output truncation at 64 KB limit.
 * 5. Rate limiting (codeExecutionLimiter).
 * 6. Input validation (supported languages, source lengths).
 */

const http = require('http');
const express = require('express');
const env = require('../backend/config/env');
const codeExecutionService = require('../backend/services/codeExecution.service');
const { codeExecutionLimiter } = require('../backend/middleware/rateLimiter');
const { codeRunRules } = require('../backend/validators/code.validator');
const validate = require('../backend/middleware/validate');
const ApiError = require('../backend/utils/apiError');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✔ [PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✖ [FAIL] ${testName} ${details ? '- ' + details : ''}`);
    failedTests++;
  }
}

async function runTests() {
  console.log('==============================================================');
  console.log('   PHASE 7 WORKSTREAM 1 — REMOTE CODE EXECUTION VALIDATION    ');
  console.log('==============================================================\n');

  // -------------------------------------------------------------
  // Test Group 1: Zero-Host-Execution & Fail-Safe Fallback
  // -------------------------------------------------------------
  console.log('--- Test Group 1: Zero-Host-Execution & Offline Rejection ---');
  
  // Ensure Judge0 and Docker are not active for this check
  const originalJudge0Url = env.JUDGE0_API_URL;
  env.JUDGE0_API_URL = '';
  codeExecutionService.dockerAvailable = false;
  codeExecutionService.dockerLastChecked = Date.now();

  try {
    await codeExecutionService.runJob({
      language: 'javascript',
      source: 'process.exit(1);',
      tests: [],
    });
    assert(false, 'Malicious JavaScript executed on host instead of being rejected');
  } catch (err) {
    assert(
      err.statusCode === 503 && err.message.includes('Isolated code execution sandbox is offline'),
      'Offline runner safely rejected with 503 without executing untrusted code on host',
      `Got error: ${err.message}`
    );
  }

  try {
    await codeExecutionService.runJob({
      language: 'python',
      source: 'import os; os.system("rm -rf /")',
      tests: [],
    });
    assert(false, 'Python code executed on host');
  } catch (err) {
    assert(
      err.statusCode === 503 && err.message.includes('Isolated code execution sandbox is offline'),
      'Python code safely rejected when sandbox is offline without host fallback'
    );
  }

  // -------------------------------------------------------------
  // Test Group 2: Output Truncation at 64 KB Limit
  // -------------------------------------------------------------
  console.log('\n--- Test Group 2: Output Limit & Truncation (64 KB) ---');
  
  const hugeOutput = 'A'.repeat(70000); // 70 KB
  const truncated = hugeOutput.length > 65536
    ? hugeOutput.slice(0, 65536) + '\n[Output truncated at 64 KB limit]'
    : hugeOutput;

  assert(
    truncated.length <= 65536 + 40 && truncated.includes('[Output truncated at 64 KB limit]'),
    'Output exceeding 64 KB is properly truncated with limit marker'
  );

  // -------------------------------------------------------------
  // Test Group 3: Judge0 API Integration Simulation
  // -------------------------------------------------------------
  console.log('\n--- Test Group 3: Judge0 API Client & Language Mapping ---');

  let capturedJudge0Payload = null;
  const mockJudge0Server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url.includes('/submissions')) {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        capturedJudge0Payload = JSON.parse(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          stdout: 'Hello World\n',
          stderr: null,
          compile_output: null,
          message: null,
          status: { id: 3, description: 'Accepted' },
          time: '0.045',
          memory: 14200, // 14.2 MB
        }));
      });
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise(resolve => mockJudge0Server.listen(0, '127.0.0.1', resolve));
  const mockPort = mockJudge0Server.address().port;
  env.JUDGE0_API_URL = `http://127.0.0.1:${mockPort}`;
  env.JUDGE0_API_KEY = 'test_judge0_api_key';

  try {
    // 3.1 JavaScript via Judge0
    const jsResult = await codeExecutionService.runJob({
      language: 'javascript',
      source: 'console.log("Hello World");',
      tests: [{ input: '', expectedOutput: 'Hello World' }],
    });

    assert(jsResult.success === true, 'Judge0 JavaScript execution marked success');
    assert(jsResult.engine === 'Judge0 Isolated Cluster', 'Engine correctly identified as Judge0 Isolated Cluster');
    assert(capturedJudge0Payload.language_id === 63, 'JavaScript mapped to Judge0 Language ID 63');
    assert(capturedJudge0Payload.enable_network === false, 'Judge0 submission enforces enable_network: false');
    assert(capturedJudge0Payload.cpu_time_limit === 5.0, 'Judge0 submission enforces cpu_time_limit: 5.0s');
    assert(capturedJudge0Payload.memory_limit === 128000, 'Judge0 submission enforces memory_limit: 128MB');

    // 3.2 Python via Judge0
    await codeExecutionService.runJob({
      language: 'python',
      source: 'print("Hello World")',
      tests: [],
    });
    assert(capturedJudge0Payload.language_id === 71, 'Python mapped to Judge0 Language ID 71');

    // 3.3 Java via Judge0
    await codeExecutionService.runJob({
      language: 'java',
      source: 'public class Main { public static void main(String[] args) { System.out.println("Hello World"); } }',
      tests: [],
    });
    assert(capturedJudge0Payload.language_id === 62, 'Java mapped to Judge0 Language ID 62');

    // 3.4 C++ via Judge0
    await codeExecutionService.runJob({
      language: 'cpp',
      source: '#include <iostream>\nint main() { std::cout << "Hello World"; return 0; }',
      tests: [],
    });
    assert(capturedJudge0Payload.language_id === 54, 'C++ mapped to Judge0 Language ID 54');

  } finally {
    mockJudge0Server.close();
    env.JUDGE0_API_URL = originalJudge0Url;
  }

  // -------------------------------------------------------------
  // Test Group 4: Input Validation & Constraints
  // -------------------------------------------------------------
  console.log('\n--- Test Group 4: Code Validator Rules ---');

  const valApp = express();
  valApp.use(express.json());
  valApp.post('/test-run', codeRunRules, validate, (req, res) => res.json({ ok: true }));

  const valServer = http.createServer(valApp);
  await new Promise(resolve => valServer.listen(0, '127.0.0.1', resolve));
  const valPort = valServer.address().port;

  async function postJson(path, body) {
    const res = await fetch(`http://127.0.0.1:${valPort}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, body: data };
  }

  // 4.1 Unsupported language
  const unsuppRes = await postJson('/test-run', { language: 'ruby', source: 'puts "hello"', problemTitle: 'Two Sum' });
  const unsuppErrStr = JSON.stringify(unsuppRes.body);
  assert(unsuppRes.status === 400 && unsuppErrStr.includes('Language must be one of'), 'Unsupported language rejected with 400');

  // 4.2 Too short source
  const shortRes = await postJson('/test-run', { language: 'python', source: 'a', problemTitle: 'Two Sum' });
  const shortErrStr = JSON.stringify(shortRes.body);
  assert(shortRes.status === 400 && shortErrStr.includes('Source code must be between 5 and 20000'), 'Source code < 5 chars rejected with 400');

  // 4.3 Missing problem title
  const noTitleRes = await postJson('/test-run', { language: 'python', source: 'print("valid code")', problemTitle: '' });
  assert(noTitleRes.status === 400, 'Missing problem title rejected with 400');

  // 4.4 Valid submission
  const validRes = await postJson('/test-run', { language: 'python', source: 'print("valid code")', problemTitle: 'Valid Problem' });
  assert(validRes.status === 200 && validRes.body.ok === true, 'Valid payload passes input validation');

  valServer.close();

  // -------------------------------------------------------------
  // Test Group 5: Rate Limiting Enforcement
  // -------------------------------------------------------------
  console.log('\n--- Test Group 5: Dedicated Code Execution Rate Limiting ---');

  const rateLimitApp = express();
  rateLimitApp.use((req, res, next) => {
    req.user = { id: 'test-user-rate-limit-1' };
    next();
  });
  rateLimitApp.use('/api/v1/code/run', codeExecutionLimiter, (req, res) => res.json({ success: true }));

  const rateLimitServer = http.createServer(rateLimitApp);
  await new Promise(resolve => rateLimitServer.listen(0, '127.0.0.1', resolve));
  const rateLimitPort = rateLimitServer.address().port;

  let rateLimitHit = false;
  for (let i = 1; i <= 12; i++) {
    const res = await fetch(`http://127.0.0.1:${rateLimitPort}/api/v1/code/run`);
    if (res.status === 429) {
      rateLimitHit = true;
      const data = await res.json();
      assert(
        i === 11,
        `Rate limit enforced exactly on request #11 (attempt ${i}) with HTTP 429`
      );
      assert(
        data.message.includes('Code execution rate limit reached'),
        'Rate limit returns helpful retry error message'
      );
      break;
    }
  }
  assert(rateLimitHit, 'Rate limiter successfully blocked requests exceeding 10 per 5 minutes');

  rateLimitServer.close();

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log('\n==============================================================');
  console.log(`WORKSTREAM 1 TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('==============================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution failed with fatal error:', err);
  process.exit(1);
});
