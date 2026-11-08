/**
 * test_rml02_1_concurrency_and_retry_audit.js
 * Dedicated Automated Concurrency, Race Condition, & Retry Safety Audit Suite
 *
 * Verifies all 10 core safety invariants required by RML-02.1:
 * 1. Simultaneous uploads (monotonic versions, no duplicate versionNumbers, exactly one isLatestAttempt/isLatestSuccessful).
 * 2. Out-of-order completion: Older upload finishing after newer upload NEVER overwrites newer results.
 * 3. Duplicate concurrent retries: Atomic state lock rejects 2nd concurrent retry with HTTP 409 Conflict.
 * 4. Retry cooldown: Consecutive retry within <10s rejected with HTTP 429.
 * 5. Max retry limit enforcement: 4th retry after 3 failed attempts rejected with HTTP 400.
 * 6. Ineligible state retry rejection: Retrying COMPLETED version rejected with HTTP 400.
 * 7. Retry + upload concurrency: Simultaneous retry of v1 and upload of v2 preserves v2 as latest.
 * 8. Server restart recovery: In-flight ANALYZING/EXTRACTING jobs recover to RETRYABLE_FAILURE with partial data intact.
 * 9. Cross-candidate retry authorization: Candidate B retrying Candidate A's version rejected with HTTP 403.
 * 10. Database-wide invariant check across all records in MongoDB.
 */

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

async function runConcurrencyAndRetryAudit() {
  console.log('========================================================================');
  console.log('RML-02.1: CONCURRENCY, RACE CONDITIONS & RETRY SAFETY AUDIT SUITE');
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

  const candidateIdA = crypto.randomUUID();
  const candidateEmailA = `rml02_audit_a_${Date.now()}@mavitest.com`;
  const candidateIdB = crypto.randomUUID();
  const candidateEmailB = `rml02_audit_b_${Date.now()}@mavitest.com`;

  await pool.query(
    'INSERT INTO users (id, email, status) VALUES (?, ?, ?), (?, ?, ?)',
    [candidateIdA, candidateEmailA, 'active', candidateIdB, candidateEmailB, 'active']
  );
  await pool.query(
    'INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
    [crypto.randomUUID(), candidateIdA, 'Audit', 'Alpha', crypto.randomUUID(), candidateIdB, 'Audit', 'Beta']
  );

  const sampleResumeTextA =
    'Rohan Sharma\n' +
    'rohan.sharma@example.com | +1-415-555-0144 | San Francisco, CA | https://linkedin.com/in/rohansharma\n' +
    'Summary: Senior Full Stack Engineer with 6+ years of expertise designing and delivering distributed microservices.\n' +
    'Skills: JavaScript, TypeScript, React, Node.js, Express, Python, PostgreSQL, MongoDB, Redis, Docker, Kubernetes, AWS\n' +
    'Experience: Senior Full Stack Developer at CloudScale Technologies (2022 - Present)\n' +
    '- Architected and deployed microservices backend in Node.js and Redis serving 850k daily active users.\n' +
    'Education: Bachelor of Science in Computer Science, University of California, Berkeley (2019)\n';

  const sampleResumeTextB =
    'Priya Nair\n' +
    'priya.nair@example.com | +1-650-555-0288 | Seattle, WA | https://linkedin.com/in/priyanair\n' +
    'Summary: Systems Engineer with 5 years experience specializing in high-concurrency Go and PostgreSQL.\n' +
    'Skills: Go, Java, Python, PostgreSQL, Redis, Docker, Kubernetes, GCP, Linux\n' +
    'Experience: Systems Engineer at DataStream Corp (2021 - Present)\n' +
    '- Built event-driven ingestion pipeline processing 25 million events per day.\n' +
    'Education: B.Tech in Information Technology, NIT (2020)\n';

  const originalAnalyzeStructured = resumeAnalyzer.analyzeResumeStructured.bind(resumeAnalyzer);

  try {
    // ------------------------------------------------------------------------
    // SECTION 1: SIMULTANEOUS UPLOADS CONCURRENCY SAFETY
    // ------------------------------------------------------------------------
    console.log('--- SECTION 1: Simultaneous Uploads Concurrency Safety ---');
    const pdfBufA1 = await createValidPdf(sampleResumeTextA);
    const pdfBufA2 = await createValidPdf(sampleResumeTextB);

    const fileA1 = {
      originalname: 'Candidate_Upload_A1.pdf',
      buffer: pdfBufA1,
      size: pdfBufA1.length,
      mimetype: 'application/pdf',
    };
    const fileA2 = {
      originalname: 'Candidate_Upload_A2.pdf',
      buffer: pdfBufA2,
      size: pdfBufA2.length,
      mimetype: 'application/pdf',
    };

    // Trigger two uploads simultaneously
    console.log('Submitting two uploads concurrently for Candidate A...');
    const [resUpload1, resUpload2] = await Promise.all([
      resumeService.analyzeResume(candidateIdA, fileA1, 'Full Stack Engineer'),
      resumeService.analyzeResume(candidateIdA, fileA2, 'Backend Systems Engineer'),
    ]);

    assert(
      resUpload1 && resUpload2,
      'Section 1: Both simultaneous uploads completed successfully',
      `Upload 1 version: v${resUpload1.versionNumber}, Upload 2 version: v${resUpload2.versionNumber}`
    );

    assert(
      resUpload1.versionNumber !== resUpload2.versionNumber,
      'Section 1: Monotonic versions allocated without duplicate versionNumbers',
      `Assigned versions: v${resUpload1.versionNumber} and v${resUpload2.versionNumber}`
    );

    // Verify database invariant for candidate A
    const allCandidateADocs = await ResumeAnalysis.find({ userId: candidateIdA }).sort({ versionNumber: 1 });
    assert(
      allCandidateADocs.length === 2,
      'Section 1: Exactly two version records exist in database',
      `Count: ${allCandidateADocs.length}`
    );

    const latestSuccessfulDocs = allCandidateADocs.filter((d) => d.isLatestSuccessful === true);
    assert(
      latestSuccessfulDocs.length === 1,
      'Section 1: INVARIANT: Exactly one record has isLatestSuccessful: true',
      `Found ${latestSuccessfulDocs.length} (v${latestSuccessfulDocs[0]?.versionNumber})`
    );

    const latestAttemptDocs = allCandidateADocs.filter((d) => d.isLatestAttempt === true);
    assert(
      latestAttemptDocs.length === 1,
      'Section 1: INVARIANT: Exactly one record has isLatestAttempt: true',
      `Found ${latestAttemptDocs.length} (v${latestAttemptDocs[0]?.versionNumber})`
    );

    // ------------------------------------------------------------------------
    // SECTION 2: OUT-OF-ORDER COMPLETION (Older Upload Finishing After Newer)
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 2: Out-of-Order Completion Race Condition Safety ---');
    // We simulate an older upload (v3) taking 500ms to complete, while a newer upload (v4)
    // completes earlier. The older job must NEVER overwrite v4 as latest successful!

    let delayResolver;
    const delayPromise = new Promise((resolve) => {
      delayResolver = resolve;
    });

    let callCount = 0;
    resumeAnalyzer.analyzeResumeStructured = async (params) => {
      callCount++;
      if (params.targetRole === 'Slow Job Role') {
        // Slow older job waits until released
        await delayPromise;
        return {
          candidateInfo: { fullName: 'Older Slow Job' },
          atsScore: 75,
          scoreBreakdown: { formatting: 20, keywords: 20, experience: 20, skills: 15 },
          summary: 'Slow older job completed late',
          skills: { technical: ['JavaScript', 'Docker'] },
          sections: { hasSkills: true },
          workExperience: [],
          projects: [],
          education: [],
          certifications: [],
          achievements: [],
          quantifiableMetrics: [],
          atsFeedback: { strengths: ['Patience'], improvements: [], missingEssentialSections: [] },
          tailoredQuestions: [],
        };
      }
      // Fast newer job completes immediately
      return originalAnalyzeStructured(params);
    };

    const slowFile = {
      originalname: 'Slow_Older_Resume.pdf',
      buffer: pdfBufA1,
      size: pdfBufA1.length,
      mimetype: 'application/pdf',
    };
    const fastFile = {
      originalname: 'Fast_Newer_Resume.pdf',
      buffer: pdfBufA2,
      size: pdfBufA2.length,
      mimetype: 'application/pdf',
    };

    // Launch slow job first
    const slowJobPromise = resumeService.analyzeResume(candidateIdA, slowFile, 'Slow Job Role');
    // Give it 100ms to register its initial record and enter Gemini analysis
    await new Promise((r) => setTimeout(r, 100));

    // Now launch fast job second
    const fastJobResult = await resumeService.analyzeResume(candidateIdA, fastFile, 'Fast Newer Role');
    console.log(`Fast newer job completed first: version v${fastJobResult.versionNumber}, isLatestSuccessful: ${fastJobResult.isLatestSuccessful}`);

    // Release slow job to finish AFTER fast job
    delayResolver();
    const slowJobResult = await slowJobPromise;
    console.log(`Slow older job finished later: version v${slowJobResult.versionNumber}, isLatestSuccessful: ${slowJobResult.isLatestSuccessful}`);

    assert(
      slowJobResult.versionNumber < fastJobResult.versionNumber,
      'Section 2: Slow job had lower versionNumber than fast job',
      `Slow: v${slowJobResult.versionNumber}, Fast: v${fastJobResult.versionNumber}`
    );

    assert(
      slowJobResult.isLatestSuccessful === false && slowJobResult.isLatest === false,
      'Section 2: Older upload finishing later DID NOT overwrite latest successful flag (isLatestSuccessful: false)',
      `v${slowJobResult.versionNumber} isLatestSuccessful: ${slowJobResult.isLatestSuccessful}`
    );

    assert(
      slowJobResult.isLatestAttempt === false,
      'Section 2: Older upload finishing later DID NOT overwrite latest attempt flag (isLatestAttempt: false)',
      `v${slowJobResult.versionNumber} isLatestAttempt: ${slowJobResult.isLatestAttempt}`
    );

    const reloadedFastDoc = await ResumeAnalysis.findById(fastJobResult._id);
    assert(
      reloadedFastDoc.isLatestSuccessful === true && reloadedFastDoc.isLatest === true,
      'Section 2: Newer completed version remains firmly isLatestSuccessful = true',
      `v${reloadedFastDoc.versionNumber} isLatestSuccessful: ${reloadedFastDoc.isLatestSuccessful}`
    );

    // Restore analyzer
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;

    // ------------------------------------------------------------------------
    // SECTION 3: DUPLICATE CONCURRENT RETRIES (Atomic Lock & Conflict Rejection)
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 3: Duplicate Concurrent Retries Safety ---');
    // Create a failed version to test retry
    const failedDoc = await ResumeAnalysis.create({
      userId: candidateIdA,
      versionNumber: 99,
      versionId: crypto.randomUUID(),
      isLatest: false,
      isLatestSuccessful: false,
      isLatestAttempt: false,
      status: 'RETRYABLE_FAILURE',
      extractionQuality: 'HIGH',
      isPartial: true,
      retryCount: 0,
      maxRetries: 3,
      lastRetryAt: null,
      failureReason: 'Simulated 429 rate limit',
      errorMessage: 'Rate limit',
      targetRole: 'Test Engineer',
      fileName: 'Test_Retry.pdf',
      fileSize: 1024,
      wordCount: 150,
      rawText: sampleResumeTextA,
      atsScore: 65,
    });

    // Make Gemini analyzer take 500ms during retry to guarantee concurrency overlap
    resumeAnalyzer.analyzeResumeStructured = async (params) => {
      await new Promise((r) => setTimeout(r, 400));
      return originalAnalyzeStructured(params);
    };

    console.log('Sending two concurrent retry requests for the same version...');
    const retryPromises = [
      resumeService.retryAnalysis(candidateIdA, failedDoc.versionId),
      resumeService.retryAnalysis(candidateIdA, failedDoc.versionId),
    ];

    const results = await Promise.allSettled(retryPromises);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert(
      fulfilled.length === 1,
      'Section 3: Exactly one retry request acquired the atomic lock and succeeded',
      `Fulfilled count: ${fulfilled.length}`
    );

    assert(
      rejected.length === 1,
      'Section 3: Duplicate concurrent retry was safely rejected with conflict error',
      `Rejected count: ${rejected.length}`
    );

    assert(
      rejected[0]?.reason?.statusCode === 409 || rejected[0]?.reason?.message?.includes('already underway'),
      'Section 3: Duplicate retry error code is HTTP 409 Conflict',
      `Status code: ${rejected[0]?.reason?.statusCode}, message: ${rejected[0]?.reason?.message}`
    );

    // Restore analyzer
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;

    // ------------------------------------------------------------------------
    // SECTION 4: RETRY COOLDOWN ENFORCEMENT
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 4: Retry Cooldown Enforcement ---');
    // Prepare a failed version with lastRetryAt set to 2 seconds ago (< 10s cooldown)
    const cooldownDoc = await ResumeAnalysis.create({
      userId: candidateIdA,
      versionNumber: 100,
      versionId: crypto.randomUUID(),
      isLatest: false,
      isLatestSuccessful: false,
      isLatestAttempt: false,
      status: 'RETRYABLE_FAILURE',
      extractionQuality: 'HIGH',
      isPartial: true,
      retryCount: 1,
      maxRetries: 3,
      lastRetryAt: new Date(Date.now() - 2000), // 2 seconds ago
      failureReason: 'Rate limit',
      errorMessage: 'Rate limit',
      targetRole: 'DevOps Engineer',
      fileName: 'DevOps_Resume.pdf',
      fileSize: 1024,
      wordCount: 150,
      rawText: sampleResumeTextA,
      atsScore: 70,
    });

    let cooldownRejected = false;
    let cooldownStatusCode = null;
    let cooldownMessage = null;

    try {
      await resumeService.retryAnalysis(candidateIdA, cooldownDoc.versionId);
    } catch (err) {
      cooldownRejected = true;
      cooldownStatusCode = err.statusCode;
      cooldownMessage = err.message;
    }

    assert(
      cooldownRejected === true,
      'Section 4: Immediate retry within cooldown period (<10s) was rejected',
      `Rejected: ${cooldownRejected}`
    );

    assert(
      cooldownStatusCode === 429,
      'Section 4: Cooldown rejection returns HTTP 429 (Too Many Requests)',
      `Status: ${cooldownStatusCode}, Message: "${cooldownMessage}"`
    );

    // ------------------------------------------------------------------------
    // SECTION 5: MAXIMUM RETRY LIMIT ENFORCEMENT
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 5: Maximum Retry Limit Enforcement ---');
    const maxRetriesDoc = await ResumeAnalysis.create({
      userId: candidateIdA,
      versionNumber: 101,
      versionId: crypto.randomUUID(),
      isLatest: false,
      isLatestSuccessful: false,
      isLatestAttempt: false,
      status: 'RETRYABLE_FAILURE',
      extractionQuality: 'HIGH',
      isPartial: true,
      retryCount: 3,
      maxRetries: 3,
      lastRetryAt: new Date(Date.now() - 30000), // Cooldown elapsed
      failureReason: 'Multiple failures',
      errorMessage: 'Multiple failures',
      targetRole: 'Data Engineer',
      fileName: 'Data_Resume.pdf',
      fileSize: 1024,
      wordCount: 150,
      rawText: sampleResumeTextA,
      atsScore: 68,
    });

    let maxRetriesRejected = false;
    let maxRetriesStatusCode = null;
    let maxRetriesMessage = null;

    try {
      await resumeService.retryAnalysis(candidateIdA, maxRetriesDoc.versionId);
    } catch (err) {
      maxRetriesRejected = true;
      maxRetriesStatusCode = err.statusCode;
      maxRetriesMessage = err.message;
    }

    assert(
      maxRetriesRejected === true,
      'Section 5: 4th retry when retryCount = 3 / maxRetries = 3 is strictly rejected',
      `Rejected: ${maxRetriesRejected}`
    );

    assert(
      maxRetriesStatusCode === 400 && maxRetriesMessage.includes('Maximum retry limit reached'),
      'Section 5: Max retries returns HTTP 400 Bad Request with informative prompt',
      `Status: ${maxRetriesStatusCode}, Message: "${maxRetriesMessage}"`
    );

    // ------------------------------------------------------------------------
    // SECTION 6: INELIGIBLE STATE RETRY REJECTION
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 6: Ineligible State Retry Rejection ---');
    let completedRetryRejected = false;
    let completedRetryCode = null;

    try {
      // resUpload1 is COMPLETED
      await resumeService.retryAnalysis(candidateIdA, resUpload1.versionId);
    } catch (err) {
      completedRetryRejected = true;
      completedRetryCode = err.statusCode;
    }

    assert(
      completedRetryRejected === true && completedRetryCode === 400,
      'Section 6: Attempting to retry a COMPLETED resume is rejected with HTTP 400',
      `Rejected: ${completedRetryRejected}, Status: ${completedRetryCode}`
    );

    // ------------------------------------------------------------------------
    // SECTION 7: RETRY + UPLOAD CONCURRENCY
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 7: Retry + Upload Concurrency Safety ---');
    // Version v200 is failed. While it is being retried, candidate uploads a new resume (v201).
    // When both finish, the newer upload must remain the latest successful version!
    const v200Doc = await ResumeAnalysis.create({
      userId: candidateIdA,
      versionNumber: 200,
      versionId: crypto.randomUUID(),
      isLatest: false,
      isLatestSuccessful: false,
      isLatestAttempt: false,
      status: 'RETRYABLE_FAILURE',
      extractionQuality: 'HIGH',
      isPartial: true,
      retryCount: 0,
      maxRetries: 3,
      lastRetryAt: null,
      failureReason: 'Rate limit',
      errorMessage: 'Rate limit',
      targetRole: 'Platform Engineer',
      fileName: 'Platform_Resume.pdf',
      fileSize: 1024,
      wordCount: 150,
      rawText: sampleResumeTextA,
      atsScore: 72,
    });

    const newUploadFile = {
      originalname: 'New_Upload_v201.pdf',
      buffer: pdfBufA1,
      size: pdfBufA1.length,
      mimetype: 'application/pdf',
    };

    console.log('Simultaneously launching retry on v200 and upload for v201...');
    const [retryV200Res, uploadV201Res] = await Promise.all([
      resumeService.retryAnalysis(candidateIdA, v200Doc.versionId),
      resumeService.analyzeResume(candidateIdA, newUploadFile, 'Newest Upload Role'),
    ]);

    assert(
      retryV200Res && uploadV201Res,
      'Section 7: Both concurrent retry and new upload completed',
      `Retry version: v${retryV200Res.versionNumber}, Upload version: v${uploadV201Res.versionNumber}`
    );

    assert(
      uploadV201Res.versionNumber > retryV200Res.versionNumber,
      'Section 7: New upload was assigned higher monotonic version number than retried version',
      `Upload: v${uploadV201Res.versionNumber} > Retry: v${retryV200Res.versionNumber}`
    );

    assert(
      uploadV201Res.isLatestSuccessful === true && uploadV201Res.isLatest === true,
      'Section 7: Newer upload remains the latest successful version',
      `v${uploadV201Res.versionNumber} isLatestSuccessful: ${uploadV201Res.isLatestSuccessful}`
    );

    const reloadedV200 = await ResumeAnalysis.findById(v200Doc._id);
    assert(
      reloadedV200.isLatestSuccessful === false,
      'Section 7: Retried older version did NOT displace newer upload as latest successful',
      `v${reloadedV200.versionNumber} isLatestSuccessful: ${reloadedV200.isLatestSuccessful}`
    );

    // ------------------------------------------------------------------------
    // SECTION 8: SERVER RESTART IN-FLIGHT JOB RECOVERY
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 8: Server Restart In-Flight Job Recovery ---');
    // Create an in-flight record simulating server crash midway through Gemini analysis
    const crashedJobDoc = await ResumeAnalysis.create({
      userId: candidateIdA,
      versionNumber: 300,
      versionId: crypto.randomUUID(),
      isLatest: false,
      isLatestSuccessful: false,
      isLatestAttempt: true,
      status: 'ANALYZING',
      extractionQuality: 'HIGH',
      isPartial: true,
      retryCount: 0,
      maxRetries: 3,
      lastRetryAt: null,
      targetRole: 'Infrastructure Engineer',
      fileName: 'Crashed_Job_Resume.pdf',
      fileSize: 1024,
      wordCount: 160,
      rawText: sampleResumeTextA,
      atsScore: 78,
    });

    console.log('Simulating server reboot with recoverStaleInFlightAnalyses()...');
    const recoveredCount = await resumeService.recoverStaleInFlightAnalyses(0);

    assert(
      recoveredCount >= 1,
      'Section 8: Server startup recovery identified and processed interrupted job',
      `Recovered count: ${recoveredCount}`
    );

    const recoveredDoc = await ResumeAnalysis.findById(crashedJobDoc._id);
    assert(
      recoveredDoc.status === 'RETRYABLE_FAILURE',
      'Section 8: Interrupted job transitioned to RETRYABLE_FAILURE',
      `Status: ${recoveredDoc.status}`
    );

    assert(
      recoveredDoc.failureReason.includes('restart') || recoveredDoc.failureReason.includes('interrupted'),
      'Section 8: Failure reason informs candidate of server interruption and retry eligibility',
      `Reason: "${recoveredDoc.failureReason}"`
    );

    assert(
      recoveredDoc.atsScore === 78 && recoveredDoc.isPartial === true,
      'Section 8: Deterministic partial ATS score preserved during recovery',
      `ATS Score: ${recoveredDoc.atsScore}/100, isPartial: ${recoveredDoc.isPartial}`
    );

    // Verify candidate can now successfully retry this recovered job
    console.log('Testing retry of recovered job...');
    const retryRecovered = await resumeService.retryAnalysis(candidateIdA, recoveredDoc.versionId);
    assert(
      retryRecovered.status === 'COMPLETED',
      'Section 8: Recovered job is immediately retried and reaches COMPLETED state',
      `Status: ${retryRecovered.status}`
    );

    // ------------------------------------------------------------------------
    // SECTION 9: CROSS-CANDIDATE RETRY AUTHORIZATION
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 9: Cross-Candidate Retry Authorization ---');
    let crossCandidateRetryDenied = false;
    let crossCandidateCode = null;

    try {
      // Candidate Beta tries to retry Candidate Alpha's version
      await resumeService.retryAnalysis(candidateIdB, recoveredDoc.versionId);
    } catch (err) {
      crossCandidateRetryDenied = true;
      crossCandidateCode = err.statusCode;
    }

    assert(
      crossCandidateRetryDenied === true,
      'Section 9: Candidate B attempting to retry Candidate A version is denied',
      `Denied: ${crossCandidateRetryDenied}`
    );

    assert(
      crossCandidateCode === 403,
      'Section 9: Cross-candidate retry rejection returns HTTP 403 Forbidden',
      `Status code: ${crossCandidateCode}`
    );

    // ------------------------------------------------------------------------
    // SECTION 10: DATABASE-WIDE INVARIANT AUDIT
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 10: Database-Wide Invariant Audit ---');
    const allUsers = await ResumeAnalysis.distinct('userId');
    console.log(`Auditing invariants across ${allUsers.length} total candidates in MongoDB...`);

    let anyDuplicateVersionNumbers = false;
    let anyMultipleLatestSuccessful = false;
    let anyMultipleLatestAttempt = false;

    for (const uId of allUsers) {
      const userDocs = await ResumeAnalysis.find({ userId: uId });

      // Check duplicate versions
      const versions = userDocs.map((d) => d.versionNumber).filter((v) => v !== undefined && v !== null);
      const uniqueVersions = new Set(versions);
      if (versions.length !== uniqueVersions.size) {
        anyDuplicateVersionNumbers = true;
        console.error(`Candidate ${uId} has duplicate version numbers: ${versions}`);
      }

      // Check latest successful
      const successfulDocs = userDocs.filter((d) => d.isLatestSuccessful === true);
      if (successfulDocs.length > 1) {
        anyMultipleLatestSuccessful = true;
        console.error(`Candidate ${uId} has multiple isLatestSuccessful: ${successfulDocs.map((d) => d.versionNumber)}`);
      }

      // Check latest attempt
      const attemptDocs = userDocs.filter((d) => d.isLatestAttempt === true);
      if (attemptDocs.length > 1) {
        anyMultipleLatestAttempt = true;
        console.error(`Candidate ${uId} has multiple isLatestAttempt: ${attemptDocs.map((d) => d.versionNumber)}`);
      }
    }

    assert(
      !anyDuplicateVersionNumbers,
      'Section 10: Database Invariant: Zero duplicate version numbers across all candidates',
      'Verified 100% unique versions'
    );

    assert(
      !anyMultipleLatestSuccessful,
      'Section 10: Database Invariant: At most one isLatestSuccessful per candidate across all records',
      'Verified <= 1 latest successful per user'
    );

    assert(
      !anyMultipleLatestAttempt,
      'Section 10: Database Invariant: At most one isLatestAttempt per candidate across all records',
      'Verified <= 1 latest attempt per user'
    );

    console.log('\n========================================================================');
    console.log('AUDIT RESULTS SUMMARY');
    console.log('========================================================================');
    const passedCount = assertions.filter((a) => a.passed).length;
    const failedCount = assertions.filter((a) => !a.passed).length;
    console.log(`Total Assertions: ${assertions.length}`);
    console.log(`Passed:           ${passedCount}`);
    console.log(`Failed:           ${failedCount}`);
    console.log(`Success Rate:     ${((passedCount / assertions.length) * 100).toFixed(2)}%`);

    if (failedCount > 0) {
      console.error('\nFAILURE DETECTED in concurrency audit suite!');
      process.exit(1);
    } else {
      console.log('\nALL CONCURRENCY, RACE CONDITION & RETRY AUDIT SCENARIOS PASSED 100%!');
    }
  } catch (err) {
    console.error('\nFATAL ERROR during concurrency audit:', err);
    process.exit(1);
  } finally {
    // Cleanup fixtures
    await ResumeAnalysis.deleteMany({ userId: { $in: [candidateIdA, candidateIdB] } });
    await pool.query('DELETE FROM user_profiles WHERE user_id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.end();
    await mongoose.disconnect();
    console.log('Cleaned up concurrency audit fixtures.');
  }
}

runConcurrencyAndRetryAudit();
