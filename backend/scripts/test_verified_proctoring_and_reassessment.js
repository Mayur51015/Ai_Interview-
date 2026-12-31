/**
 * Automated Verification Suite — Verified Assessment Mode, Privacy-Aware Proctoring,
 * Authoritative Timing, Evidence Encryption, Retention Purge & Reassessment Lifecycle.
 *
 * Covers all 15 Section 15 test requirements without bypassing RBAC or mocking DB persistence.
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const env = require('../config/env');
const errorHandler = require('../middleware/errorHandler');
const routes = require('../routes');

const geminiClient = require('../src/ai/geminiClient');
const interviewService = require('../services/interview.service');
const integrityService = require('../services/assessmentIntegrity.service');
const mysqlService = require('../services/mysql.service');

const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const InterviewSessionLock = require('../models/InterviewSessionLock');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const AssessmentPolicy = require('../models/AssessmentPolicy');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const IntegrityEvent = require('../models/IntegrityEvent');

const results = [];
function check(cond, name) {
  if (cond) {
    results.push({ name, pass: true });
    console.log(`[PASS] ${name}`);
  } else {
    results.push({ name, pass: false });
    console.error(`[FAIL] ${name}`);
  }
}

async function httpJson(baseUrl, method, reqPath, token, body = null) {
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runSuite() {
  const originalGenerateJson = geminiClient.generateJson;
  const createdInterviewIds = [];
  const createdUserIds = [];
  let server = null;
  let originalPolicySnapshot = null;

  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await mysqlService.initialize();

    const activePolicy = await integrityService.getActivePolicy();
    originalPolicySnapshot = activePolicy ? { ...activePolicy } : null;

    // Seed clean QA MongoDB + MySQL test identities (Candidate Owner, Intruder Candidate, Admin)
    const ts = Date.now();
    const ownerSupa = `qa-proctor-owner-${ts}`;
    const intruderSupa = `qa-proctor-intruder-${ts}`;
    const adminSupa = `qa-proctor-admin-${ts}`;

    const ownerUser = await User.create({
      supabaseId: ownerSupa,
      email: `${ownerSupa}@mavi-qa.local`,
      name: 'QA Verified Candidate',
      role: 'user',
    });
    const intruderUser = await User.create({
      supabaseId: intruderSupa,
      email: `${intruderSupa}@mavi-qa.local`,
      name: 'QA Intruder Candidate',
      role: 'user',
    });
    const adminUser = await User.create({
      supabaseId: adminSupa,
      email: `${adminSupa}@mavi-qa.local`,
      name: 'QA Integrity Admin',
      role: 'admin',
    });
    createdUserIds.push(ownerUser._id, intruderUser._id, adminUser._id);

    // Sync MySQL RBAC records and assign real permissions/roles cleanly
    const userSyncService = require('../services/userSync.service');
    await userSyncService.syncUser({ id: ownerSupa, email: ownerUser.email, user_metadata: { name: ownerUser.name } });
    await userSyncService.syncUser({ id: intruderSupa, email: intruderUser.email, user_metadata: { name: intruderUser.name } });
    await userSyncService.syncUser({ id: adminSupa, email: adminUser.email, user_metadata: { name: adminUser.name } });
    await mysqlService.query(
      `INSERT IGNORE INTO user_roles (user_id, role_id)
       SELECT ?, id FROM roles WHERE UPPER(name) = 'ADMIN' LIMIT 1`,
      [adminSupa]
    );

    await Profile.create({
      userId: ownerUser._id,
      careerTrack: 'TECHNICAL',
      experienceLevel: 'EXPERIENCED',
      targetRole: 'Backend Engineer',
      targetRoles: ['Backend Engineer'],
      skills: ['Node.js', 'Redis', 'PostgreSQL', 'System Design'],
      onboardingCompleted: true,
    });
    await Profile.create({
      userId: intruderUser._id,
      careerTrack: 'TECHNICAL',
      experienceLevel: 'ENTRY_LEVEL',
      targetRole: 'Software Engineer',
      targetRoles: ['Software Engineer'],
      onboardingCompleted: true,
    });

    const signToken = (u) =>
      jwt.sign(
        {
          userId: u._id.toString(),
          email: u.email,
          ...(u.role === 'admin' ? { role: 'ADMIN', roles: ['ADMIN'] } : {}),
        },
        env.JWT_SECRET,
        { expiresIn: '1h' }
      );
    const ownerToken = signToken(ownerUser);
    const intruderToken = signToken(intruderUser);
    const adminToken = signToken(adminUser);

    // Mock Gemini JSON cleanly for deterministic fast verification
    let evalCounter = 0;
    geminiClient.generateJson = async ({ prompt }) => {
      if (String(prompt || '').includes('Generate')) {
        return {
          questions: [
            {
              questionText: 'Explain database indexing trade-offs between B-Tree and LSM-Tree storage engines under write-heavy scale.',
              competency: 'Data Partitioning & Sharding',
              expectedTopics: ['read/write amplification', 'B-Tree', 'LSM-Tree', 'compaction'],
              idealAnswer: 'B-Tree optimizes point lookups and range reads with in-place updates; LSM-Tree batches writes sequentially.',
              estimatedTimeSeconds: 180,
              difficulty: 'intermediate',
            },
            {
              questionText: 'How would you design a Redis cache invalidation strategy and idempotent fallback for high availability?',
              competency: 'Caching Strategies & Cache Invalidation',
              expectedTopics: ['cache-aside', 'TTL', 'idempotency key', 'high availability'],
              idealAnswer: 'Combine write-through invalidation or versioned keys with TTL jitter and idempotent DB fallback.',
              estimatedTimeSeconds: 180,
              difficulty: 'intermediate',
            },
            {
              questionText: 'Describe consistent hashing and how virtual nodes prevent hot-shard skew during scaling.',
              competency: 'Horizontal Scaling & Load Balancing',
              expectedTopics: ['consistent hashing', 'virtual nodes', 'rebalancing'],
              idealAnswer: 'Consistent hashing maps keys onto a ring; virtual nodes spread ownership evenly across heterogeneous servers.',
              estimatedTimeSeconds: 180,
              difficulty: 'intermediate',
            },
            {
              questionText: 'How do you choose between synchronous replication and asynchronous multi-region replication for failover?',
              competency: 'High Availability & Fault Tolerance',
              expectedTopics: ['RPO', 'RTO', 'quorum', 'split-brain'],
              idealAnswer: 'Synchronous quorum replication guarantees RPO=0 at the cost of cross-AZ latency; asynchronous lowers latency with replication lag risk.',
              estimatedTimeSeconds: 180,
              difficulty: 'intermediate',
            },
            {
              questionText: 'When should a team extract a dedicated microservice instead of retaining a modular monolith?',
              competency: 'Microservices vs Monolith Tradeoffs',
              expectedTopics: ['bounded context', 'deployment isolation', 'distributed tracing'],
              idealAnswer: 'Extract when independent scaling, fault isolation, or team autonomy outweighs network serialization and operational complexity.',
              estimatedTimeSeconds: 180,
              difficulty: 'intermediate',
            },
          ],
        };
      }
      if (String(prompt || '').includes('overallFeedback')) {
        return {
          overallFeedback: 'Solid grasp of distributed system invariants and idempotency guarantees.',
          strengths: ['Clear articulation of B-Tree vs LSM-Tree trade-offs'],
          weaknesses: ['Could quantify compaction tail-latency impacts further'],
          recommendations: ['Benchmark write-heavy workload patterns'],
          assessmentLimitations: ['AI evaluation reflects text transcript reasoning'],
          competencyBreakdown: [{ competency: 'Backend Architecture', rating: 'Strong' }],
        };
      }
      evalCounter += 1;
      return {
        score: 8,
        criteriaScores: { technicalDepth: 8, clarity: 8, completeness: 8 },
        feedback: `Good structured explanation #${evalCounter}.`,
        correctConcepts: ['B-Tree', 'idempotency'],
        missingConcepts: [],
        confidence: 0.9,
        suggestedReferenceAnswer: 'Reference answer validated.',
        transparentAssessment: {
          competency: 'Backend Architecture',
          criterion: 'Explains read vs write amplification accurately',
          candidateEvidence: 'Addressed in-place page updates vs append-only SSTables.',
          strength: 'Accurate structural comparison',
          improvementArea: 'Add concrete write-amplification factor examples',
          suggestedNextQuestion: 'How do bloom filters reduce LSM read amplification?',
          assessmentReason: 'Response covered primary trade-offs concisely.',
        },
      };
    };

    // Start ephemeral Express server using actual production routes & auth middleware
    const app = express();
    app.use(express.json());
    app.use('/api/v1', routes);
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // ── TEST 1: Practice Mode stays unrestricted (no preflight, no AssessmentAttempt)
    const practiceStart = await httpJson(baseUrl, 'POST', '/interviews/start', ownerToken, {
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 5,
      durationMinutes: 30,
      assessmentMode: 'practice',
    });
    check(practiceStart.status === 201 && practiceStart.data?.data?.interview?.assessmentMode === 'practice',
      '1. Practice Mode starts without consent or proctoring preflight');
    const practiceId = practiceStart.data?.data?.interview?._id;
    createdInterviewIds.push(practiceId);
    const practiceAttempt = await AssessmentAttempt.findOne({ interviewId: practiceId });
    check(!practiceAttempt, '1b. Practice Mode does not create AssessmentAttempt proctoring records');
    await httpJson(baseUrl, 'POST', `/interviews/${practiceId}/cancel`, ownerToken);

    // ── TEST 2 & 3: Verified Mode enforces consent + recording consent + preflight
    await integrityService.updatePolicy(
      { id: adminSupa, email: adminUser.email },
      {
        requireScreenShare: true,
        requireFullscreen: true,
        monitorTabVisibility: true,
        monitorCameraPermission: true,
        monitorMicrophonePermission: true,
        monitorNetwork: true,
        pauseOnMandatoryScreenShareStop: true,
        recordingEnabled: true,
        softWarningThreshold: 1,
        strongWarningThreshold: 2,
        adminReviewFlagThreshold: 3,
        maxAllowedPauseSeconds: 300,
        dataRetentionDays: 30,
      }
    );

    const noConsentRes = await httpJson(baseUrl, 'POST', '/interviews/start', ownerToken, {
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 5,
      durationMinutes: 30,
      assessmentMode: 'verified',
      integrityConsent: { consentAccepted: false },
    });
    check(noConsentRes.status === 400, '2. Verified Mode rejects start when explicit consent is missing (400)');

    const noRecConsentRes = await httpJson(baseUrl, 'POST', '/interviews/start', ownerToken, {
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 5,
      durationMinutes: 30,
      assessmentMode: 'verified',
      integrityConsent: { consentAccepted: true, recordingConsentAccepted: false, preflightPassed: true },
    });
    check(noRecConsentRes.status === 400, '3. Verified Mode enforces separate recording consent when recordingEnabled=true (400)');

    const noPreflightRes = await httpJson(baseUrl, 'POST', '/interviews/start', ownerToken, {
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 5,
      durationMinutes: 30,
      assessmentMode: 'verified',
      integrityConsent: { consentAccepted: true, recordingConsentAccepted: true, preflightPassed: false },
    });
    check(noPreflightRes.status === 400, '4. Verified Mode rejects start before mandatory screen-share preflight passes (400)');

    // Valid Verified Start
    const verifiedStart = await httpJson(baseUrl, 'POST', '/interviews/start', ownerToken, {
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 5,
      durationMinutes: 30,
      assessmentMode: 'verified',
      integrityConsent: {
        consentAccepted: true,
        recordingConsentAccepted: true,
        preflightPassed: true,
        capabilitiesSnapshot: {
          screenShareSupported: true,
          screenShareActive: true,
          fullscreenSupported: true,
          fullscreenActive: true,
          cameraActive: true,
          microphoneActive: true,
          browserLabel: 'HeadlessQA/1.0',
        },
      },
    });
    const verifiedIv = verifiedStart.data?.data?.interview;
    const attempt1 = verifiedStart.data?.data?.attempt;
    createdInterviewIds.push(verifiedIv?._id);
    check(
      verifiedStart.status === 201 &&
        verifiedIv?.assessmentMode === 'verified' &&
        Boolean(attempt1?._id) &&
        verifiedStart.data?.data?.timing?.remainingSeconds > 1700,
      '5. Verified Mode creates 1-to-1 AssessmentAttempt with authoritative backend deadline & timer'
    );

    // ── TEST 6: Tab Visibility, Fullscreen, Camera/Mic Permission Loss & Encrypted Metadata
    const tabHiddenRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'TAB_HIDDEN',
      idempotencyKey: 'qa-tab-hidden-1',
      metadata: { visibilityState: 'hidden', privateNote: 'sensitive_client_diag' },
    });
    check(
      tabHiddenRes.status === 200 &&
        tabHiddenRes.data?.data?.warning?.level === 'soft' &&
        tabHiddenRes.data?.data?.attempt?.counters?.tabHiddenCount === 1,
      '6a. TAB_HIDDEN recorded with progressive soft warning and counter increment'
    );

    // Duplicate idempotency replay check
    const replayRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'TAB_HIDDEN',
      idempotencyKey: 'qa-tab-hidden-1',
      metadata: { visibilityState: 'hidden' },
    });
    check(
      replayRes.status === 200 &&
        replayRes.data?.data?.deduplicated === true &&
        replayRes.data?.data?.attempt?.counters?.tabHiddenCount === 1,
      '6b. Duplicate event with identical idempotencyKey deduplicates cleanly without inflating counters'
    );

    const tabVisibleRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'TAB_VISIBLE',
      idempotencyKey: 'qa-tab-visible-1',
      metadata: { visibilityState: 'visible' },
    });
    check(
      tabVisibleRes.status === 200 && typeof tabVisibleRes.data?.data?.event?.durationSeconds === 'number',
      '6c. TAB_VISIBLE pairs with TAB_HIDDEN and calculates interruption duration'
    );

    const fsExitRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'FULLSCREEN_EXIT',
      idempotencyKey: 'qa-fs-exit-1',
      metadata: { reason: 'User pressed Esc' },
    });
    check(
      fsExitRes.status === 200 &&
        fsExitRes.data?.data?.warning?.level === 'strong' &&
        fsExitRes.data?.data?.warning?.requiresAcknowledgement === true &&
        fsExitRes.data?.data?.attempt?.counters?.fullscreenExitCount === 1,
      '7. Second interruption triggers strong warning requiring acknowledgement & updates fullscreen counter'
    );

    const ackRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/acknowledge`, ownerToken, {
      eventId: fsExitRes.data?.data?.event?.eventId,
    });
    check(ackRes.status === 200 && ackRes.data?.data?.acknowledgedCount >= 1, '7b. Candidate warning acknowledgement recorded');

    await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'FULLSCREEN_ENTER',
      idempotencyKey: 'qa-fs-enter-1',
    });

    // Camera permission lost should record counter & status without treating failure as cheating
    const camLostRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'CAMERA_PERMISSION_LOST',
      idempotencyKey: 'qa-cam-lost-1',
      metadata: { device: 'Integrated Webcam disconnected' },
    });
    check(
      camLostRes.status === 200 &&
        camLostRes.data?.data?.attempt?.monitoringState?.cameraStatus === 'lost' &&
        camLostRes.data?.data?.attempt?.counters?.cameraLostCount === 1 &&
        camLostRes.data?.data?.attempt?.flaggedForAdminReview === false,
      '8. Camera loss logged cleanly without treating hardware failure as misconduct'
    );

    // ── TEST 9: Screen Share Stop crosses threshold (>=3), flags for review & pauses -> Resume shifts deadline cleanly
    const ssStopRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'SCREEN_SHARE_STOPPED',
      idempotencyKey: 'qa-ss-stop-1',
    });
    check(
      ssStopRes.status === 200 &&
        ssStopRes.data?.data?.attempt?.monitoringState?.isPaused === true &&
        ssStopRes.data?.data?.warning?.level === 'review_flag' &&
        ssStopRes.data?.data?.attempt?.flaggedForAdminReview === true,
      '9a. SCREEN_SHARE_STOPPED pauses Verified assessment & flags for admin review at threshold (>=3)'
    );

    const pausedSubmitRes = await httpJson(baseUrl, 'POST', `/interviews/${verifiedIv._id}/answer`, ownerToken, {
      answerText: 'B-Tree uses sorted fixed-size pages while LSM-Tree buffers writes in a memtable before flushing SSTables.',
    });
    check(pausedSubmitRes.status === 409, '9b. Answer submission blocked (409) while mandatory screen share is paused');

    const ssResumeRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'SCREEN_SHARE_STARTED',
      idempotencyKey: 'qa-ss-start-1',
    });
    check(ssResumeRes.status === 200 && ssResumeRes.data?.data?.attempt?.monitoringState?.isPaused === false,
      '9c. SCREEN_SHARE_STARTED resumes paused assessment cleanly');

    // Network interruption pause & reconnect
    await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'NETWORK_DISCONNECTED',
      idempotencyKey: 'qa-net-down-1',
    });
    const netReconnRes = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, ownerToken, {
      eventType: 'NETWORK_RECONNECTED',
      idempotencyKey: 'qa-net-up-1',
    });
    check(netReconnRes.status === 200 && netReconnRes.data?.data?.attempt?.monitoringState?.isPaused === false,
      '10. Network disconnect/reconnect restores session cleanly');

    // Answer all 5 questions (including adaptive follow-ups if triggered) and complete Verified Interview
    let allSubsOk = true;
    for (let step = 0; step < 8; step++) {
      const subRes = await httpJson(baseUrl, 'POST', `/interviews/${verifiedIv._id}/answer`, ownerToken, {
        answerText: `Detailed engineering analysis for step ${step + 1}: using transactional invariants, bounded contention, consistent hashing, quorum replication, and cache invalidation.`,
      });
      if (subRes.status === 200) {
        if (subRes.data?.data?.isLastQuestion) break;
      } else if (subRes.data?.code === 'ALL_QUESTIONS_ANSWERED') {
        break;
      } else {
        allSubsOk = false;
        break;
      }
    }
    const verifiedComplete = await httpJson(baseUrl, 'POST', `/interviews/${verifiedIv._id}/complete`, ownerToken);
    check(
      allSubsOk && verifiedComplete.status === 200,
      '11. Candidate can complete full Verified Interview even after legitimate technical warnings/pauses'
    );

    const origReportRes = await httpJson(baseUrl, 'GET', `/interviews/${verifiedIv._id}/report`, ownerToken);
    const origOverallScore = origReportRes.data?.data?.report?.scores?.overall;
    check(
      origReportRes.status === 200 &&
        origReportRes.data?.data?.report?.integritySummary?.reviewStatus === 'UNDER_REVIEW',
      '11b. Completed flagged attempt sets UNDER_REVIEW status on report integritySummary'
    );

    // ── TEST 12: Authoritative Timer Expiration Guard
    const expIv = await Interview.create({
      userId: ownerUser._id,
      assessmentMode: 'verified',
      category: 'System Design',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      totalQuestions: 1,
      status: 'in_progress',
      questions: [
        { questionId: 'q-exp-1', questionNumber: 1, questionText: 'Test expiry question', difficulty: 'intermediate' },
      ],
    });
    createdInterviewIds.push(expIv._id);
    const expAttempt = await AssessmentAttempt.create({
      userId: ownerUser._id,
      interviewId: expIv._id,
      assessmentMode: 'verified',
      reviewStatus: 'IN_PROGRESS',
      consent: { accepted: true, acceptedAt: new Date(), preflightPassed: true },
      timing: {
        startedAt: new Date(Date.now() - 3600000),
        durationMinutes: 10,
        serverDeadlineAt: new Date(Date.now() - 60000),
      },
      monitoringState: { isPaused: false },
    });
    const expAnswerRes = await httpJson(baseUrl, 'POST', `/interviews/${expIv._id}/answer`, ownerToken, {
      answerText: 'Submitting after authoritative server deadline expired beyond 15s grace period.',
    });
    check(
      expAnswerRes.status === 400 && expAnswerRes.data?.code === 'ASSESSMENT_TIME_EXPIRED',
      '12. Authoritative backend deadline blocks expired Verified submissions (ASSESSMENT_TIME_EXPIRED)'
    );
    await expAttempt.deleteOne();
    await Interview.updateOne({ _id: expIv._id }, { $set: { status: 'cancelled' } });

    // ── TEST 13: Unauthorized Cross-User Access & Candidate Admin Route RBAC
    const intruderRead = await httpJson(baseUrl, 'GET', `/integrity/attempts/${attempt1._id}/state`, intruderToken);
    const intruderEvent = await httpJson(baseUrl, 'POST', `/integrity/attempts/${attempt1._id}/events`, intruderToken, {
      eventType: 'TAB_HIDDEN',
    });
    const candidateAdminList = await httpJson(baseUrl, 'GET', '/integrity/admin/attempts', ownerToken);
    const candidateAdminDecision = await httpJson(
      baseUrl,
      'POST',
      `/integrity/admin/attempts/${attempt1._id}/decision`,
      ownerToken,
      { decision: 'VERIFIED', explanation: 'Self-approval attempt' }
    );
    check(
      intruderRead.status === 403 &&
        intruderEvent.status === 403 &&
        candidateAdminList.status === 403 &&
        candidateAdminDecision.status === 403,
      '13. Strict RBAC & ownership blocks unauthorized candidate access and admin privilege escalation (403)'
    );

    // ── TEST 14: Encrypted Evidence Storage + Admin Inspection + Retention Purge
    const storedEv = await IntegrityEvent.findOne({ attemptId: attempt1._id, idempotencyKey: 'qa-tab-hidden-1' }).lean();
    const cipherJson = JSON.stringify(storedEv?.encryptedMetadata || {});
    check(
      Boolean(storedEv?.encryptedMetadata?.ciphertext) && !cipherJson.includes('sensitive_client_diag'),
      '14a. Event metadata is encrypted at rest via AES-256-GCM (plaintext absent from cipher payload)'
    );

    const adminDetailRes = await httpJson(baseUrl, 'GET', `/integrity/admin/attempts/${attempt1._id}`, adminToken);
    const decryptedMatch = adminDetailRes.data?.data?.timeline?.find(
      (ev) => ev.idempotencyKey === 'qa-tab-hidden-1'
    )?.decryptedDetails;
    check(
      adminDetailRes.status === 200 && decryptedMatch?.privateNote === 'sensitive_client_diag',
      '14b. Authorized Admin decrypts chronological integrity timeline accurately'
    );

    // ── TEST 15: Reassessment Workflow Preserving Original Attempt & Report Immutable
    const reqReassessRes = await httpJson(
      baseUrl,
      'POST',
      `/integrity/attempts/${attempt1._id}/request-reassessment`,
      ownerToken,
      { reason: 'Camera disconnected due to USB hub reset', candidateExplanation: 'Plugged back in after restart.' }
    );
    check(
      reqReassessRes.status === 200 && reqReassessRes.data?.data?.attempt?.reviewStatus === 'REASSESSMENT_REQUESTED',
      '15a. Candidate submits documented reassessment request (REASSESSMENT_REQUESTED)'
    );

    const adminApproveRes = await httpJson(
      baseUrl,
      'POST',
      `/integrity/admin/attempts/${attempt1._id}/decision`,
      adminToken,
      {
        decision: 'REASSESSMENT_APPROVED',
        explanation: 'Approved equivalent retake because USB camera disconnect occurred mid-session.',
      }
    );
    check(
      adminApproveRes.status === 200 &&
        adminApproveRes.data?.data?.attempt?.reviewStatus === 'REASSESSMENT_APPROVED' &&
        adminApproveRes.data?.data?.attempt?.adminDecision?.reassessmentSlotAvailable === true,
      '15b. Admin approves reassessment and unlocks reassessment slot with documented reason'
    );

    const startRetakeRes = await httpJson(
      baseUrl,
      'POST',
      `/integrity/attempts/${attempt1._id}/start-reassessment`,
      ownerToken,
      {
        consentAccepted: true,
        recordingConsentAccepted: true,
        preflightPassed: true,
        capabilitiesSnapshot: { screenShareSupported: true, screenShareActive: true, fullscreenSupported: true },
      }
    );
    const retakeIv = startRetakeRes.data?.data?.interview;
    const attempt2 = startRetakeRes.data?.data?.attempt;
    createdInterviewIds.push(retakeIv?._id);
    check(
      startRetakeRes.status === 201 &&
        attempt2?.attemptNumber === 2 &&
        String(attempt2?.parentAttemptId) === String(attempt1._id) &&
        retakeIv?._id !== verifiedIv._id &&
        retakeIv?.role === verifiedIv.role &&
        retakeIv?.difficulty === verifiedIv.difficulty &&
        retakeIv?.totalQuestions === verifiedIv.totalQuestions,
      '15c. Approved reassessment launches separate Attempt #2 with identical difficulty/question count'
    );

    const duplicateRetakeRes = await httpJson(
      baseUrl,
      'POST',
      `/integrity/attempts/${attempt1._id}/start-reassessment`,
      ownerToken,
      { consentAccepted: true, recordingConsentAccepted: true, preflightPassed: true }
    );
    check(duplicateRetakeRes.status === 409, '15d. Prevents creating multiple retakes from one approved decision (409)');

    // Verify original interview + report remain 100% preserved and untouched
    const verifyOrigReport = await Report.findOne({ interviewId: verifiedIv._id }).lean();
    const verifyOrigResponses = await Response.countDocuments({ interviewId: verifiedIv._id });
    check(
      verifyOrigReport &&
        verifyOrigReport.scores?.overall === origOverallScore &&
        verifyOrigResponses >= 5,
      '15e. Original Attempt #1 submission responses and evaluation report remain intact after Attempt #2 starts'
    );

    // Purge attempt 1 encrypted metadata and verify retention purge works
    const purgeRes = await httpJson(baseUrl, 'DELETE', `/integrity/admin/attempts/${attempt1._id}/evidence`, adminToken);
    const purgedEv = await IntegrityEvent.findOne({ attemptId: attempt1._id, idempotencyKey: 'qa-tab-hidden-1' }).lean();
    check(
      purgeRes.status === 200 && !purgedEv?.encryptedMetadata?.ciphertext && purgedEv?.metadataSummary?.purged === true,
      '15f. Admin evidence purge deletes encrypted metadata cleanly while preserving audit metadata summary'
    );
  } finally {
    geminiClient.generateJson = originalGenerateJson;
    if (server) {
      await new Promise((r) => server.close(r));
    }
    if (originalPolicySnapshot) {
      const { _id, __v, createdAt, updatedAt, ...cleanPolicy } = originalPolicySnapshot;
      await AssessmentPolicy.updateOne({ policyKey: 'default_verified_policy' }, { $set: cleanPolicy }).catch(() => {});
    }
    if (createdInterviewIds.length > 0) {
      const validIds = createdInterviewIds.filter(Boolean);
      const attemptDocs = await AssessmentAttempt.find({ interviewId: { $in: validIds } }).select('_id');
      const attemptIds = attemptDocs.map((a) => a._id);
      await IntegrityEvent.deleteMany({ attemptId: { $in: attemptIds } }).catch(() => {});
      await AssessmentAttempt.deleteMany({ _id: { $in: attemptIds } }).catch(() => {});
      await Response.deleteMany({ interviewId: { $in: validIds } }).catch(() => {});
      await Report.deleteMany({ interviewId: { $in: validIds } }).catch(() => {});
      await Interview.deleteMany({ _id: { $in: validIds } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await InterviewSessionLock.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await PerformanceMetrics.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await Profile.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      const qaUsers = await User.find({ _id: { $in: createdUserIds } }).select('supabaseId').lean();
      const supaIds = qaUsers.map((u) => u.supabaseId).filter(Boolean);
      if (supaIds.length > 0) {
        await mysqlService.query(`DELETE FROM notifications WHERE user_id IN (${supaIds.map(() => '?').join(',')})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM audit_logs WHERE user_id IN (${supaIds.map(() => '?').join(',')})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM user_roles WHERE user_id IN (${supaIds.map(() => '?').join(',')})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM users WHERE id IN (${supaIds.map(() => '?').join(',')})`, supaIds).catch(() => {});
      }
      await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
    }
    await mongoose.disconnect().catch(() => {});
    await mysqlService.close?.().catch(() => {});
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

runSuite().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
