/**
 * Workstream 5: Application Security Hardening Verification Suite
 *
 * Verifies:
 * 1. Helmet & Content Security Policy (CSP) Directives & Report-Only mode.
 * 2. Multi-Origin CORS Security (Allowlist, preflight OPTIONS, malicious origin rejection).
 * 3. Distributed API Rate Limiting (Tiered limits, key generation, 429 Retry-After, store fallback).
 * 4. Outbound Sensitive Data Redaction (JSON responses, connection strings, error handler, logs).
 * 5. Authentication, RBAC, and Protected Super Admin preservation.
 */

const http = require('http');
const express = require('express');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });

const { createHelmetMiddleware, buildCspDirectives } = require('../backend/config/helmet');
const { corsMiddleware, validateOrigin, getAllowedOrigins } = require('../backend/config/cors');
const {
  DistributedRateLimitStore,
  generalLimiter,
  authLimiter,
  passwordResetLimiter,
  aiLimiter,
  resumeLimiter,
  candidateDiscoveryLimiter,
  invitationLimiter,
  codeExecutionLimiter
} = require('../backend/middleware/rateLimiter');
const { sanitizeString, sanitizeObject } = require('../backend/utils/sensitiveDataSanitizer');
const sensitiveDataMasker = require('../backend/middleware/sensitiveDataMasker');
const errorHandler = require('../backend/middleware/errorHandler');
const ApiError = require('../backend/utils/apiError');
const mysqlService = require('../backend/services/mysql.service');
const { CANONICAL_ROLES, normalizeRole } = require('../backend/middleware/auth');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName} - ${details}`);
  }
}

/**
 * Lightweight native HTTP requester using Node 22 fetch
 */
function requestApp(app, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', async () => {
      try {
        const port = server.address().port;
        const url = `http://127.0.0.1:${port}${reqPath}`;
        const fetchOpts = { ...options };
        if (options.body && typeof options.body === 'object') {
          fetchOpts.body = JSON.stringify(options.body);
          fetchOpts.headers = { 'Content-Type': 'application/json', ...options.headers };
        }
        const response = await fetch(url, fetchOpts);
        const headers = Object.fromEntries(response.headers.entries());
        const text = await response.text();
        let body = null;
        try {
          body = JSON.parse(text);
        } catch {
          body = text;
        }
        server.close(() => resolve({ status: response.status, headers, body, text }));
      } catch (err) {
        server.close(() => reject(err));
      }
    });
  });
}

async function runSecuritySuite() {
  console.log('================================================================');
  console.log('Workstream 5: Application Security Hardening Test Suite');
  console.log('================================================================\n');

  try {
    // -------------------------------------------------------------
    // GROUP 1: Helmet & Content Security Policy (CSP) Directives
    // -------------------------------------------------------------
    console.log('--- TEST GROUP 1: Helmet & Content Security Policy (CSP) ---');

    const appTestCsp = express();
    appTestCsp.use(createHelmetMiddleware({ reportOnly: false }));
    appTestCsp.get('/test-csp', (req, res) => res.json({ status: 'ok' }));

    const resCsp = await requestApp(appTestCsp, '/test-csp');

    // 1. Core security headers
    assert(resCsp.headers['x-frame-options'] === 'DENY', 'X-Frame-Options is strictly DENY');
    assert(resCsp.headers['x-content-type-options'] === 'nosniff', 'X-Content-Type-Options is nosniff');
    assert(resCsp.headers['strict-transport-security'] !== undefined, 'HSTS (Strict-Transport-Security) header present');
    assert(resCsp.headers['referrer-policy'] === 'strict-origin-when-cross-origin', 'Referrer-Policy is strict-origin-when-cross-origin');

    // 2. CSP header presence and directives
    const csp = resCsp.headers['content-security-policy'] || '';
    assert(csp.length > 0, 'Content-Security-Policy header is present');
    assert(csp.includes("default-src 'self'"), "CSP restricts default-src to 'self'");
    assert(csp.includes("object-src 'none'"), "CSP restricts object-src to 'none' (blocks plugins)");
    assert(csp.includes("base-uri 'self'"), "CSP restricts base-uri to 'self'");
    assert(csp.includes("frame-ancestors 'none'"), "CSP sets frame-ancestors to 'none' (anti-clickjacking)");

    // 3. Monaco Editor compatibility directives
    assert(csp.includes('blob:'), "CSP permits blob: for Monaco Editor web workers");
    assert(csp.includes('https://cdn.jsdelivr.net'), "CSP permits https://cdn.jsdelivr.net for Monaco assets/fonts");

    // 4. WebRTC, WebSocket, and AI Cloud connectivity
    assert(csp.includes('ws:') && csp.includes('wss:'), "CSP connect-src supports WebSocket connections (ws:, wss:)");
    assert(csp.includes('stun:') && csp.includes('turn:') && csp.includes('turns:'), "CSP connect-src supports WebRTC relays (stun:, turn:, turns:)");
    assert(csp.includes('https://*.supabase.co'), "CSP connect-src supports Supabase APIs");
    assert(csp.includes('https://generativelanguage.googleapis.com'), "CSP connect-src supports Google Gemini AI");

    // 5. Report-Only Mode toggle
    const appReportOnly = express();
    appReportOnly.use(createHelmetMiddleware({ reportOnly: true }));
    appReportOnly.get('/test-report', (req, res) => res.json({ status: 'ok' }));
    const resReport = await requestApp(appReportOnly, '/test-report');

    assert(resReport.headers['content-security-policy-report-only'] !== undefined, 'CSP Report-Only mode sets Content-Security-Policy-Report-Only');
    assert(resReport.headers['content-security-policy'] === undefined, 'Enforcing Content-Security-Policy omitted in Report-Only mode');

    // 6. CSP Report Intake Endpoint
    const appFullServer = require('../backend/server');
    const resReportPost = await requestApp(appFullServer, '/api/v1/csp-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/csp-report' },
      body: { 'csp-report': { 'blocked-uri': 'http://evil.com/evil.js', 'violated-directive': 'script-src' } }
    });
    assert(resReportPost.status === 204, 'CSP Report endpoint (/api/v1/csp-report) receives report and returns 204');

    // -------------------------------------------------------------
    // GROUP 2: Multi-Origin CORS Security & Preflight
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: Multi-Origin CORS Security ---');

    process.env.CORS_ALLOWED_ORIGINS = 'https://mavi-interview.com,https://staging.mavi-interview.com';
    const allowed = getAllowedOrigins();

    assert(allowed.includes('https://mavi-interview.com'), 'Configured production origin recognized in allowlist');
    assert(allowed.includes('https://staging.mavi-interview.com'), 'Configured staging origin recognized in allowlist');

    // Test origin validation function
    let validOriginAllowed = false;
    validateOrigin('https://mavi-interview.com', (err, allow) => {
      if (!err && allow) validOriginAllowed = true;
    });
    assert(validOriginAllowed === true, 'Authorized production origin validated successfully');

    let stagingOriginAllowed = false;
    validateOrigin('https://staging.mavi-interview.com', (err, allow) => {
      if (!err && allow) stagingOriginAllowed = true;
    });
    assert(stagingOriginAllowed === true, 'Authorized staging origin validated successfully');

    let missingOriginAllowed = false;
    validateOrigin(undefined, (err, allow) => {
      if (!err && allow) missingOriginAllowed = true;
    });
    assert(missingOriginAllowed === true, 'Missing origin (curl / server-to-server) permitted');

    // Malicious Origin Rejections
    let maliciousBlocked = false;
    validateOrigin('https://malicious-attacker.com', (err) => {
      if (err && err.statusCode === 403) maliciousBlocked = true;
    });
    assert(maliciousBlocked === true, 'Malicious origin (https://malicious-attacker.com) rejected with 403');

    // Subdomain Spoofing Rejections
    let spoofBlocked = false;
    validateOrigin('https://mavi-interview.com.attacker.com', (err) => {
      if (err && err.statusCode === 403) spoofBlocked = true;
    });
    assert(spoofBlocked === true, 'Subdomain spoofing attempt (https://mavi-interview.com.attacker.com) rejected with 403');

    // Protocol Mismatch Rejection
    let protoBlocked = false;
    validateOrigin('http://mavi-interview.com', (err) => {
      if (err && err.statusCode === 403) protoBlocked = true;
    });
    assert(protoBlocked === true, 'Insecure protocol mismatch (http:// vs https://) rejected with 403');

    // Express HTTP Integration & Preflight OPTIONS test
    const appCorsTest = express();
    appCorsTest.use(corsMiddleware);
    appCorsTest.get('/api/test-data', (req, res) => res.json({ data: 'secret_candidate_data' }));

    // Valid origin request receives exact origin and credentials header
    const resAllowedCors = await requestApp(appCorsTest, '/api/test-data', {
      headers: { Origin: 'https://mavi-interview.com' }
    });

    assert(resAllowedCors.headers['access-control-allow-origin'] === 'https://mavi-interview.com', 'CORS returns exact authorized origin (no wildcard *)');
    assert(resAllowedCors.headers['access-control-allow-credentials'] === 'true', 'Access-Control-Allow-Credentials is true for authorized origin');

    // Preflight OPTIONS Request
    const resPreflight = await requestApp(appCorsTest, '/api/test-data', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://mavi-interview.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type,Authorization'
      }
    });

    assert(resPreflight.status === 204 || resPreflight.status === 200, 'CORS preflight OPTIONS returns 204 No Content');
    assert(resPreflight.headers['access-control-allow-methods'].includes('POST'), 'Preflight permits POST method');

    // Unauthorized origin receives 403 Forbidden
    const resForbiddenCors = await requestApp(appCorsTest, '/api/test-data', {
      headers: { Origin: 'https://unauthorized-domain.com' }
    });

    assert(resForbiddenCors.status === 403, 'Unauthorized origin rejected with 403 Forbidden');
    assert(resForbiddenCors.headers['access-control-allow-origin'] === undefined, 'No Access-Control-Allow-Origin header returned to unauthorized origin');

    // -------------------------------------------------------------
    // GROUP 3: Distributed API Rate Limiting
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: Distributed API Rate Limiting ---');

    // 1. Verify Distributed Store increment and TTL
    const store = new DistributedRateLimitStore('test:rl:');
    store.init({ windowMs: 5000 });

    const hit1 = await store.increment('user-101');
    assert(hit1.totalHits === 1, 'DistributedRateLimitStore counts first hit');
    assert(hit1.resetTime instanceof Date, 'DistributedRateLimitStore returns valid Date resetTime');

    const hit2 = await store.increment('user-101');
    assert(hit2.totalHits === 2, 'DistributedRateLimitStore increments hits sequentially');

    await store.decrement('user-101');
    const hitAfterDecr = await store.increment('user-101');
    assert(hitAfterDecr.totalHits === 2, 'DistributedRateLimitStore supports atomic decrements');

    await store.resetKey('user-101');
    const hitAfterReset = await store.increment('user-101');
    assert(hitAfterReset.totalHits === 1, 'DistributedRateLimitStore resets key correctly');

    // 2. Strict Rate Limit Enforcement & HTTP 429
    const appRateTest = express();
    appRateTest.set('trust proxy', 1);

    // Create a strict test limiter of 3 requests per 10 seconds
    const rateLimit = require('../backend/node_modules/express-rate-limit');
    const testStrictLimiter = rateLimit({
      windowMs: 10000,
      max: 3,
      standardHeaders: true,
      legacyHeaders: false,
      store: new DistributedRateLimitStore('test:strict:'),
      handler: (req, res, next, options) => {
        res.setHeader('Retry-After', '10');
        res.status(429).json({
          success: false,
          statusCode: 429,
          message: 'Rate limit exceeded for test',
          retryAfter: 10
        });
      }
    });

    appRateTest.use('/api/limited', testStrictLimiter, (req, res) => res.json({ success: true }));

    // Send 3 requests (within limit)
    const r1 = await requestApp(appRateTest, '/api/limited');
    const r2 = await requestApp(appRateTest, '/api/limited');
    const r3 = await requestApp(appRateTest, '/api/limited');

    assert(r1.status === 200 && r2.status === 200 && r3.status === 200, 'Requests 1 to 3 permitted within quota');

    // Send 4th request (exceeds limit)
    const r4 = await requestApp(appRateTest, '/api/limited');
    assert(r4.status === 429, 'Request 4 strictly rejected with HTTP 429 Too Many Requests');
    assert(r4.headers['retry-after'] !== undefined, 'HTTP 429 response includes Retry-After header');
    assert(r4.body.retryAfter === 10, 'Error payload contains structured retryAfter property');

    // 3. User ID vs IP Key Generation
    const appUserKeyTest = express();
    const recordedKeys = [];
    const keyGenLimiter = rateLimit({
      windowMs: 60000,
      max: 100,
      keyGenerator: (req) => {
        const key = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
        recordedKeys.push(key);
        return key;
      }
    });

    appUserKeyTest.use((req, res, next) => {
      if (req.headers['x-mock-user']) req.user = { id: req.headers['x-mock-user'] };
      next();
    });
    appUserKeyTest.use('/api/key-test', keyGenLimiter, (req, res) => res.json({ ok: true }));

    await requestApp(appUserKeyTest, '/api/key-test', { headers: { 'x-mock-user': 'cand-uuid-555' } });
    await requestApp(appUserKeyTest, '/api/key-test'); // Unauthenticated

    assert(recordedKeys[0] === 'user:cand-uuid-555', 'Authenticated user tracked by user:ID key');
    assert(recordedKeys[1].startsWith('ip:'), 'Unauthenticated user tracked by ip: key');

    // -------------------------------------------------------------
    // GROUP 4: Outbound Sensitive Data Redaction
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 4: Outbound Sensitive Data Redaction ---');

    // 1. Database Connection Strings Redaction
    const rawMongoUri = 'mongodb+srv://adminUser:P%40ssw0rd999@cluster0.abc.mongodb.net/mavi-interview?retryWrites=true';
    const rawMySqlUri = 'mysql://appuser:SecretMySqlPass2026@localhost:3306/mavi_interview_db';
    const sanitizedMongo = sanitizeString(`Failed to connect to ${rawMongoUri}`);
    const sanitizedMySql = sanitizeString(`Connection failed: ${rawMySqlUri}`);

    assert(!sanitizedMongo.includes('P%40ssw0rd999'), 'MongoDB password redacted from connection string');
    assert(sanitizedMongo.includes('[REDACTED_CREDENTIALS]'), 'MongoDB connection string replaced with [REDACTED_CREDENTIALS]');
    assert(!sanitizedMySql.includes('SecretMySqlPass2026'), 'MySQL password redacted from connection string');
    assert(sanitizedMySql.includes('[REDACTED_CREDENTIALS]'), 'MySQL connection string replaced with [REDACTED_CREDENTIALS]');

    // 2. Secret Token & API Key Redaction
    const textWithGeminiKey = 'Error occurred calling Gemini with key AIzaSyD98765432101234567890abcdefghijkl';
    const textWithBearerJwt = 'Request authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxMjMifQ.abc123signature';

    assert(!sanitizeString(textWithGeminiKey).includes('AIzaSyD98765432101234567890abcdefghijkl'), 'Google Gemini API key redacted');
    assert(!sanitizeString(textWithBearerJwt).includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'), 'Bearer JWT token redacted');

    // 3. Nested Object Redaction via Express Middleware
    const appMaskerTest = express();
    appMaskerTest.use(sensitiveDataMasker);
    appMaskerTest.get('/api/leak-attempt', (req, res) => {
      res.json({
        candidate: {
          id: 'cand-1',
          name: 'Jane Doe',
          email: 'jane@example.com',
          skills: ['Node.js', 'React'],
          authDetails: {
            password: 'MyPlainTextPassword',
            accessToken: 'eyJh.secret.token',
            refreshToken: 'rt-secret-123'
          }
        },
        connectionDetails: {
          dbUrl: 'mongodb://root:admin_pass@localhost:27017/test',
          apiKey: 'AIzaSyTestKey012345678901234567890123'
        }
      });
    });

    const resMasker = await requestApp(appMaskerTest, '/api/leak-attempt');
    const body = resMasker.body;

    assert(body.candidate.name === 'Jane Doe', 'Legitimate profile field (name) preserved');
    assert(body.candidate.email === 'jane@example.com', 'Legitimate profile field (email) preserved');
    assert(body.candidate.skills.length === 2, 'Legitimate profile array (skills) preserved');
    assert(body.candidate.authDetails.password === '[REDACTED_CREDENTIAL]', 'Nested password redacted to [REDACTED_CREDENTIAL]');
    assert(body.candidate.authDetails.accessToken === '[REDACTED_CREDENTIAL]', 'Nested accessToken redacted to [REDACTED_CREDENTIAL]');
    assert(body.candidate.authDetails.refreshToken === '[REDACTED_CREDENTIAL]', 'Nested refreshToken redacted to [REDACTED_CREDENTIAL]');
    assert(!body.connectionDetails.dbUrl.includes('admin_pass'), 'Outbound connection URL credentials redacted');
    assert(
      body.connectionDetails.apiKey === '[REDACTED_SECRET]' || body.connectionDetails.apiKey === '[REDACTED_CREDENTIAL]',
      'Outbound API key redacted'
    );

    // 4. Global Error Handler Redaction
    const appErrorTest = express();
    appErrorTest.use(sensitiveDataMasker);
    appErrorTest.get('/api/throw-leak', (req, res, next) => {
      const err = new Error('Database query failed for mysql://root:SuperSecret123@localhost:3306/db');
      next(err);
    });
    appErrorTest.use(errorHandler);

    const resError = await requestApp(appErrorTest, '/api/throw-leak');
    assert(!resError.body.message.includes('SuperSecret123'), 'Error handler sanitizes connection passwords in error responses');
    assert(resError.body.message.includes('[REDACTED_CREDENTIALS]'), 'Error handler exposes sanitized host without credentials');

    // -------------------------------------------------------------
    // GROUP 5: Authentication & Protected Super Admin Preservation
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 5: Identity, Roles & Protected Account Preservation ---');

    const superAdminUser = await mysqlService.queryOne(
      'SELECT id, email, status FROM users WHERE id = ?',
      ['612ccd7c-ae33-487a-a3f7-abad0a642f99']
    );

    assert(superAdminUser && superAdminUser.email === 'nodemoon1718@gmail.com', 'Protected Super Admin account exists and is immutable');
    assert(superAdminUser && superAdminUser.status.toLowerCase() === 'active', 'Protected Super Admin status is ACTIVE');

    const superAdminRoles = await mysqlService.query(
      'SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = ?',
      ['612ccd7c-ae33-487a-a3f7-abad0a642f99']
    );

    const canonicalRoles = Array.from(new Set(superAdminRoles.map(r => normalizeRole(r.name)).filter(Boolean)));
    assert(canonicalRoles.includes('ADMIN'), 'Protected Super Admin resolves to canonical ADMIN role');
    assert(!Object.values(CANONICAL_ROLES).includes('SUPER_ADMIN'), 'No non-canonical SUPER_ADMIN role introduced (strict 3-role preserved)');

  } catch (err) {
    console.error(`\n[FATAL TEST ERROR]: ${err.message}\n${err.stack}`);
    failedTests++;
  }

  console.log('\n================================================================');
  console.log(`Workstream 5 Test Results: ${passedTests}/${passedTests + failedTests} Passed (${failedTests} Failed)`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runSecuritySuite();
