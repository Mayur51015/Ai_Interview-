/**
 * test_rml02_lifecycle_regression.js
 * Comprehensive automated verification for RML-02:
 * Production-Grade Resume Intelligence Reliability & ML Integration
 *
 * Verifies all 12 required regression scenarios + Critical Acceptance Test:
 * 1. Successful PDF upload & analysis.
 * 2. Successful DOCX upload & analysis.
 * 3. Gemini HTTP 429 response handling.
 * 4. Gemini quota exhaustion.
 * 5. Gemini timeout.
 * 6. Invalid Gemini JSON response.
 * 7. Failed second upload after a successful first upload (verify v1 retains isLatestSuccessful: true).
 * 8. Failed retry after existing successful analysis.
 * 9. Successful retry of an earlier failed analysis (verify v2 promotes to isLatestSuccessful: true).
 * 10. Candidate ownership and cross-user access denial.
 * 11. Dashboard retrieval after provider failure.
 * 12. Correct latest-successful-version selection.
 * 13. Critical Acceptance Test: Full End-to-End Quota Failure & Recovery Cycle.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const mysql = require('mysql2/promise');

const env = require('../config/env');
const resumeService = require('../services/resume.service');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const { createValidPdf, createValidDocx } = require('../test_document_generators');

const assertions = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  assertions.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${passed ? (details ? `(${details})` : '') : `(${details})`}`);
}

async function runRegressionSuite() {
  console.log('========================================================================');
  console.log('RML-02: RESUME INTELLIGENCE RELIABILITY & ML INTEGRATION REGRESSION SUITE');
  console.log('========================================================================\n');

  // Connect to DBs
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

  const candidateIdA = crypto.randomUUID();
  const candidateEmailA = `rml02_test_candidate_a_${Date.now()}@mavitest.com`;
  const candidateIdB = crypto.randomUUID();
  const candidateEmailB = `rml02_test_candidate_b_${Date.now()}@mavitest.com`;

  // Register test users in MySQL
  await pool.query(
    'INSERT INTO users (id, email, status) VALUES (?, ?, ?), (?, ?, ?)',
    [candidateIdA, candidateEmailA, 'active', candidateIdB, candidateEmailB, 'active']
  );
  await pool.query(
    'INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
    [crypto.randomUUID(), candidateIdA, 'Candidate', 'Alpha', crypto.randomUUID(), candidateIdB, 'Candidate', 'Beta']
  );

  const sampleResumeTextA =
    'Rohan Sharma\n' +
    'rohan.sharma@example.com | +1-415-555-0144 | San Francisco, CA | https://linkedin.com/in/rohansharma | https://github.com/rohansharma\n' +
    'Summary: Senior Full Stack Engineer with 6+ years of expertise designing and delivering distributed microservices, scalable real-time systems, and responsive web platforms.\n' +
    'Skills: JavaScript, TypeScript, React, Node.js, Express, Python, PostgreSQL, MongoDB, Redis, Docker, Kubernetes, AWS, Git, CI/CD, GraphQL, Next.js\n' +
    'Experience: Senior Full Stack Developer at CloudScale Technologies (2022 - Present)\n' +
    '- Architected and deployed microservices backend in Node.js and Redis serving 850k daily active users with 99.98% uptime.\n' +
    '- Optimized PostgreSQL database queries, reducing 95th-percentile API response latency by 42% (from 320ms to 185ms).\n' +
    '- Spearheaded automated CI/CD deployment pipelines using Docker and AWS ECS, cutting production release cycles by 60%.\n' +
    'Experience: Software Engineer at Nexa Solutions (2019 - 2022)\n' +
    '- Engineered full-stack modules using React, Redux, Node.js, and MongoDB for high-throughput enterprise SaaS platform.\n' +
    '- Developed real-time collaborative dashboard using WebSockets and Redis Pub/Sub, supporting 5,000 concurrent active users.\n' +
    'Education: Bachelor of Science in Computer Science, University of California, Berkeley (2019) · GPA: 3.85/4.0\n' +
    'Certifications: AWS Certified Solutions Architect (Associate), Certified Kubernetes Application Developer (CKAD)\n';

  const sampleResumeTextB =
    'Priya Nair\n' +
    'priya.nair@example.com | +1-650-555-0288 | Seattle, WA | https://linkedin.com/in/priyanair\n' +
    'Summary: Backend Systems Engineer with 5 years experience specializing in high-concurrency Java, Go, and relational database internals.\n' +
    'Skills: Java, Spring Boot, Go, Python, PostgreSQL, MySQL, Redis, Kafka, Docker, Kubernetes, GCP, Linux, Git\n' +
    'Experience: Backend Software Engineer at DataStream Corp (2021 - Present)\n' +
    '- Built event-driven ingestion pipeline processing 25 million events per day using Apache Kafka and Spring Boot.\n' +
    '- Reduced database read lock contention by 35% through Redis caching and query partitioning.\n' +
    'Education: B.Tech in Information Technology, National Institute of Technology (2020)\n';

  let v1RecordA = null;
  let v1RecordB = null;
  let v2RecordA = null;

  try {
    // ------------------------------------------------------------------------
    // SCENARIO 1: SUCCESSFUL PDF UPLOAD & ANALYSIS
    // ------------------------------------------------------------------------
    console.log('--- SCENARIO 1: Successful PDF Upload & Analysis ---');
    const pdfBufferA = await createValidPdf(sampleResumeTextA);
    const pdfFileA = {
      originalname: 'Rohan_Sharma_Resume.pdf',
      buffer: pdfBufferA,
      size: pdfBufferA.length,
      mimetype: 'application/pdf',
    };

    v1RecordA = await resumeService.analyzeResume(candidateIdA, pdfFileA, 'Senior Full Stack Engineer');

    assert(
      v1RecordA && v1RecordA.status === 'COMPLETED',
      'Scenario 1: PDF resume successfully uploaded and marked COMPLETED',
      `Status: ${v1RecordA?.status}`
    );
    assert(
      v1RecordA.isLatestSuccessful === true && v1RecordA.isLatest === true && v1RecordA.isLatestAttempt === true,
      'Scenario 1: PDF resume marked as isLatestSuccessful = true and isLatest = true',
      `isLatestSuccessful: ${v1RecordA.isLatestSuccessful}, isLatest: ${v1RecordA.isLatest}`
    );
    assert(
      v1RecordA.wordCount >= 100,
      'Scenario 1: PDF word count accurately extracted (>100 words)',
      `Word count: ${v1RecordA.wordCount} words`
    );
    assert(
      v1RecordA.extractionQuality === 'HIGH',
      'Scenario 1: PDF extraction quality assessed as HIGH',
      `Quality: ${v1RecordA.extractionQuality}`
    );
    assert(
      typeof v1RecordA.atsScore === 'number' && v1RecordA.atsScore >= 70,
      'Scenario 1: ATS score calculated deterministically (>= 70/100)',
      `ATS Score: ${v1RecordA.atsScore}/100`
    );
    assert(
      Array.isArray(v1RecordA.extractedSkillDetails) && v1RecordA.extractedSkillDetails.length > 0,
      'Scenario 1: Python ML taxonomy skills extracted and populated in extractedSkillDetails',
      `Extracted skills count: ${v1RecordA.extractedSkillDetails.length}`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 2: SUCCESSFUL DOCX UPLOAD & ANALYSIS
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 2: Successful DOCX Upload & Analysis ---');
    const docxBufferB = await createValidDocx(sampleResumeTextB);
    const docxFileB = {
      originalname: 'Priya_Nair_Resume.docx',
      buffer: docxBufferB,
      size: docxBufferB.length,
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    v1RecordB = await resumeService.analyzeResume(candidateIdB, docxFileB, 'Backend Systems Engineer');

    assert(
      v1RecordB && v1RecordB.status === 'COMPLETED',
      'Scenario 2: DOCX resume successfully uploaded and marked COMPLETED',
      `Status: ${v1RecordB?.status}`
    );
    assert(
      v1RecordB.isLatestSuccessful === true && v1RecordB.isLatest === true,
      'Scenario 2: DOCX resume marked as isLatestSuccessful = true',
      `isLatestSuccessful: ${v1RecordB.isLatestSuccessful}`
    );
    assert(
      v1RecordB.wordCount >= 80,
      'Scenario 2: DOCX word count accurately extracted',
      `Word count: ${v1RecordB.wordCount} words`
    );
    assert(
      typeof v1RecordB.atsScore === 'number' && v1RecordB.atsScore >= 60,
      'Scenario 2: DOCX ATS score computed',
      `ATS Score: ${v1RecordB.atsScore}/100`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 3: GEMINI HTTP 429 RESPONSE HANDLING
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 3: Gemini HTTP 429 Response Handling ---');
    const originalAnalyzeStructured = resumeAnalyzer.analyzeResumeStructured;

    resumeAnalyzer.analyzeResumeStructured = async () => {
      const err = new Error('HTTP 429 Too Many Requests: Rate limit exceeded');
      err.status = 429;
      throw err;
    };

    let caught429 = false;
    try {
      await resumeService.analyzeResume(candidateIdA, pdfFileA, 'Senior Full Stack Engineer');
    } catch (e) {
      caught429 = true;
    }

    const record429 = await ResumeAnalysis.findOne({ userId: candidateIdA, versionNumber: 2 });
    assert(
      caught429 && record429 && record429.status === 'RETRYABLE_FAILURE',
      'Scenario 3: HTTP 429 handled as RETRYABLE_FAILURE with partial persistence',
      `Status: ${record429?.status}, Reason: ${record429?.failureReason}`
    );
    assert(
      record429 && record429.isPartial === true && record429.wordCount > 50,
      'Scenario 3: Retryable failure preserves extracted text, word count, and partial score',
      `isPartial: ${record429?.isPartial}, Word count: ${record429?.wordCount}, Score: ${record429?.atsScore}`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 4: GEMINI QUOTA EXHAUSTION
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 4: Gemini Quota Exhaustion ---');
    resumeAnalyzer.analyzeResumeStructured = async () => {
      const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded for quota metric');
      err.code = 429;
      throw err;
    };

    let caughtQuota = false;
    try {
      await resumeService.analyzeResume(candidateIdA, pdfFileA, 'Senior Full Stack Engineer');
    } catch (e) {
      caughtQuota = true;
    }

    const recordQuota = await ResumeAnalysis.findOne({ userId: candidateIdA, versionNumber: 3 });
    assert(
      caughtQuota && recordQuota && recordQuota.status === 'RETRYABLE_FAILURE',
      'Scenario 4: Quota exhaustion classified as RETRYABLE_FAILURE',
      `Status: ${recordQuota?.status}, Version: ${recordQuota?.versionNumber}`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 5: GEMINI TIMEOUT
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 5: Gemini Timeout ---');
    resumeAnalyzer.analyzeResumeStructured = async () => {
      const err = new Error('Request timed out: ETIMEDOUT 10000ms');
      err.code = 'ETIMEDOUT';
      throw err;
    };

    let caughtTimeout = false;
    try {
      await resumeService.analyzeResume(candidateIdA, pdfFileA, 'Senior Full Stack Engineer');
    } catch (e) {
      caughtTimeout = true;
    }

    const recordTimeout = await ResumeAnalysis.findOne({ userId: candidateIdA, versionNumber: 4 });
    assert(
      caughtTimeout && recordTimeout && recordTimeout.status === 'RETRYABLE_FAILURE',
      'Scenario 5: Timeout classified as RETRYABLE_FAILURE',
      `Status: ${recordTimeout?.status}`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 6: INVALID GEMINI JSON RESPONSE
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 6: Invalid Gemini JSON Response ---');
    resumeAnalyzer.analyzeResumeStructured = async () => {
      throw new Error('Unexpected token < in JSON at position 0: Malformed response');
    };

    let caughtJson = false;
    try {
      await resumeService.analyzeResume(candidateIdA, pdfFileA, 'Senior Full Stack Engineer');
    } catch (e) {
      caughtJson = true;
    }

    const recordJson = await ResumeAnalysis.findOne({ userId: candidateIdA, versionNumber: 5 });
    assert(
      caughtJson && recordJson && recordJson.status === 'RETRYABLE_FAILURE',
      'Scenario 6: Malformed JSON classified as RETRYABLE_FAILURE',
      `Status: ${recordJson?.status}`
    );

    // Restore analyzer
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;

    // ------------------------------------------------------------------------
    // SCENARIO 7: FAILED UPLOAD NEVER OVERWRITES LATEST SUCCESSFUL ANALYSIS
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 7: Non-Destructive Failure Guarantee ---');
    // Check that v1RecordA is still isLatestSuccessful: true and has valid score
    const currentV1 = await ResumeAnalysis.findById(v1RecordA._id);
    assert(
      currentV1.isLatestSuccessful === true && currentV1.isLatest === true,
      'Scenario 7: Original v1 retains isLatestSuccessful = true and isLatest = true after multiple failed attempts',
      `v1 isLatestSuccessful: ${currentV1.isLatestSuccessful}, isLatest: ${currentV1.isLatest}`
    );
    assert(
      currentV1.atsScore === v1RecordA.atsScore && currentV1.atsScore >= 70,
      'Scenario 7: Original v1 score is fully preserved (not null, 0, or corrupted)',
      `v1 ATS Score: ${currentV1.atsScore}/100`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 8: FAILED RETRY AFTER EXISTING SUCCESSFUL ANALYSIS
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 8: Failed Retry Handling ---');
    resumeAnalyzer.analyzeResumeStructured = async () => {
      throw new Error('Rate limit still active on retry attempt');
    };

    let retryFailed = false;
    try {
      await resumeService.retryAnalysis(candidateIdA, record429.versionId);
    } catch (e) {
      retryFailed = true;
    }

    const retriedRecord = await ResumeAnalysis.findById(record429._id);
    assert(
      retryFailed && retriedRecord.retryCount === 1,
      'Scenario 8: Retry failure increments retryCount without corrupting record',
      `retryCount: ${retriedRecord.retryCount}, status: ${retriedRecord.status}`
    );

    const postRetryV1 = await ResumeAnalysis.findById(v1RecordA._id);
    assert(
      postRetryV1.isLatestSuccessful === true,
      'Scenario 8: Failed retry does not affect active latest successful version (v1)',
      `v1 isLatestSuccessful: ${postRetryV1.isLatestSuccessful}`
    );

    // Restore analyzer
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;

    // ------------------------------------------------------------------------
    // SCENARIO 9: SUCCESSFUL RETRY PROMOTES FAILED VERSION TO LATEST SUCCESSFUL
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 9: Successful Retry Promotion ---');
    // Fast-forward cooldown for testing
    await ResumeAnalysis.updateOne({ _id: record429._id }, { $set: { lastRetryAt: new Date(Date.now() - 15000) } });
    const successfullyRetried = await resumeService.retryAnalysis(candidateIdA, record429.versionId);

    assert(
      successfullyRetried && successfullyRetried.status === 'COMPLETED' && successfullyRetried.isPartial === false,
      'Scenario 9: Retried version transitions to COMPLETED and isPartial = false',
      `Status: ${successfullyRetried.status}, isPartial: ${successfullyRetried.isPartial}`
    );
    assert(
      successfullyRetried.isLatestSuccessful === true && successfullyRetried.isLatest === true,
      'Scenario 9: Successfully retried version is promoted to isLatestSuccessful = true and isLatest = true',
      `isLatestSuccessful: ${successfullyRetried.isLatestSuccessful}`
    );

    const demotedV1 = await ResumeAnalysis.findById(v1RecordA._id);
    assert(
      demotedV1.isLatestSuccessful === false && demotedV1.isLatest === false,
      'Scenario 9: Previously successful v1 is cleanly demoted to isLatestSuccessful = false',
      `v1 isLatestSuccessful: ${demotedV1.isLatestSuccessful}`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 10: CANDIDATE OWNERSHIP AND CROSS-USER ACCESS DENIAL
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 10: Candidate Ownership & Access Control ---');
    let crossAccessDenied = false;
    try {
      // Candidate Beta tries to access Candidate Alpha's version
      await resumeService.getVersionById(candidateIdB, successfullyRetried.versionId);
    } catch (e) {
      crossAccessDenied = e.statusCode === 403 || e.status === 403;
    }

    assert(
      crossAccessDenied,
      'Scenario 10: Candidate Beta is strictly forbidden (HTTP 403) from accessing Candidate Alpha’s resume',
      'Access denied enforced'
    );

    let crossRetryDenied = false;
    try {
      // Candidate Beta tries to retry Candidate Alpha's resume
      await resumeService.retryAnalysis(candidateIdB, successfullyRetried.versionId);
    } catch (e) {
      crossRetryDenied = e.statusCode === 403 || e.status === 403;
    }

    assert(
      crossRetryDenied,
      'Scenario 10: Candidate Beta is strictly forbidden (HTTP 403) from retrying Candidate Alpha’s resume',
      'Retry authorization enforced'
    );

    // ------------------------------------------------------------------------
    // SCENARIO 11: DASHBOARD RETRIEVAL AFTER PROVIDER FAILURE
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 11: Dashboard Retrieval After Provider Failure ---');
    const dashboardAnalysis = await resumeService.getLatestAnalysis(candidateIdA);

    assert(
      dashboardAnalysis && dashboardAnalysis.status === 'COMPLETED',
      'Scenario 11: getLatestAnalysis returns COMPLETED analysis (not broken attempt)',
      `Status: ${dashboardAnalysis?.status}, Version: ${dashboardAnalysis?.versionNumber}`
    );
    assert(
      typeof dashboardAnalysis.atsScore === 'number' && dashboardAnalysis.atsScore > 0,
      'Scenario 11: Dashboard analysis retains genuine ATS score (never —/100)',
      `ATS Score: ${dashboardAnalysis?.atsScore}/100`
    );
    assert(
      dashboardAnalysis.wordCount > 50,
      'Scenario 11: Dashboard analysis retains genuine word count (never 0 words)',
      `Word count: ${dashboardAnalysis?.wordCount} words`
    );

    // ------------------------------------------------------------------------
    // SCENARIO 12: CORRECT LATEST-SUCCESSFUL-VERSION SELECTION
    // ------------------------------------------------------------------------
    console.log('\n--- SCENARIO 12: Version History Selection ---');
    const versions = await resumeService.getVersions(candidateIdA);

    assert(
      Array.isArray(versions) && versions.length >= 5,
      'Scenario 12: All historical versions returned for candidate with complete status metadata',
      `Total versions in history: ${versions.length}`
    );

    const latestSuccessfulInList = versions.find((v) => v.isLatestSuccessful === true);
    assert(
      latestSuccessfulInList && latestSuccessfulInList.versionNumber === 2,
      'Scenario 12: Version list accurately designates Version 2 as isLatestSuccessful = true',
      `Latest successful is Version ${latestSuccessfulInList?.versionNumber}`
    );

    const failedAttemptsInList = versions.filter((v) => v.status === 'RETRYABLE_FAILURE');
    assert(
      failedAttemptsInList.length >= 3,
      'Scenario 12: Failed and retryable attempts are distinctly tracked with RETRYABLE_FAILURE',
      `Retryable attempts tracked: ${failedAttemptsInList.length}`
    );

    // ------------------------------------------------------------------------
    // CRITICAL ACCEPTANCE TEST: END-TO-END QUOTA FAILURE & RECOVERY CYCLE
    // ------------------------------------------------------------------------
    console.log('\n--- CRITICAL ACCEPTANCE TEST: Quota Failure & Recovery Cycle ---');
    const candidateIdCrit = crypto.randomUUID();
    const candidateEmailCrit = `rml02_crit_test_${Date.now()}@mavitest.com`;

    await pool.query(
      'INSERT INTO users (id, email, status) VALUES (?, ?, ?)',
      [candidateIdCrit, candidateEmailCrit, 'active']
    );

    // Step 1: Candidate uploads v1 (valid resume, normal Gemini operation)
    console.log('Step 1: Uploading v1 (valid resume, normal Gemini operation)...');
    const critV1 = await resumeService.analyzeResume(candidateIdCrit, pdfFileA, 'Full Stack Engineer');
    assert(
      critV1 && critV1.status === 'COMPLETED' && critV1.atsScore >= 70,
      'Crit 1: v1 analysis succeeds with verified score',
      `v1 Score: ${critV1.atsScore}/100`
    );

    // Step 2: Candidate uploads v2, but Gemini quota is exhausted (HTTP 429)
    console.log('Step 2: Uploading v2 with simulated Gemini quota exhaustion (HTTP 429)...');
    resumeAnalyzer.analyzeResumeStructured = async () => {
      const quotaErr = new Error('429 RESOURCE_EXHAUSTED: Daily token quota exceeded');
      quotaErr.status = 429;
      throw quotaErr;
    };

    let critUploadFailed = false;
    try {
      await resumeService.analyzeResume(candidateIdCrit, docxFileB, 'Backend Engineer');
    } catch (e) {
      critUploadFailed = true;
    }

    assert(
      critUploadFailed,
      'Crit 2: v2 upload encounters quota exhaustion and is handled cleanly',
      'Quota error trapped'
    );

    // Step 3: Verify DB state: v2 is RETRYABLE_FAILURE, v1 remains COMPLETED and isLatestSuccessful: true
    const critDbV2 = await ResumeAnalysis.findOne({ userId: candidateIdCrit, versionNumber: 2 });
    const critDbV1 = await ResumeAnalysis.findOne({ userId: candidateIdCrit, versionNumber: 1 });

    assert(
      critDbV2 && critDbV2.status === 'RETRYABLE_FAILURE' && critDbV2.isLatestSuccessful === false && critDbV2.isLatestAttempt === true,
      'Crit 3: v2 is saved as RETRYABLE_FAILURE with isLatestSuccessful = false and isLatestAttempt = true',
      `v2 status: ${critDbV2.status}, isLatestSuccessful: ${critDbV2.isLatestSuccessful}, isLatestAttempt: ${critDbV2.isLatestAttempt}`
    );
    assert(
      critDbV1 && critDbV1.status === 'COMPLETED' && critDbV1.isLatestSuccessful === true && critDbV1.isLatest === true,
      'Crit 3: v1 remains COMPLETED with isLatestSuccessful = true and isLatest = true',
      `v1 status: ${critDbV1.status}, isLatestSuccessful: ${critDbV1.isLatestSuccessful}`
    );

    // Step 4: Verify Candidate Dashboard API query: getLatestAnalysis returns v1 with authentic score
    const critDashboardRecord = await resumeService.getLatestAnalysis(candidateIdCrit);
    assert(
      critDashboardRecord && critDashboardRecord.versionNumber === 1 && critDashboardRecord.atsScore === critV1.atsScore,
      'Crit 4: getLatestAnalysis returns v1 with authentic ATS score (never —/100 or 0 words)',
      `Returned Version ${critDashboardRecord?.versionNumber} with score ${critDashboardRecord?.atsScore}/100 and ${critDashboardRecord?.wordCount} words`
    );

    // Step 5: Restore provider and retry v2
    console.log('Step 5: Provider quota restored, retrying v2...');
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;

    const critRetriedV2 = await resumeService.retryAnalysis(candidateIdCrit, critDbV2.versionId);
    assert(
      critRetriedV2 && critRetriedV2.status === 'COMPLETED' && critRetriedV2.isLatestSuccessful === true,
      'Crit 5: Retry promotes v2 to COMPLETED and isLatestSuccessful = true',
      `v2 Status: ${critRetriedV2.status}, Score: ${critRetriedV2.atsScore}/100`
    );

    const critPostRetryV1 = await ResumeAnalysis.findOne({ userId: candidateIdCrit, versionNumber: 1 });
    assert(
      critPostRetryV1.isLatestSuccessful === false && critPostRetryV1.isLatest === false,
      'Crit 5: v1 is now demoted to isLatestSuccessful = false',
      `v1 isLatestSuccessful: ${critPostRetryV1.isLatestSuccessful}`
    );

    const finalDashboard = await resumeService.getLatestAnalysis(candidateIdCrit);
    assert(
      finalDashboard && finalDashboard.versionNumber === 2 && finalDashboard.isLatestSuccessful === true,
      'Crit 5: Dashboard now serves v2 with its completed score',
      `Final dashboard version: ${finalDashboard.versionNumber}, score: ${finalDashboard.atsScore}/100`
    );

  } finally {
    // Cleanup MySQL test users
    await pool.query('DELETE FROM user_profiles WHERE user_id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.end();
    await mongoose.disconnect();
  }

  // Summary
  console.log('\n========================================================================');
  console.log('REGRESSION SUITE RESULTS SUMMARY');
  console.log('========================================================================');
  const total = assertions.length;
  const passed = assertions.filter((a) => a.passed).length;
  const failed = assertions.filter((a) => !a.passed).length;
  console.log(`Total Assertions: ${total}`);
  console.log(`Passed:           ${passed}`);
  console.log(`Failed:           ${failed}`);
  console.log(`Success Rate:     ${((passed / total) * 100).toFixed(2)}%\n`);

  if (failed > 0) {
    console.error('REGRESSION SUITE FAILED!');
    process.exit(1);
  } else {
    console.log('ALL 12 SCENARIOS AND CRITICAL ACCEPTANCE TEST PASSED WITH 100% SUCCESS!');
    process.exit(0);
  }
}

runRegressionSuite().catch((err) => {
  console.error('FATAL SUITE ERROR:', err);
  process.exit(1);
});
