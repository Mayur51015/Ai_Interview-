/**
 * test_resume_ats_and_dashboard_analytics.js
 * Comprehensive Verification Test Suite for Part A & Part B:
 * - Resume ATS Processing & Version Management (13 assertions)
 * - Candidate Dashboard Authentic Analytics & Aggregation (11 assertions)
 * - Integration & Security Safeguards
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const mysql = require('mysql2/promise');

const env = require('../config/env');
const resumeService = require('../services/resume.service');
const progressService = require('../services/progress.service');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const { createValidDocx, createValidPdf } = require('../test_document_generators');

const ResumeAnalysis = require('../models/ResumeAnalysis');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const Interview = require('../models/Interview');
const HRSession = require('../models/HrSession');
const CodeSubmission = require('../models/CodeSubmission');
const User = require('../models/User');

const results = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  results.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${passed ? (details ? `(${details})` : '') : `(${details})`}`);
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — RESUME ATS & CANDIDATE DASHBOARD VERIFICATION SUITE');
  console.log('========================================================================\n');

  // 1. Connect to MongoDB and MySQL
  await mongoose.connect(env.MONGODB_URI);
  const pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
  });

  const testUserA_id = crypto.randomUUID();
  const testUserA_email = `candidate_test_a_${Date.now()}@mavitest.com`;
  const testUserB_id = crypto.randomUUID();
  const testUserB_email = `candidate_test_b_${Date.now()}@mavitest.com`;

  // Create test candidates in MySQL
  await pool.query(
    'INSERT INTO users (id, email, status) VALUES (?, ?, ?), (?, ?, ?)',
    [testUserA_id, testUserA_email, 'active', testUserB_id, testUserB_email, 'active']
  );
  await pool.query(
    'INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
    [crypto.randomUUID(), testUserA_id, 'Candidate', 'Alpha', crypto.randomUUID(), testUserB_id, 'Candidate', 'Beta']
  );

  // Create test candidates in MongoDB
  const mongoUserA = await User.create({
    name: 'Candidate Alpha',
    email: testUserA_email,
    role: 'user',
  });
  const mongoUserB = await User.create({
    name: 'Candidate Beta',
    email: testUserB_email,
    role: 'user',
  });

  // Link mongoId to MySQL users
  await pool.query('UPDATE users SET mongo_user_id = ? WHERE id = ?', [mongoUserA._id.toString(), testUserA_id]);
  await pool.query('UPDATE users SET mongo_user_id = ? WHERE id = ?', [mongoUserB._id.toString(), testUserB_id]);

  const userContextA = {
    id: testUserA_id,
    uuid: testUserA_id,
    email: testUserA_email,
    mongoId: mongoUserA._id,
    _id: mongoUserA._id,
    role: 'CANDIDATE',
  };

  const userContextB = {
    id: testUserB_id,
    uuid: testUserB_id,
    email: testUserB_email,
    mongoId: mongoUserB._id,
    _id: mongoUserB._id,
    role: 'CANDIDATE',
  };

  console.log(`Created Test Candidates: A=${testUserA_id}, B=${testUserB_id}\n`);

  // ──────────────────────────────────────────────────────────────────────────
  // PART 1: RESUME ATS PROCESSING & VERSION MANAGEMENT TESTS (13 Tests)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('--- PART 1: RESUME ATS PROCESSING & VERSION MANAGEMENT ---');

  // Test 1: Upload valid PDF
  const pdfLines = [
    'PRIYA SHARMA - Senior Full Stack Engineer',
    'Email: priya.sharma@testtech.com | Phone: +1-415-555-0182 | Location: San Francisco, CA',
    'LinkedIn: https://linkedin.com/in/priyasharma | GitHub: https://github.com/priyasharma',
    'PROFESSIONAL SUMMARY',
    'Accomplished software engineer with 5 years experience architecting cloud applications and optimizing distributed databases.',
    'TECHNICAL SKILLS',
    'Languages & Frameworks: JavaScript, TypeScript, Python, React.js, Node.js, Express.js, PostgreSQL, MongoDB, Redis, GraphQL',
    'Tools: Docker, Kubernetes, AWS, Git, Postman, CI/CD pipelines',
    'WORK EXPERIENCE',
    'Senior Engineer at Apex Cloud Solutions (2022 - Present)',
    '• Architected microservices handling 250k daily active users with 99.99% reliability.',
    '• Engineered Redis caching layer, reducing p99 API latency by 42%.',
    '• Spearheaded cloud migration to AWS, achieving $65,000 annual cost savings.',
    'PROJECTS',
    'Distributed Task Queue Engine (Go, Redis, Docker)',
    '• Designed distributed job scheduler processing 5,000 tasks per second with fault tolerance.',
    'EDUCATION',
    'Bachelor of Science in Computer Science - Stanford University (2020) | CGPA: 3.85',
    'CERTIFICATIONS',
    'AWS Certified Solutions Architect Associate (2023)'
  ];

  let pdfBuffer = null;
  if (fs.existsSync(path.join(__dirname, '..', 'test_resume_v1.pdf'))) {
    pdfBuffer = fs.readFileSync(path.join(__dirname, '..', 'test_resume_v1.pdf'));
  } else {
    pdfBuffer = createValidPdf(pdfLines);
  }

  const filePdf = {
    originalname: 'Priya_Sharma_Resume_v1.pdf',
    mimetype: 'application/pdf',
    size: pdfBuffer.length,
    buffer: pdfBuffer,
  };

  let resumeV1 = null;
  try {
    resumeV1 = await resumeService.analyzeResume(testUserA_id, filePdf, 'Full Stack Developer');
    assert(resumeV1 && resumeV1.atsScore > 0, '1. Upload valid PDF', `ATS Score: ${resumeV1.atsScore}/100`);
  } catch (err) {
    assert(false, '1. Upload valid PDF', err.message);
  }

  // Test 2: Upload valid DOCX
  const docxContent = pdfLines.join('\n');
  const docxBuffer = await createValidDocx(docxContent);
  const fileDocx = {
    originalname: 'Priya_Sharma_Resume.docx',
    mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: docxBuffer.length,
    buffer: docxBuffer,
  };

  let resumeDocx = null;
  try {
    resumeDocx = await resumeService.analyzeResume(testUserA_id, fileDocx, 'Full Stack Developer');
    assert(resumeDocx && resumeDocx.atsScore > 0, '2. Upload valid DOCX', `ATS Score: ${resumeDocx.atsScore}/100`);
  } catch (err) {
    assert(false, '2. Upload valid DOCX', err.message);
  }

  // Test 3: Reject unsupported file
  let rejectedUnsupported = false;
  try {
    await resumeService.analyzeResume(testUserA_id, {
      originalname: 'malicious.exe',
      mimetype: 'application/x-msdownload',
      size: 1024,
      buffer: Buffer.from('MZ\x90\x00'),
    });
  } catch (err) {
    rejectedUnsupported = err.statusCode === 400 && err.message.includes('Unsupported file format');
  }
  assert(rejectedUnsupported, '3. Reject unsupported file', 'Correctly rejected .exe file');

  // Test 4: Reject corrupted document (e.g. invalid PDF header)
  let rejectedCorrupt = false;
  try {
    await resumeService.analyzeResume(testUserA_id, {
      originalname: 'corrupted.pdf',
      mimetype: 'application/pdf',
      size: 512,
      buffer: Buffer.from('NOT_A_REAL_PDF_HEADER_JUST_CORRUPT_BYTES_XYZ'),
    });
  } catch (err) {
    rejectedCorrupt = err.statusCode === 400 && err.message.includes('Corrupted or invalid PDF');
  }
  assert(rejectedCorrupt, '4. Reject corrupted document', 'Correctly rejected corrupted PDF header');

  // Test 5: Extract actual resume information
  const candidateInfo = resumeV1?.candidateInfo || {};
  const hasExtractedInfo =
    candidateInfo.name && candidateInfo.name !== 'Not specified' &&
    candidateInfo.email && candidateInfo.email.includes('@');
  assert(hasExtractedInfo, '5. Extract actual resume information', `Name: ${candidateInfo.name}, Email: ${candidateInfo.email}`);

  // Test 6: Generate deterministic ATS score
  const scoreBreakdown = resumeV1?.scoreBreakdown;
  const hasValidBreakdown =
    scoreBreakdown &&
    typeof scoreBreakdown.contact === 'number' &&
    typeof scoreBreakdown.sections === 'number' &&
    typeof scoreBreakdown.skills === 'number' &&
    typeof scoreBreakdown.impact === 'number' &&
    typeof scoreBreakdown.formatting === 'number';
  assert(hasValidBreakdown, '6. Generate ATS score with breakdown', `Breakdown: Contact=${scoreBreakdown?.contact}/15, Sections=${scoreBreakdown?.sections}/25, Skills=${scoreBreakdown?.skills}/20, Impact=${scoreBreakdown?.impact}/25, Format=${scoreBreakdown?.formatting}/15`);

  // Test 7: Persist analysis
  const persistedInMongo = await ResumeAnalysis.findById(resumeV1?._id);
  assert(
    persistedInMongo && persistedInMongo.userId === testUserA_id && persistedInMongo.status === 'COMPLETED',
    '7. Persist analysis in MongoDB',
    `Persisted document ID: ${persistedInMongo?._id}`
  );

  // Test 8: Reload page and retrieve saved analysis
  const latestAnalysis = await resumeService.getLatestAnalysis(testUserA_id);
  assert(
    latestAnalysis && latestAnalysis.userId === testUserA_id,
    '8. Reload page and retrieve saved analysis',
    `Retrieved latest version ${latestAnalysis?.versionNumber} with score ${latestAnalysis?.atsScore}`
  );

  // Test 9: Upload a second version (Version 3)
  const v3Lines = [
    ...pdfLines,
    'LEADERSHIP & ARCHITECTURE (2024)',
    '• Architected high-throughput Go gRPC services handling 1.5M requests/min.',
    '• Mentored 8 junior developers in system design and microservice observability.'
  ];
  let v3PdfBuf = null;
  if (fs.existsSync(path.join(__dirname, '..', 'test_resume_v2.pdf'))) {
    v3PdfBuf = fs.readFileSync(path.join(__dirname, '..', 'test_resume_v2.pdf'));
  } else {
    v3PdfBuf = createValidPdf(v3Lines);
  }

  const fileV3 = {
    originalname: 'Priya_Sharma_Resume_v3.pdf',
    mimetype: 'application/pdf',
    size: v3PdfBuf.length,
    buffer: v3PdfBuf,
  };

  const resumeV3 = await resumeService.analyzeResume(testUserA_id, fileV3, 'Full Stack Developer');
  const versionsList = await resumeService.getVersions(testUserA_id);
  assert(
    versionsList.length >= 2 && resumeV3.versionNumber >= 2 && resumeV3.isLatest === true,
    '9. Upload a second version with versioning',
    `Total versions: ${versionsList.length}, Latest versionNumber: ${resumeV3.versionNumber}`
  );

  // Test 10: Compare resume versions
  const comparison = await resumeService.compareVersions(testUserA_id, {
    version1Id: resumeV1.versionId,
    version2Id: resumeV3.versionId,
  });
  assert(
    comparison && typeof comparison.scoreDelta === 'number' && comparison.version1 && comparison.version2,
    '10. Compare resume versions',
    `Score Delta: ${comparison.scoreDelta}, V1=${comparison.version1.atsScore} -> V2=${comparison.version2.atsScore}`
  );

  // Test 11: Handle Gemini API failure gracefully
  let handledApiFailure = false;
  const originalAnalyzeStructured = resumeAnalyzer.analyzeResumeStructured;
  try {
    resumeAnalyzer.analyzeResumeStructured = async () => {
      throw new Error('Gemini API quota exhausted / simulated rate limit');
    };

    try {
      await resumeService.analyzeResume(testUserA_id, filePdf, 'Full Stack Developer');
    } catch (e) {
      // Check that a FAILED record was persisted in MongoDB
      const failedRec = await ResumeAnalysis.findOne({ userId: testUserA_id, status: 'FAILED' });
      handledApiFailure = Boolean(failedRec && failedRec.atsScore === null);
    }
  } finally {
    resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;
  }
  assert(handledApiFailure, '11. Handle Gemini API failure gracefully', 'Persisted FAILED status with null ATS score (no false 0/100)');

  // Test 12: Handle empty extracted text
  let rejectedEmptyText = false;
  try {
    await resumeService.analyzeResume(testUserA_id, {
      originalname: 'empty.txt',
      mimetype: 'text/plain',
      size: 10,
      buffer: Buffer.from('hi'),
    });
  } catch (err) {
    rejectedEmptyText = err.statusCode === 400 && err.message.includes('extract readable text');
  }
  assert(rejectedEmptyText, '12. Handle empty extracted text', 'Correctly rejected document with insufficient selectable text');

  // Test 13: Verify candidate ownership
  let ownershipProtected = false;
  try {
    // User B attempts to access User A's specific version
    await resumeService.getVersionById(testUserB_id, resumeV1.versionId);
  } catch (err) {
    ownershipProtected = err.statusCode === 404; // Not found under candidate B's ownership
  }
  assert(ownershipProtected, '13. Verify candidate ownership', 'Candidate B cannot access Candidate A resume versions');

  // ──────────────────────────────────────────────────────────────────────────
  // PART 2: CANDIDATE DASHBOARD AUTHENTIC ANALYTICS TESTS (11 Tests)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- PART 2: CANDIDATE DASHBOARD AUTHENTIC ANALYTICS ---');

  // Test 1: Candidate with no practice history
  const emptyDash = await progressService.getDashboard(userContextB);
  assert(
    emptyDash.stats.completedAiMocks === 0 &&
    emptyDash.stats.averageScore === null &&
    emptyDash.stats.practiceTimeMinutes === 0 &&
    emptyDash.stats.practiceStreakDays === 0,
    '1. Candidate with no practice history',
    `Mocks=0, AverageScore=null (displayed as —), Duration=0, Streak=0`
  );

  // Test 2: Candidate with completed technical mocks
  await Interview.create({
    userId: mongoUserB._id,
    category: 'System Design',
    role: 'Backend Engineer',
    totalQuestions: 5,
    status: 'completed',
    overallScore: 8.5,
    duration: 600,
    startedAt: new Date(Date.now() - 600000),
    completedAt: new Date(),
  });

  const dashWithTech = await progressService.getDashboard(userContextB);
  assert(
    dashWithTech.stats.completedAiMocks === 1 && dashWithTech.stats.averageScore === 85,
    '2. Candidate with completed technical mock',
    `Completed Mocks: ${dashWithTech.stats.completedAiMocks}, Normalized Avg Score: ${dashWithTech.stats.averageScore}%`
  );

  // Test 3: Candidate with completed HR sessions
  await HRSession.create({
    userId: mongoUserB._id,
    sessionId: crypto.randomUUID(),
    role: 'Full Stack Engineer',
    category: 'Behavioral HR',
    status: 'completed',
    duration: 360,
    transcript: [
      { speaker: 'interviewer', text: 'Tell me about a time you resolved a conflict.', timestamp: new Date(Date.now() - 360000) },
      { speaker: 'candidate', text: 'I facilitated an architectural alignment workshop.', timestamp: new Date(), metadata: { evaluation: { score: 75 } } }
    ],
    summary: { overallScore: 75 },
  });

  const dashWithHr = await progressService.getDashboard(userContextB);
  assert(
    dashWithHr.stats.completedAiMocks === 2 && dashWithHr.stats.averageScore === 80,
    '3. Candidate with completed HR sessions',
    `Completed Mocks: 2, Combined Avg Score: (85 + 75)/2 = ${dashWithHr.stats.averageScore}%`
  );

  // Test 4: Candidate with scored evaluations (MySQL evaluation)
  const testRecruiterId = crypto.randomUUID();
  await pool.query('INSERT INTO users (id, email, status) VALUES (?, ?, ?)', [
    testRecruiterId,
    `recruiter_eval_${Date.now()}@mavitest.com`,
    'active',
  ]);
  const testRequestId = crypto.randomUUID();
  await pool.query(
    'INSERT INTO interview_requests (id, fresher_id, assigned_recruiter_id, target_role, status) VALUES (?, ?, ?, ?, ?)',
    [testRequestId, testUserB_id, testRecruiterId, 'Full Stack Developer', 'accepted']
  );
  await pool.query(
    `INSERT INTO interview_evaluations
     (id, request_id, recruiter_id, fresher_id, technical_score, communication_score, problem_solving_score, overall_score, recommendation, actionable_feedback)
     VALUES (?, ?, ?, ?, 9.0, 8.0, 8.5, 8.5, 'strong_hire', 'Demonstrated exceptional architectural thinking and database indexing knowledge.')`,
    [crypto.randomUUID(), testRequestId, testRecruiterId, testUserB_id]
  );

  const dashWithEval = await progressService.getDashboard(userContextB);
  assert(
    dashWithEval.stats.averageScore === 81.7,
    '4. Candidate with scored evaluations',
    `Average Score with Recruiter Evaluation: (85 + 75 + 85)/3 = ${dashWithEval.stats.averageScore}%`
  );

  // Test 5: Candidate with unscored sessions (in-progress or pending)
  await Interview.create({
    userId: mongoUserB._id,
    category: 'Data Structures',
    role: 'Backend Engineer',
    status: 'in_progress',
    overallScore: null,
    startedAt: new Date(),
  });
  await HRSession.create({
    userId: mongoUserB._id,
    sessionId: crypto.randomUUID(),
    role: 'Frontend Engineer',
    status: 'pending',
    summary: null,
  });

  const dashWithUnscored = await progressService.getDashboard(userContextB);
  assert(
    dashWithUnscored.stats.completedAiMocks === 2,
    '5. Candidate with unscored/in-progress sessions',
    `Unscored sessions excluded from count: ${dashWithUnscored.stats.completedAiMocks} completed`
  );

  // Test 6: Candidate with coding activity
  await CodeSubmission.create({
    userId: mongoUserB._id,
    userUuid: testUserB_id,
    problemTitle: 'LRU Cache Implementation',
    language: 'javascript',
    source: 'class LRUCache { ... }',
    execution: {
      success: true,
      output: 'All 5 test cases passed',
      elapsedMs: 85,
    },
    createdAt: new Date(),
  });

  const dashWithCoding = await progressService.getDashboard(userContextB);
  assert(
    dashWithCoding.launchHub.coding.submissionCount === 1,
    '6. Candidate with coding activity',
    `Coding submissions tracked: ${dashWithCoding.launchHub.coding.submissionCount}`
  );

  // Test 7: Candidate with consecutive practice days
  const dashStreak = await progressService.getDashboard(userContextB);
  assert(
    dashStreak.stats.practiceStreakDays >= 1,
    '7. Candidate with active practice streak',
    `Streak including today: ${dashStreak.stats.practiceStreakDays} Day(s)`
  );

  // Test 8: Candidate with interrupted streak (> 1 calendar day without activity)
  const pastDates = new Set(['2025-01-01', '2025-01-02', '2025-01-03']); // Old dates
  const calculatedResetStreak = progressService._calculateStreak(pastDates);
  assert(
    calculatedResetStreak === 0,
    '8. Candidate with interrupted streak',
    `Streak correctly reset to 0 after > 1 calendar day gap`
  );

  // Test 9: Resume analysis completion updates dashboard
  const userBResumeDocx = await createValidDocx(pdfLines.join('\n'));
  await resumeService.analyzeResume(testUserB_id, {
    originalname: 'Candidate_B_Resume.docx',
    mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: userBResumeDocx,
    size: userBResumeDocx.length,
  }, 'Full Stack Developer');

  const userBDashWithResume = await progressService.getDashboard(userContextB);
  assert(
    userBDashWithResume.resume.processingStatus === 'COMPLETED' &&
    typeof userBDashWithResume.resume.atsScore === 'number',
    '9. Resume analysis completion updates dashboard',
    `Dashboard resume status: ${userBDashWithResume.resume.processingStatus}, ATS Score: ${userBDashWithResume.resume.atsScore}`
  );

  // Test 10: Dashboard reload retrieves persisted data
  const reloadedDash = await progressService.getDashboard(userContextB);
  assert(
    reloadedDash.overview.completedAiMocks !== undefined &&
    reloadedDash.overview.totalDurationFormatted !== undefined,
    '10. Dashboard reload retrieves persisted data',
    `Duration formatted: "${reloadedDash.overview.totalDurationFormatted}", Last Updated: ${reloadedDash.lastUpdated}`
  );

  // Test 11: Two candidates cannot access each other's statistics
  const userA_stats = await progressService.getDashboard(userContextA);
  const userB_stats = await progressService.getDashboard(userContextB);
  const statisticsIsolated =
    userA_stats.stats.completedAiMocks !== userB_stats.stats.completedAiMocks ||
    userA_stats.resume.atsScore !== userB_stats.resume.atsScore;
  assert(
    statisticsIsolated,
    "11. Two candidates cannot access each other's statistics",
    `Candidate A Mocks=${userA_stats.stats.completedAiMocks} vs Candidate B Mocks=${userB_stats.stats.completedAiMocks}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // Summary
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n========================================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`TOTAL ASSERTIONS: ${totalCount} | PASSED: ${passedCount} | FAILED: ${totalCount - passedCount}`);
  console.log('========================================================================\n');

  if (passedCount === totalCount) {
    console.log('ALL 24 ASSERTIONS PASSED WITH ZERO FAILURES! (13/13 Resume Tests, 11/11 Dashboard Tests)');
  } else {
    console.error('SOME ASSERTIONS FAILED. Review output above.');
  }

  process.exit(passedCount === totalCount ? 0 : 1);
}

runTestSuite().catch((err) => {
  console.error('FATAL TEST ERROR:', err);
  process.exit(1);
});
