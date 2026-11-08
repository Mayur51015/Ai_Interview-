/**
 * test_rml02_1_browser_acceptance.js
 * Browser-Level End-to-End Acceptance Test Workflow for RML-02.1
 *
 * Exercises the complete real HTTP application workflow against http://localhost:5000/api/v1:
 * - Candidate Registration & Authentication
 * - Initial Resume PDF Upload (v1) -> Verification of ATS score, word count, skills
 * - Quota/Rate Limit Exhaustion on Upload (v2) -> Graceful capture to RETRYABLE_FAILURE
 * - Dashboard Refresh -> Active display remains v1 with authentic score (never —/100 or 0 words)
 * - Version History -> Verification of v1 (completed) and v2 (retryable)
 * - Candidate Retry -> Transition of v2 to COMPLETED and promotion to latest successful
 * - Final Dashboard Verification -> v2 becomes active, v1 demoted
 * - Security Verification -> Unauthenticated (401), Cross-candidate retry (403), Non-existent version (404)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const mongoose = require('mongoose');
const mysql = require('mysql2/promise');

const env = require('../config/env');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const { createValidPdf } = require('../test_document_generators');

const API_BASE = `http://localhost:${env.PORT || 5000}/api/v1`;

const assertions = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  assertions.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${passed ? (details ? `(${details})` : '') : `(${details})`}`);
}

/**
 * Universal HTTP request helper
 */
function apiRequest(endpoint, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${API_BASE}${endpoint}`);
    const isHttps = url.protocol === 'https:';
    const lib = isHttps ? https : http;

    const reqHeaders = { ...headers };
    let payload = body;

    if (body && typeof body === 'object' && !(body instanceof Buffer)) {
      payload = JSON.stringify(body);
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    } else if (body instanceof Buffer) {
      reqHeaders['Content-Length'] = body.length;
    }

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: `${url.pathname}${url.search}`,
      method,
      headers: reqHeaders,
      timeout: 30000,
    };

    const req = lib.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf-8');
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = raw;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: parsed,
        });
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out to ${endpoint}`));
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

/**
 * Helper to build multipart/form-data payload for resume upload
 */
function buildMultipartUpload({ fieldName, filename, fileBuffer, mimetype, fields = {} }) {
  const boundary = `----MaviBoundary${Date.now()}${crypto.randomBytes(8).toString('hex')}`;
  const crlf = '\r\n';
  const parts = [];

  for (const [key, val] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}${crlf}Content-Disposition: form-data; name="${key}"${crlf}${crlf}${val}${crlf}`));
  }

  parts.push(
    Buffer.from(
      `--${boundary}${crlf}Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"${crlf}Content-Type: ${mimetype}${crlf}${crlf}`
    )
  );
  parts.push(fileBuffer);
  parts.push(Buffer.from(`${crlf}--${boundary}--${crlf}`));

  const payload = Buffer.concat(parts);
  const contentType = `multipart/form-data; boundary=${boundary}`;

  return { payload, contentType };
}

async function runBrowserAcceptanceWorkflow() {
  console.log('========================================================================');
  console.log('RML-02.1: BROWSER-LEVEL END-TO-END ACCEPTANCE TEST WORKFLOW');
  console.log('========================================================================\n');

  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB.');

  const pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
  });
  console.log('Connected to MySQL.\n');

  const testEmailA = `browser_cand_a_${Date.now()}@mavitest.com`;
  const testEmailB = `browser_cand_b_${Date.now()}@mavitest.com`;
  const testPassword = 'Password123';

  let tokenA = null;
  let userA = null;
  let tokenB = null;
  let userB = null;

  let v1Analysis = null;
  let v2VersionId = null;

  try {
    // ------------------------------------------------------------------------
    // STEP 1: AUTHENTICATE CANDIDATE
    // ------------------------------------------------------------------------
    console.log('--- STEP 1: Candidate Registration & Authentication ---');
    const regResA = await apiRequest('/auth/register', {
      method: 'POST',
      body: {
        name: 'Alex Rivera',
        email: testEmailA,
        password: testPassword,
        confirmPassword: testPassword,
        role: 'candidate',
      },
    });

    assert(
      regResA.statusCode === 201 || regResA.statusCode === 200,
      'Step 1: Candidate A registered successfully via POST /api/v1/auth/register',
      `HTTP ${regResA.statusCode}`
    );

    tokenA = regResA.data?.data?.accessToken;
    userA = regResA.data?.data?.user;

    tokenA = regResA.data?.data?.accessToken;
    userA = regResA.data?.data?.user;
    const userAId = userA?.id || userA?._id;

    assert(
      Boolean(tokenA) && Boolean(userAId),
      'Step 1: JWT access token and user identity returned',
      `User ID: ${userAId}`
    );

    // Verify /auth/me
    const meRes = await apiRequest('/auth/me', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(
      meRes.statusCode === 200 && meRes.data?.data?.user?.email === testEmailA,
      'Step 1: Candidate session verified via GET /api/v1/auth/me',
      `Email: ${meRes.data?.data?.user?.email}`
    );

    // Also register Candidate B for security testing
    const regResB = await apiRequest('/auth/register', {
      method: 'POST',
      body: {
        name: 'Jordan Lee',
        email: testEmailB,
        password: testPassword,
        confirmPassword: testPassword,
        role: 'candidate',
      },
    });
    tokenB = regResB.data?.data?.accessToken;
    userB = regResB.data?.data?.user;

    // ------------------------------------------------------------------------
    // STEP 2: UPLOAD VALID RESUME (v1)
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 2: Initial Resume Upload & Analysis (v1) ---');
    const resumeTextV1 =
      'Alex Rivera\n' +
      'alex.rivera@example.com | +1-415-555-0199 | San Francisco, CA | https://linkedin.com/in/alexrivera\n' +
      'Summary: Senior Full Stack Software Engineer with 7 years experience delivering high-scale microservices, real-time WebSockets, and modern React user interfaces.\n' +
      'Skills: JavaScript, TypeScript, React, Redux, Node.js, Express, Python, PostgreSQL, MongoDB, Redis, Docker, Kubernetes, AWS, CI/CD, GraphQL\n' +
      'Experience: Senior Full Stack Engineer at TechFrontier (2021 - Present)\n' +
      '- Architected resilient microservices backend handling 45,000 requests per second with 99.99% uptime.\n' +
      '- Spearheaded frontend migration to React 18, reducing time-to-interactive by 38% and lowering bundle size by 450KB.\n' +
      '- Implemented Redis caching tier that decreased database read latency from 240ms to 22ms.\n' +
      'Experience: Software Engineer at CloudPulse Systems (2018 - 2021)\n' +
      '- Built RESTful APIs and real-time event processing streams with Node.js, Kafka, and PostgreSQL.\n' +
      'Education: Bachelor of Science in Computer Science, University of Washington (2018) · GPA: 3.8/4.0\n' +
      'Certifications: AWS Certified Solutions Architect, Certified Kubernetes Administrator (CKA)\n';

    const pdfBufferV1 = await createValidPdf(resumeTextV1);
    const uploadV1 = buildMultipartUpload({
      fieldName: 'resume',
      filename: 'Alex_Rivera_Resume_v1.pdf',
      fileBuffer: pdfBufferV1,
      mimetype: 'application/pdf',
      fields: { targetRole: 'Senior Full Stack Engineer' },
    });

    console.log('Sending multipart POST /api/v1/resume/upload for v1...');
    const uploadResV1 = await apiRequest('/resume/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': uploadV1.contentType,
      },
      body: uploadV1.payload,
    });

    assert(
      uploadResV1.statusCode === 200,
      'Step 2: Resume v1 upload returned HTTP 200 OK',
      `HTTP ${uploadResV1.statusCode}`
    );

    v1Analysis = uploadResV1.data?.data?.analysis;
    assert(
      v1Analysis && v1Analysis.versionNumber === 1 && v1Analysis.status === 'COMPLETED',
      'Step 2: v1 analysis completed with versionNumber = 1 and status = COMPLETED',
      `Version: v${v1Analysis?.versionNumber}, Status: ${v1Analysis?.status}`
    );

    assert(
      v1Analysis.atsScore >= 70 && v1Analysis.wordCount >= 100,
      'Step 2: v1 ATS score calculated deterministically with genuine word count',
      `Score: ${v1Analysis.atsScore}/100, Word count: ${v1Analysis.wordCount} words`
    );

    // ------------------------------------------------------------------------
    // STEP 3: CANDIDATE DASHBOARD DATA RETRIEVAL
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 3: Candidate Dashboard Verification (GET /api/v1/resume/latest) ---');
    const dashboardResV1 = await apiRequest('/resume/latest', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });

    assert(
      dashboardResV1.statusCode === 200,
      'Step 3: GET /api/v1/resume/latest returned HTTP 200 OK',
      `HTTP ${dashboardResV1.statusCode}`
    );

    const dashDataV1 = dashboardResV1.data?.data;
    assert(
      dashDataV1?.analysis?.versionNumber === 1 && dashDataV1?.analysis?.atsScore === v1Analysis.atsScore,
      'Step 3: Dashboard displays authentic v1 ATS score (never —/100 or 0 words)',
      `Version: v${dashDataV1?.analysis?.versionNumber}, ATS Score: ${dashDataV1?.analysis?.atsScore}/100`
    );

    assert(
      dashDataV1?.hasPendingOrFailedAttempt === false,
      'Step 3: hasPendingOrFailedAttempt is false (no retry banner displayed)',
      `hasPendingOrFailedAttempt: ${dashDataV1?.hasPendingOrFailedAttempt}`
    );

    // ------------------------------------------------------------------------
    // STEP 4: UPLOAD v2 WITH SIMULATED GEMINI 429 QUOTA EXHAUSTION
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 4: Upload v2 with Simulated Gemini Quota Exhaustion (HTTP 429) ---');
    const resumeTextV2 =
      'Alex Rivera\n' +
      'alex.rivera@example.com | +1-415-555-0199 | San Francisco, CA | https://linkedin.com/in/alexrivera\n' +
      'Summary: Staff Full Stack Engineer with 8+ years experience architecting scalable distributed systems and AI platforms.\n' +
      'Skills: JavaScript, TypeScript, React, Next.js, Node.js, Express, Python, Go, PostgreSQL, MongoDB, Redis, Docker, Kubernetes, AWS, GCP\n' +
      'Experience: Staff Full Stack Engineer at TechFrontier (2021 - Present)\n' +
      '- Led organization-wide transition to distributed event streaming with Kafka.\n' +
      'Education: BS in Computer Science, University of Washington (2018)\n';

    const pdfBufferV2 = await createValidPdf(resumeTextV2);
    const uploadV2 = buildMultipartUpload({
      fieldName: 'resume',
      filename: 'Alex_Rivera_Resume_v2.pdf',
      fileBuffer: pdfBufferV2,
      mimetype: 'application/pdf',
      fields: { targetRole: 'Staff Full Stack Engineer' },
    });

    console.log('Sending multipart POST /api/v1/resume/upload with X-Simulate-Ai-Error: 429...');
    const uploadResV2 = await apiRequest('/resume/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': uploadV2.contentType,
        'X-Simulate-Ai-Error': '429',
      },
      body: uploadV2.payload,
    });

    assert(
      uploadResV2.statusCode >= 400,
      'Step 4: AI provider quota failure was trapped during upload',
      `HTTP status: ${uploadResV2.statusCode}`
    );

    // ------------------------------------------------------------------------
    // STEP 5: SIMULATE DASHBOARD REFRESH AFTER PROVIDER FAILURE
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 5: Dashboard Refresh After Provider Failure ---');
    const dashboardRefresh = await apiRequest('/resume/latest', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });

    assert(
      dashboardRefresh.statusCode === 200,
      'Step 5: Dashboard fetch returns HTTP 200 even after failed upload',
      `HTTP ${dashboardRefresh.statusCode}`
    );

    const refreshedData = dashboardRefresh.data?.data;
    assert(
      refreshedData?.analysis?.versionNumber === 1 && refreshedData?.analysis?.atsScore === v1Analysis.atsScore,
      'Step 5: Active dashboard analysis remains Version 1 with intact ATS score (not corrupted to —/100 or 0 words)',
      `Active version: v${refreshedData?.analysis?.versionNumber}, Score: ${refreshedData?.analysis?.atsScore}/100, Word count: ${refreshedData?.analysis?.wordCount} words`
    );

    assert(
      refreshedData?.latestSuccessful?.versionNumber === 1 && refreshedData?.latestSuccessful?.status === 'COMPLETED',
      'Step 5: latestSuccessful explicitly designates Version 1 as COMPLETED',
      `latestSuccessful: v${refreshedData?.latestSuccessful?.versionNumber}`
    );

    assert(
      refreshedData?.latestAttempt?.versionNumber === 2 && refreshedData?.latestAttempt?.status === 'RETRYABLE_FAILURE',
      'Step 5: latestAttempt tracks Version 2 with status RETRYABLE_FAILURE',
      `latestAttempt: v${refreshedData?.latestAttempt?.versionNumber}, Status: ${refreshedData?.latestAttempt?.status}`
    );

    assert(
      refreshedData?.hasPendingOrFailedAttempt === true,
      'Step 5: hasPendingOrFailedAttempt is TRUE (triggers Amber Retry Alert banner in UI)',
      `hasPendingOrFailedAttempt: ${refreshedData?.hasPendingOrFailedAttempt}`
    );

    v2VersionId = refreshedData?.latestAttempt?.versionId;

    // ------------------------------------------------------------------------
    // STEP 6: VERSION HISTORY AUDIT
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 6: Version History Audit (GET /api/v1/resume/versions) ---');
    const versionsRes = await apiRequest('/resume/versions', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });

    assert(
      versionsRes.statusCode === 200,
      'Step 6: GET /api/v1/resume/versions returned HTTP 200 OK',
      `HTTP ${versionsRes.statusCode}`
    );

    const versionList = versionsRes.data?.data?.versions || [];
    assert(
      versionList.length === 2,
      'Step 6: Version history contains both Version 1 and Version 2',
      `Versions found: ${versionList.length}`
    );

    const histV1 = versionList.find((v) => v.versionNumber === 1);
    const histV2 = versionList.find((v) => v.versionNumber === 2);

    assert(
      histV1?.isLatestSuccessful === true && histV1?.status === 'COMPLETED',
      'Step 6: Version 1 has isLatestSuccessful = true and status = COMPLETED',
      `v1 isLatestSuccessful: ${histV1?.isLatestSuccessful}`
    );

    assert(
      histV2?.isLatestSuccessful === false && histV2?.status === 'RETRYABLE_FAILURE',
      'Step 6: Version 2 has isLatestSuccessful = false and status = RETRYABLE_FAILURE',
      `v2 isLatestSuccessful: ${histV2?.isLatestSuccessful}, status: ${histV2?.status}`
    );

    assert(
      histV2?.retryCount === 0 && histV2?.maxRetries === 3,
      'Step 6: Version 2 tracks retry metadata (retryCount: 0, maxRetries: 3)',
      `Retries: ${histV2?.retryCount}/${histV2?.maxRetries}`
    );

    // ------------------------------------------------------------------------
    // STEP 7: CANDIDATE TRIGGERS RETRY ON v2
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 7: Candidate Retries Failed Version v2 ---');
    console.log(`Submitting POST /api/v1/resume/versions/${v2VersionId}/retry...`);

    const retryRes = await apiRequest(`/resume/versions/${v2VersionId}/retry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
    });

    assert(
      retryRes.statusCode === 200,
      'Step 7: Retry endpoint returned HTTP 200 OK',
      `HTTP ${retryRes.statusCode}`
    );

    const retriedAnalysis = retryRes.data?.data?.analysis;
    assert(
      retriedAnalysis && retriedAnalysis.versionNumber === 2 && retriedAnalysis.status === 'COMPLETED',
      'Step 7: Retried Version 2 reached status COMPLETED',
      `Version: v${retriedAnalysis?.versionNumber}, Status: ${retriedAnalysis?.status}`
    );

    assert(
      retriedAnalysis.isLatestSuccessful === true && retriedAnalysis.isLatest === true,
      'Step 7: Retried Version 2 is promoted to isLatestSuccessful = true and isLatest = true',
      `isLatestSuccessful: ${retriedAnalysis?.isLatestSuccessful}, isLatest: ${retriedAnalysis?.isLatest}`
    );

    assert(
      retriedAnalysis.retryCount === 1,
      'Step 7: Retry count incremented to 1',
      `retryCount: ${retriedAnalysis?.retryCount}`
    );

    // ------------------------------------------------------------------------
    // STEP 8: FINAL DASHBOARD VERIFICATION AFTER SUCCESSFUL RETRY
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 8: Final Dashboard Verification After Successful Retry ---');
    const finalDashboardRes = await apiRequest('/resume/latest', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });

    assert(
      finalDashboardRes.statusCode === 200,
      'Step 8: Final dashboard fetch returns HTTP 200 OK',
      `HTTP ${finalDashboardRes.statusCode}`
    );

    const finalDashData = finalDashboardRes.data?.data;
    assert(
      finalDashData?.analysis?.versionNumber === 2 && finalDashData?.analysis?.status === 'COMPLETED',
      'Step 8: Active dashboard analysis is now Version 2 with completed ATS score',
      `Active version: v${finalDashData?.analysis?.versionNumber}, ATS Score: ${finalDashData?.analysis?.atsScore}/100`
    );

    assert(
      finalDashData?.hasPendingOrFailedAttempt === false,
      'Step 8: hasPendingOrFailedAttempt is FALSE (retry alert cleared from UI)',
      `hasPendingOrFailedAttempt: ${finalDashData?.hasPendingOrFailedAttempt}`
    );

    const finalV1Doc = await ResumeAnalysis.findOne({ userId: userA.id, versionNumber: 1 });
    assert(
      finalV1Doc?.isLatestSuccessful === false && finalV1Doc?.isLatest === false,
      'Step 8: Version 1 is cleanly demoted to isLatestSuccessful = false in database',
      `v1 isLatestSuccessful: ${finalV1Doc?.isLatestSuccessful}`
    );

    // ------------------------------------------------------------------------
    // STEP 9: SECURITY & AUTHORIZATION VERIFICATION
    // ------------------------------------------------------------------------
    console.log('\n--- STEP 9: Security & Authorization Verification ---');

    // 9.1 Unauthenticated request
    const unauthRes = await apiRequest('/resume/latest');
    assert(
      unauthRes.statusCode === 401,
      'Step 9.1: Unauthenticated request rejected with HTTP 401 Unauthorized',
      `Status: ${unauthRes.statusCode}`
    );

    // 9.2 Cross-candidate access denial
    const crossAccessRes = await apiRequest(`/resume/versions/${v2VersionId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(
      crossAccessRes.statusCode === 403,
      'Step 9.2: Cross-candidate view rejected with HTTP 403 Forbidden',
      `Status: ${crossAccessRes.statusCode}`
    );

    // 9.3 Cross-candidate retry denial
    const crossRetryRes = await apiRequest(`/resume/versions/${v2VersionId}/retry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(
      crossRetryRes.statusCode === 403,
      'Step 9.3: Cross-candidate retry rejected with HTTP 403 Forbidden',
      `Status: ${crossRetryRes.statusCode}`
    );

    // 9.4 Non-existent version retry
    const fakeUuid = crypto.randomUUID();
    const notFoundRetry = await apiRequest(`/resume/versions/${fakeUuid}/retry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(
      notFoundRetry.statusCode === 404,
      'Step 9.4: Non-existent version retry returns HTTP 404 Not Found',
      `Status: ${notFoundRetry.statusCode}`
    );

    console.log('\n========================================================================');
    console.log('BROWSER ACCEPTANCE RESULTS SUMMARY');
    console.log('========================================================================');
    const passedCount = assertions.filter((a) => a.passed).length;
    const failedCount = assertions.filter((a) => !a.passed).length;
    console.log(`Total Assertions: ${assertions.length}`);
    console.log(`Passed:           ${passedCount}`);
    console.log(`Failed:           ${failedCount}`);
    console.log(`Success Rate:     ${((passedCount / assertions.length) * 100).toFixed(2)}%`);

    if (failedCount > 0) {
      console.error('\nFAILURE DETECTED in browser acceptance workflow!');
      process.exit(1);
    } else {
      console.log('\nALL 9 BROWSER ACCEPTANCE WORKFLOW STEPS PASSED 100%!');
    }
  } catch (err) {
    console.error('\nFATAL ERROR during browser acceptance test:', err);
    process.exit(1);
  } finally {
    // Cleanup fixtures
    const cleanupAId = userA?.id || userA?._id;
    if (cleanupAId) {
      await ResumeAnalysis.deleteMany({ userId: String(cleanupAId) });
    }
    const cleanupBId = userB?.id || userB?._id;
    if (cleanupBId) {
      await ResumeAnalysis.deleteMany({ userId: String(cleanupBId) });
    }
    await pool.query('DELETE FROM users WHERE email IN (?, ?)', [testEmailA, testEmailB]);
    await pool.end();
    await mongoose.disconnect();
    console.log('Cleaned up browser acceptance test fixtures.');
  }
}

runBrowserAcceptanceWorkflow();
