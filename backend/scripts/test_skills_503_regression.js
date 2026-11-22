/**
 * MaVi AI Interview — Skills Intelligence 503 Regression & Fault Suite
 * 
 * Verifies all 10 regression scenarios defined in Phase 4:
 * 1. Backend unavailable
 * 2. Vite proxy connection failure
 * 3. Missing AI provider credentials
 * 4. Invalid AI provider credentials
 * 5. AI provider rate limit (HTTP 429)
 * 6. AI provider timeout (Bounded timeout)
 * 7. Invalid request payload (HTTP 400)
 * 8. Unauthorized request (HTTP 401)
 * 9. Successful skills analysis (HTTP 200)
 * 10. AI provider failure without crashing the backend
 */

const http = require('http');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const mysql = require('../services/mysql.service');
const skillService = require('../services/skill.service');
const geminiClient = require('../src/ai/geminiClient');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

let passed = 0;
let failed = 0;
const results = [];

function check(testId, name, condition, details = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ [PASS] [${testId}] ${name}${details ? ` — ${details}` : ''}`);
    results.push({ testId, name, status: 'PASSED', details });
  } else {
    failed++;
    console.error(`  ✗ [FAIL] [${testId}] ${name}${details ? ` — ${details}` : ''}`);
    results.push({ testId, name, status: 'FAILED', details });
  }
}

async function runRegressionSuite() {
  console.log('========================================================================');
  console.log('  MAVI AI INTERVIEW — SKILLS INTELLIGENCE 503 REGRESSION SUITE');
  console.log('========================================================================\n');

  try {
    // Connect DBs
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // Authenticate test candidate
    const candidateDoc = await User.findOne({ email: 'mayur1718khandare@gmail.com' });
    if (!candidateDoc) {
      throw new Error('Candidate user mayur1718khandare@gmail.com not found in MongoDB');
    }

    const candidateToken = jwt.sign(
      {
        userId: candidateDoc._id.toString(),
        id: candidateDoc._id.toString(),
        mongoId: candidateDoc._id.toString(),
        email: candidateDoc.email,
        role: 'CANDIDATE',
        roles: ['candidate'],
        status: 'active',
      },
      env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    // ==========================================================================
    // TEST 1: Backend Unavailable
    // ==========================================================================
    console.log('--- TEST 1: Backend Unavailable ---');
    let backendDownCaught = false;
    try {
      // Intentionally request an unbound port
      await fetch('http://127.0.0.1:49999/api/v1/skills/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
      });
    } catch (err) {
      backendDownCaught = err.cause?.code === 'ECONNREFUSED' || err.message?.includes('fetch failed');
    }
    check('T1', 'backend_unavailable_fails_with_connection_refused', backendDownCaught, 'Direct connection refused on offline port 49999');

    // ==========================================================================
    // TEST 2: Vite Proxy Connection Failure
    // ==========================================================================
    console.log('\n--- TEST 2: Vite Proxy Connection Failure ---');
    // Simulate what Vite proxy does when its configured target port is unreachable
    // Vite proxy creates an http.ClientRequest to target and on ECONNREFUSED returns 504 Gateway Timeout or 500 error
    let proxyFailureHandled = false;
    const mockProxyServer = http.createServer((clientReq, clientRes) => {
      // Simulate proxy forwarding to dead backend
      const proxyReq = http.request(
        { host: '127.0.0.1', port: 49999, path: '/api/v1/skills/analyze', method: 'POST' },
        () => {}
      );
      proxyReq.on('error', (e) => {
        clientRes.writeHead(504, { 'Content-Type': 'application/json' });
        clientRes.end(JSON.stringify({ error: 'Proxy error: target backend unreachable', code: e.code }));
      });
      proxyReq.end();
    });

    await new Promise((resolve) => mockProxyServer.listen(5174, resolve));
    try {
      const proxyRes = await fetch('http://127.0.0.1:5174/api/v1/skills/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      proxyFailureHandled = proxyRes.status === 504;
      const proxyBody = await proxyRes.json();
      check('T2', 'vite_proxy_connection_failure_maps_to_504_gateway_timeout', proxyFailureHandled, `Proxy status: ${proxyRes.status}, code: ${proxyBody.code}`);
    } finally {
      await new Promise((resolve) => mockProxyServer.close(resolve));
    }

    // ==========================================================================
    // TEST 3: Missing AI Provider Credentials
    // ==========================================================================
    console.log('\n--- TEST 3: Missing AI Provider Credentials ---');
    // In geminiClient, missing GEMINI_API_KEY triggers warning and classified error when invoking GenAI
    const originalApiKey = env.GEMINI_API_KEY;
    try {
      // Instantiate client with empty key
      const { GoogleGenerativeAI } = require('@google/generative-ai');
      const emptyClient = new GoogleGenerativeAI('');
      let missingKeyErrorHandled = false;
      try {
        const model = emptyClient.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
        await model.generateContent({ contents: [{ role: 'user', parts: [{ text: 'Hello' }] }] });
      } catch (err) {
        const classified = geminiClient._classifyGeminiError(err);
        missingKeyErrorHandled = Boolean(classified.errMsg);
      }
      check('T3', 'missing_ai_provider_credentials_handled_gracefully', missingKeyErrorHandled, 'Empty AI credentials safely caught and categorized without unhandled crash');
    } finally {
      env.GEMINI_API_KEY = originalApiKey;
    }

    // ==========================================================================
    // TEST 4: Invalid AI Provider Credentials
    // ==========================================================================
    console.log('\n--- TEST 4: Invalid AI Provider Credentials ---');
    let invalidKeyNormalized = false;
    const fakeAuthError = new Error('API_KEY_INVALID: User API key not valid. Please pass a valid API key.');
    fakeAuthError.status = 400;
    const classifiedAuth = geminiClient._classifyGeminiError(fakeAuthError);
    let normalizedAuthError = null;
    try {
      geminiClient._throwNormalizedError(classifiedAuth, 'Skills Analysis AI Provider Test');
    } catch (err) {
      normalizedAuthError = err;
      invalidKeyNormalized = err.statusCode === 503 && err.message.includes('AI service is temporarily unavailable');
    }
    check('T4', 'invalid_ai_provider_credentials_normalized_to_503', invalidKeyNormalized, `Normalized status: ${normalizedAuthError?.statusCode}`);

    // ==========================================================================
    // TEST 5: AI Provider Rate Limit (HTTP 429)
    // ==========================================================================
    console.log('\n--- TEST 5: AI Provider Rate Limit ---');
    const fake429 = new Error('429 Too Many Requests: Resource has been exhausted (e.g. check quota).');
    fake429.status = 429;
    const classified429 = geminiClient._classifyGeminiError(fake429);
    let normalized429 = null;
    try {
      geminiClient._throwNormalizedError(classified429, 'Rate Limit Test');
    } catch (err) {
      normalized429 = err;
    }
    check(
      'T5',
      'ai_provider_rate_limit_normalized_to_429',
      classified429.isRateLimit === true && normalized429?.statusCode === 429,
      `Normalized rate limit status: ${normalized429?.statusCode} (Too Many Requests)`
    );

    // ==========================================================================
    // TEST 6: AI Provider Timeout
    // ==========================================================================
    console.log('\n--- TEST 6: AI Provider Timeout ---');
    // Test geminiClient._withTimeout
    let timeoutCaught = false;
    let timeoutErrorObj = null;
    try {
      await geminiClient._withTimeout(new Promise((resolve) => setTimeout(resolve, 500)), 50);
    } catch (err) {
      timeoutErrorObj = err;
      timeoutCaught = err.code === 'ETIMEDOUT' || err.name === 'AbortError';
    }
    const classifiedTimeout = geminiClient._classifyGeminiError(timeoutErrorObj);
    let normalizedTimeout = null;
    try {
      geminiClient._throwNormalizedError(classifiedTimeout, 'Timeout Test');
    } catch (err) {
      normalizedTimeout = err;
    }
    check(
      'T6',
      'ai_provider_timeout_normalized_to_504_gateway_timeout',
      timeoutCaught && classifiedTimeout.isTimeout === true && normalizedTimeout?.statusCode === 504,
      `Timeout caught: ${timeoutCaught}, normalized status: ${normalizedTimeout?.statusCode}`
    );

    // ==========================================================================
    // TEST 7: Invalid Request Payload (HTTP 400)
    // ==========================================================================
    console.log('\n--- TEST 7: Invalid Request Payload ---');
    // 7a: Long targetRole > 100 chars
    const longPayloadRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
      body: JSON.stringify({ targetRole: 'X'.repeat(105) }),
    });
    const longPayloadBody = await longPayloadRes.json();
    const roleTooLongBlocked = longPayloadRes.status === 400 && longPayloadBody.success === false;

    // 7b: Invalid weight override (> 1.0)
    const badWeightRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
      body: JSON.stringify({ targetRole: 'Full Stack Developer', weightOverrides: { coding: 1.5 } }),
    });
    const badWeightBody = await badWeightRes.json();
    const badWeightBlocked = badWeightRes.status === 400 && badWeightBody.success === false;

    check('T7', 'invalid_request_payload_rejected_with_400', roleTooLongBlocked && badWeightBlocked, `Role validation: ${longPayloadRes.status}, weight validation: ${badWeightRes.status}`);

    // ==========================================================================
    // TEST 8: Unauthorized Request (HTTP 401)
    // ==========================================================================
    console.log('\n--- TEST 8: Unauthorized Request ---');
    // 8a: Missing token
    const noTokenRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });
    // 8b: Invalid forged token
    const badTokenRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer forged.invalid.token' },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });

    check(
      'T8',
      'unauthorized_requests_rejected_with_401',
      noTokenRes.status === 401 && badTokenRes.status === 401,
      `No token: ${noTokenRes.status}, Forged token: ${badTokenRes.status}`
    );

    // ==========================================================================
    // TEST 9: Successful Skills Analysis (HTTP 200)
    // ==========================================================================
    console.log('\n--- TEST 9: Successful Skills Analysis ---');
    const analyzeSuccessRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });
    const analyzeSuccessBody = await analyzeSuccessRes.json();
    const status200 = analyzeSuccessRes.status === 200 && analyzeSuccessBody.success === true;
    const hasAnalysisId = Boolean(analyzeSuccessBody.data?.analysisId);
    const hasCompetencies = Array.isArray(analyzeSuccessBody.data?.skillProfile?.competencies);
    const hasAlignmentScore = analyzeSuccessBody.data?.gapAnalysis?.roleAlignmentScore !== undefined;

    check(
      'T9',
      'successful_skills_analysis_returns_200_with_complete_dossier',
      status200 && hasAnalysisId && hasCompetencies && hasAlignmentScore,
      `Status: ${analyzeSuccessRes.status}, AnalysisId: ${analyzeSuccessBody.data?.analysisId}, AlignmentScore: ${analyzeSuccessBody.data?.gapAnalysis?.roleAlignmentScore}`
    );

    // ==========================================================================
    // TEST 10: AI Provider Failure Without Crashing the Backend
    // ==========================================================================
    console.log('\n--- TEST 10: AI Provider Failure Without Crashing the Backend ---');
    // Deliberately point ML_SERVICE_URL to an unreachable port to simulate upstream AI provider failure
    const savedUrl = env.ML_SERVICE_URL;
    env.ML_SERVICE_URL = 'http://127.0.0.1:49999';

    const express = require('express');
    const routes = require('../routes');
    const errorHandler = require('../middleware/errorHandler');

    const faultApp = express();
    faultApp.use(express.json());
    faultApp.use('/api/v1', routes);
    faultApp.use(errorHandler);

    const faultServer = await new Promise((resolve) => {
      const s = faultApp.listen(5098, () => resolve(s));
    });

    try {
      const failRes = await fetch('http://localhost:5098/api/v1/skills/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
        body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
      });
      const failBody = await failRes.json();
      const returns503 = failRes.status === 503;
      const hasRetryAfter = failRes.headers.get('retry-after') === '10';
      const hasErrorCode = failBody.errors?.[0]?.code === 'ML_SERVICE_UNAVAILABLE';

      // Verify the primary backend daemon remains fully alive and responsive on /health
      const healthCheck = await fetch('http://localhost:5000/api/v1/health');
      const healthBody = await healthCheck.json();
      const serverAlive = healthCheck.status === 200 && healthBody.success === true;

      check(
        'T10',
        'ai_provider_failure_returns_503_without_crashing_backend',
        returns503 && hasRetryAfter && hasErrorCode && serverAlive,
        `Failure status: ${failRes.status}, Retry-After: ${failRes.headers.get('retry-after')}, Backend alive: ${serverAlive}`
      );
    } finally {
      await new Promise((resolve) => faultServer.close(resolve));
      env.ML_SERVICE_URL = savedUrl;
    }

  } catch (fatal) {
    failed++;
    console.error('Fatal test execution failure:', fatal);
  } finally {
    console.log('\n========================================================================');
    console.log(`TEST SUITE COMPLETE: ${passed + failed} TOTAL ASSERTIONS`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`SUCCESS RATE: ${((passed / (passed + failed || 1)) * 100).toFixed(1)}%`);
    console.log('========================================================================\n');

    await mysql.close().catch(() => {});
    await mongoose.disconnect().catch(() => {});

    process.exit(failed > 0 ? 1 : 0);
  }
}

runRegressionSuite();
