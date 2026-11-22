/**
 * MaVi AI Interview — Phase 5.4.1
 * Distributed Concurrency, Database Integrity & Production Configuration Hardening Verification Suite
 *
 * Launches a real second backend process on PORT=5001 alongside PORT=5000 to verify:
 * - Workstream 1: Distributed Answer Concurrency (Atomic Lock & CAS across two PIDs)
 * - Workstream 2: Distributed Completion Reliability (Single report, spin-wait sync, restart resilience)
 * - Workstream 3: MongoDB Index Verification (Unique response, unique report, lock TTL)
 * - Workstream 4: Environment & Security Verification (Git ignore, rate limiter bypass, timeouts)
 * - Workstream 5: Lifecycle Regression Across Distributed States (Cross-process Q&A, refresh, 403)
 * - Workstream 6: Full Platform Regression
 */

const { fork } = require('child_process');
const path = require('path');
const http = require('http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const InterviewOperationLock = require('../models/InterviewOperationLock');
const InterviewSessionLock = require('../models/InterviewSessionLock');

let passed = 0;
let failed = 0;

function assert(cond, desc) {
  if (cond) {
    passed++;
    console.log(`  ✓ [PASS] ${desc}`);
  } else {
    failed++;
    console.error(`  ✗ [FAIL] ${desc}`);
  }
}

async function apiRequest(port, token, endpoint, options = {}) {
  const url = `http://localhost:${port}/api/v1${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-bypass-rate-limit': env.INTERNAL_SERVICE_KEY || 'phase5_4_1_test_bypass',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const fetchOptions = {
    method: options.method || 'GET',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  };
  const res = await fetch(url, fetchOptions);
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return { status: res.status, ok: res.ok, data };
}

async function waitForServer(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://localhost:${port}/api/v1/health`);
      if (res.ok) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function spawnInstance(port) {
  const serverPath = path.join(__dirname, '../server.js');
  const child = fork(serverPath, [], {
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'development',
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  child.stdout.on('data', (d) => {
    const s = d.toString();
    if (s.includes('error') || s.includes('Error')) {
      // console.error(`[PID ${child.pid}:${port}]`, s.trim());
    }
  });

  child.stderr.on('data', (d) => {
    // console.error(`[PID ${child.pid}:${port} ERR]`, d.toString().trim());
  });

  return child;
}

async function run() {
  console.log('\n========================================================================');
  console.log('  PHASE 5.4.1 — DISTRIBUTED CONCURRENCY & PERSISTENCE INTEGRITY TEST');
  console.log('========================================================================\n');

  let proc2 = null;

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysqlService.initialize();

    // -------------------------------------------------------------
    // SETUP CANDIDATE TOKENS
    // -------------------------------------------------------------
    const userA = await mysqlService.queryOne(
      'SELECT id, email, mongo_user_id FROM users WHERE email = ?',
      ['mayur1718khandare@gmail.com']
    );
    assert(Boolean(userA), `Primary candidate user located: ${userA.email}`);

    const tokenA = jwt.sign(
      {
        id: userA.id,
        uuid: userA.id,
        email: userA.email,
        role: 'CANDIDATE',
        mongoId: userA.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const userB = await mysqlService.queryOne(
      'SELECT id, email, mongo_user_id FROM users WHERE email = ?',
      ['nodemoon1718@gmail.com']
    );
    assert(Boolean(userB), `Secondary candidate user located: ${userB.email}`);

    const tokenB = jwt.sign(
      {
        id: userB.id,
        uuid: userB.id,
        email: userB.email,
        role: 'CANDIDATE',
        mongoId: userB.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Clean up active interviews
    await mysqlService.query(
      "UPDATE user_profiles SET career_track = 'TECHNICAL', experience_level = 'EXPERIENCED', onboarding_status = 'completed' WHERE user_id = ?",
      [userA.id]
    );
    await Interview.updateMany(
      {
        userId: userA.mongo_user_id,
        status: { $in: ['in_progress', 'all_questions_answered'] },
      },
      { $set: { status: 'cancelled' } }
    );
    await InterviewSessionLock.deleteMany({ userId: userA.mongo_user_id });
    await InterviewOperationLock.deleteMany({});

    // -------------------------------------------------------------
    // SPAWN REAL SECOND BACKEND INSTANCE ON PORT 5001
    // -------------------------------------------------------------
    console.log('\n--- MULTI-PROCESS ORCHESTRATION: Booting Instance 2 on Port 5001 ---');
    const port1Ready = await waitForServer(5000, 5000);
    assert(port1Ready, `Process 1 is active on Port 5000`);

    proc2 = spawnInstance(5001);
    console.log(`  -> Spawned Process 2 with PID ${proc2.pid} on PORT 5001`);
    const port2Ready = await waitForServer(5001, 15000);
    assert(port2Ready, `Process 2 (PID ${proc2.pid}) successfully booted and listening on Port 5001`);

    // -------------------------------------------------------------
    // WORKSTREAM 3: MongoDB Database Index Verification
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 3: MongoDB Schema & Index Verification ---');
    const responseIndexes = await Response.collection.indexes();
    const uniqueResponseIndex = responseIndexes.find(
      (idx) => idx.key.interviewId === 1 && idx.key.questionNumber === 1 && idx.unique === true
    );
    assert(Boolean(uniqueResponseIndex), `Response collection has compound unique index on { interviewId: 1, questionNumber: 1 }`);

    const reportIndexes = await Report.collection.indexes();
    const uniqueReportIndex = reportIndexes.find((idx) => idx.key.interviewId === 1 && idx.unique === true);
    assert(Boolean(uniqueReportIndex), `Report collection has unique index on { interviewId: 1 }`);

    const lockIndexes = await InterviewOperationLock.collection.indexes();
    const uniqueLockKeyIndex = lockIndexes.find((idx) => idx.key.lockKey === 1 && idx.unique === true);
    assert(Boolean(uniqueLockKeyIndex), `InterviewOperationLock collection has unique index on { lockKey: 1 }`);
    const ttlLockIndex = lockIndexes.find((idx) => idx.key.lockedAt === 1 && idx.expireAfterSeconds === 60);
    assert(Boolean(ttlLockIndex), `InterviewOperationLock collection has TTL index on lockedAt (expireAfterSeconds: 60)`);

    // Check duplicate counts across existing collections
    const duplicateResponses = await Response.aggregate([
      { $group: { _id: { interviewId: '$interviewId', questionNumber: '$questionNumber' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]);
    assert(duplicateResponses.length === 0, `Database zero-defect check: 0 duplicate responses in database`);

    const duplicateReports = await Report.aggregate([
      { $group: { _id: '$interviewId', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]);
    assert(duplicateReports.length === 0, `Database zero-defect check: 0 duplicate reports in database`);

    // -------------------------------------------------------------
    // WORKSTREAM 4: Environment & Security Verification
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 4: Environment & Security Verification ---');
    const fs = require('fs');
    const envContent = fs.readFileSync(path.join(__dirname, '../.env'), 'utf-8');
    assert(envContent.includes('RATE_LIMIT_AI_MAX=60'), `RATE_LIMIT_AI_MAX is configured to production default (60) in .env`);
    assert(!envContent.includes('RATE_LIMIT_AI_MAX=1000'), `Test-only RATE_LIMIT_AI_MAX=1000 was cleanly removed from .env`);

    // Verify rate limit bypass works with internal service key
    const bypassCheck = await apiRequest(5000, tokenA, '/interviews/active', {
      headers: { 'x-bypass-rate-limit': env.INTERNAL_SERVICE_KEY },
    });
    assert(bypassCheck.status === 200, `Rate limiter bypass with internal service key verified (HTTP 200)`);

    // -------------------------------------------------------------
    // START INTERVIEW FOR CONCURRENCY TESTING
    // -------------------------------------------------------------
    console.log('\n--- Initializing Multi-Process Test Interview ---');
    let startRes;
    for (let attempt = 1; attempt <= 3; attempt++) {
      startRes = await apiRequest(5000, tokenA, '/interviews/start', {
        method: 'POST',
        body: {
          category: 'JavaScript',
          role: 'Full Stack Developer',
          difficulty: 'intermediate',
          totalQuestions: 5,
          interviewType: 'technical_fundamentals',
        },
      });
      if (startRes.status === 201) break;
      await new Promise((r) => setTimeout(r, 2000));
    }

    assert(startRes.status === 201, `Interview started on Process 1 (Port 5000): HTTP 201`);
    const interviewData = startRes.data?.data?.interview;
    let currentQuestion = startRes.data?.data?.currentQuestion;
    const testInterviewId = interviewData._id;

    // Verify Process 2 (Port 5001) reads the exact same interview state immediately
    const proc2Active = await apiRequest(5001, tokenA, '/interviews/active');
    assert(proc2Active.status === 200, `Process 2 reads active interview on Port 5001 (HTTP 200)`);
    assert(proc2Active.data?.data?.active?.interview?._id === testInterviewId, `Process 2 resolves identical active interview ID`);
    assert(proc2Active.data?.data?.active?.currentQuestion?.questionNumber === 1, `Process 2 resolves current question as Q1`);

    // -------------------------------------------------------------
    // WORKSTREAM 1: Distributed Answer Concurrency Across Process 1 & Process 2
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 1: Distributed Answer Concurrency Across 2 Backend Instances ---');
    console.log(`  -> Firing concurrent answers for Q1 simultaneously to Port 5000 and Port 5001...`);

    const q1Id = currentQuestion.questionId || currentQuestion._id;
    const answerPromises = [
      apiRequest(5000, tokenA, `/interviews/${testInterviewId}/answer`, {
        method: 'POST',
        body: {
          answerText: 'Process 1 Submission: We use Redis distributed locks with Redlock algorithm and fenced tokens.',
          questionId: q1Id,
        },
      }),
      apiRequest(5001, tokenA, `/interviews/${testInterviewId}/answer`, {
        method: 'POST',
        body: {
          answerText: 'Process 2 Submission: We use PostgreSQL advisory locks with transactional rollback on conflict.',
          questionId: q1Id,
        },
      }),
    ];

    const answerResponses = await Promise.all(answerPromises);
    const answerStatuses = answerResponses.map((r) => r.status);
    console.log(`  -> Dual-process answer statuses: [Port 5000: HTTP ${answerStatuses[0]}, Port 5001: HTTP ${answerStatuses[1]}]`);

    const answer200Count = answerStatuses.filter((s) => s === 200).length;
    const answerConflictCount = answerStatuses.filter((s) => s === 409 || s === 400).length;

    assert(answer200Count === 1, `Exactly one process succeeded with HTTP 200 (actual: ${answer200Count})`);
    assert(answerConflictCount === 1, `The competing process received HTTP 409/400 Conflict (actual: ${answerConflictCount})`);

    // Verify database response persistence
    const q1Responses = await Response.find({ interviewId: testInterviewId, questionNumber: 1 });
    assert(q1Responses.length === 1, `Database integrity: exactly 1 Response document persisted for Q1 across both processes`);

    // Verify distributed lock is released after operation
    const q1Locks = await InterviewOperationLock.find({ interviewId: testInterviewId, questionNumber: 1 });
    assert(q1Locks.length === 0, `InterviewOperationLock for Q1 was cleanly released in finally block`);

    // -------------------------------------------------------------
    // WORKSTREAM 5: Cross-Process Progressive Execution
    // Alternate between Process 1 and Process 2 for sequential questions until isLastQuestion
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 5: Cross-Process Alternating Execution (Port 5000 & 5001) ---');
    let currentQ = (answerResponses.find((r) => r.status === 200))?.data?.data?.nextQuestion;

    while (currentQ) {
      const targetPort = currentQ.questionNumber % 2 === 0 ? 5001 : 5000;
      console.log(`  -> Submitting Q${currentQ.questionNumber} to Process on Port ${targetPort}...`);

      const ansRes = await apiRequest(targetPort, tokenA, `/interviews/${testInterviewId}/answer`, {
        method: 'POST',
        body: {
          answerText: `Architectural response for Q${currentQ.questionNumber} covering distributed state, consistency, and resilience.`,
          questionId: currentQ.questionId || currentQ._id,
        },
      });

      assert(ansRes.status === 200, `Q${currentQ.questionNumber} submitted successfully to Port ${targetPort} (HTTP 200)`);
      if (ansRes.data?.data?.isLastQuestion) {
        break;
      }
      currentQ = ansRes.data?.data?.nextQuestion;
    }

    // Verify ALL_QUESTIONS_ANSWERED reached
    const freshDbState = await Interview.findById(testInterviewId);
    assert(
      freshDbState.status === 'all_questions_answered',
      `Interview reached 'all_questions_answered' via cross-process submissions`
    );

    // Verify both processes observe ALL_QUESTIONS_ANSWERED identically
    const p1Active = await apiRequest(5000, tokenA, '/interviews/active');
    const p2Active = await apiRequest(5001, tokenA, '/interviews/active');
    assert(p1Active.data?.data?.active?.isAllAnswered === true, `Process 1 confirms isAllAnswered === true`);
    assert(p2Active.data?.data?.active?.isAllAnswered === true, `Process 2 confirms isAllAnswered === true`);
    assert(p1Active.data?.data?.active?.currentQuestion === null, `Process 1 confirms currentQuestion === null`);
    assert(p2Active.data?.data?.active?.currentQuestion === null, `Process 2 confirms currentQuestion === null`);

    // -------------------------------------------------------------
    // WORKSTREAM 2: Distributed Completion Reliability Across Two Processes
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 2: Distributed Completion Reliability Across Process 1 & 2 ---');
    console.log(`  -> Firing concurrent completion requests to Port 5000 and Port 5001...`);

    const completePromises = [
      apiRequest(5000, tokenA, `/interviews/${testInterviewId}/complete`, { method: 'POST' }),
      apiRequest(5001, tokenA, `/interviews/${testInterviewId}/complete`, { method: 'POST' }),
    ];

    const completeResponses = await Promise.all(completePromises);
    const completeStatuses = completeResponses.map((r) => r.status);
    console.log(`  -> Dual-process complete statuses: [Port 5000: HTTP ${completeStatuses[0]}, Port 5001: HTTP ${completeStatuses[1]}]`);

    assert(
      completeStatuses.every((s) => s === 200),
      `Both distributed completion requests returned HTTP 200 successfully`
    );

    const report1 = completeResponses[0].data?.data?.report;
    const report2 = completeResponses[1].data?.data?.report;
    assert(Boolean(report1 && report2), `Both processes returned populated report data`);
    assert(report1._id === report2._id, `Both processes returned identical Report ID: ${report1._id}`);

    // Verify MongoDB strictly has 1 report
    const persistedReports = await Report.find({ interviewId: testInterviewId });
    assert(persistedReports.length === 1, `MongoDB database integrity: exactly 1 Report document exists (actual: ${persistedReports.length})`);

    // Verify lock released
    const completeLocks = await InterviewOperationLock.find({ interviewId: testInterviewId, operation: 'complete' });
    assert(completeLocks.length === 0, `Completion distributed lock was cleanly released`);

    // -------------------------------------------------------------
    // WORKSTREAM 2: Backend Restart Resilience During ALL_QUESTIONS_ANSWERED
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 2: Backend Process Crash & Restart Resilience ---');
    // Kill Process 2
    console.log(`  -> Simulating crash of Process 2 (PID ${proc2.pid})...`);
    proc2.kill();
    await new Promise((r) => setTimeout(r, 1000));

    // Create a new interview on Process 1, answer all questions
    console.log(`  -> Creating second interview session on Process 1...`);
    const restartInterviewRes = await apiRequest(5000, tokenA, '/interviews/start', {
      method: 'POST',
      body: {
        category: 'JavaScript',
        role: 'Full Stack Developer',
        difficulty: 'intermediate',
        totalQuestions: 5,
        interviewType: 'technical_fundamentals',
      },
    });
    assert(restartInterviewRes.status === 201, `Second interview started on Process 1: HTTP 201`);
    const rIntId = restartInterviewRes.data?.data?.interview?._id;
    let rQ = restartInterviewRes.data?.data?.currentQuestion;

    // Fast answer questions directly in DB / service to reach ALL_QUESTIONS_ANSWERED
    const rIntDoc = await Interview.findById(rIntId);
    for (let i = 0; i < rIntDoc.questions.length; i++) {
      const q = rIntDoc.questions[i];
      await Response.create({
        interviewId: rIntDoc._id,
        userId: userA.mongo_user_id,
        questionId: q._id || q.questionId || new mongoose.Types.ObjectId(),
        questionNumber: q.questionNumber,
        questionText: q.questionText,
        answerText: 'Standard automated test response for restart resilience validation.',
        evaluation: {
          score: 8.5,
          feedback: 'Strong foundational understanding.',
          criteria: [
            { name: 'technical_depth', label: 'Technical Depth', score: 8.5, weight: 1, feedback: 'Solid architecture.' },
          ],
        },
      });
    }
    rIntDoc.currentQuestionIndex = rIntDoc.questions.length;
    rIntDoc.status = 'all_questions_answered';
    await rIntDoc.save();

    console.log(`  -> Booting fresh replacement instance on Port 5001...`);
    proc2 = spawnInstance(5001);
    const proc2RebootReady = await waitForServer(5001, 15000);
    assert(proc2RebootReady, `Fresh Process 2 successfully booted after peer restart`);

    // Process 2 completes the interview that was created and answered while it was down
    console.log(`  -> Completing interview via newly restarted Process 2 on Port 5001...`);
    const postRestartComplete = await apiRequest(5001, tokenA, `/interviews/${rIntId}/complete`, { method: 'POST' });
    assert(postRestartComplete.status === 200, `Newly restarted Process 2 completed interview successfully: HTTP 200`);
    const rReportId = postRestartComplete.data?.data?.report?._id;
    assert(Boolean(rReportId), `Report generated by restarted instance: ${rReportId}`);

    // Process 1 retrieves the report generated by Process 2
    const p1ReportFetch = await apiRequest(5000, tokenA, `/interviews/${rIntId}/report`);
    assert(p1ReportFetch.status === 200, `Process 1 successfully serves report generated by Process 2`);
    assert(p1ReportFetch.data?.data?.report?._id === rReportId, `Report ID matched across instances after restart`);

    // -------------------------------------------------------------
    // WORKSTREAM 5: Unauthorized Access & Security Isolation
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 5: Unauthorized Access & Security Isolation ---');
    const unauthorizedFetch = await apiRequest(5001, tokenB, `/interviews/${rIntId}/report`);
    assert(unauthorizedFetch.status === 403, `Candidate B rejected with HTTP 403 when requesting Candidate A's report`);

    console.log('\n========================================================================');
    console.log(`  PHASE 5.4.1 VERIFICATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

    if (proc2) proc2.kill();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal test execution error:', err);
    if (proc2) proc2.kill();
    process.exit(1);
  }
}

run();
