/**
 * Phase 5.4 — Interview Lifecycle Integrity & Completion Reliability Verification Suite
 *
 * Covers:
 * - Workstream 1: Lifecycle States (NOT_STARTED, IN_PROGRESS, ALL_QUESTIONS_ANSWERED, COMPLETED, CANCELLED)
 * - Workstream 2: Answer Persistence, Mutex & Concurrency Protection
 * - Workstream 3: Completion Reliability, In-Flight Lock & Report Deduplication
 * - Workstream 4: Resume-Tailored Setup & Normal Mock Interview Flow
 * - Workstream 5: Question ID Schema Safety (ObjectId & String identifiers)
 * - Workstream 6: Browser Refresh Resilience (Current question null, isAllAnswered true at N/N)
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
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

async function apiRequest(token, endpoint, options = {}) {
  const url = `http://localhost:5000/api/v1${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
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

async function run() {
  console.log('\n===============================================================');
  console.log('  PHASE 5.4 — INTERVIEW LIFECYCLE & COMPLETION RELIABILITY TEST');
  console.log('===============================================================\n');

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysqlService.initialize();

    // 1. Setup Candidate A (Owner)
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

    // Setup Candidate B (Legitimate Second User for Ownership Isolation)
    const userB = await mysqlService.queryOne(
      'SELECT id, email, mongo_user_id FROM users WHERE email = ?',
      ['nodemoon1718@gmail.com']
    );
    assert(Boolean(userB), `Second authenticated candidate user located: ${userB.email}`);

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

    // Clean up any existing active interviews or session locks for user A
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

    // -------------------------------------------------------------
    // WORKSTREAM 4: Resume-Tailored Interview Initialization
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 4: Resume Navigation & Custom Question Setup ---');
    const customResumeQuestion = 'Explain how your distributed microservices handle asynchronous event reconciliation in production.';
    let startRes;
    for (let attempt = 1; attempt <= 3; attempt++) {
      startRes = await apiRequest(tokenA, '/interviews/start', {
        method: 'POST',
        body: {
          category: 'JavaScript',
          role: 'Full Stack Developer',
          difficulty: 'intermediate',
          totalQuestions: 5,
          interviewType: 'technical_fundamentals',
          customQuestion: customResumeQuestion,
        },
      });
      if (startRes.status === 201) break;
      console.warn(`  [RETRY] Start interview returned HTTP ${startRes.status}. Retrying attempt ${attempt}/3...`);
      await new Promise((r) => setTimeout(r, 2000));
    }

    assert(startRes.status === 201, `Interview started with custom question: HTTP ${startRes.status}`);
    const interviewData = startRes.data?.data?.interview;
    let currentQuestion = startRes.data?.data?.currentQuestion;
    assert(Boolean(interviewData), 'Interview payload returned');
    assert(currentQuestion?.questionText === customResumeQuestion, `Question 1 initialized with custom resume question: "${currentQuestion?.questionText?.slice(0, 50)}..."`);
    assert(interviewData?.status === 'in_progress', `Initial interview status is 'in_progress' (actual: ${interviewData?.status})`);
    assert(interviewData?.currentQuestionIndex === 0, `Initial currentQuestionIndex is 0 (actual: ${interviewData?.currentQuestionIndex})`);

    const testInterviewId = interviewData._id;

    // -------------------------------------------------------------
    // WORKSTREAM 1: Lifecycle State 0/N (NOT_STARTED / IN_PROGRESS Q1)
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 1 & 6: Active Session Retrieval at Initial State ---');
    const activeRes0 = await apiRequest(tokenA, '/interviews/active');
    assert(activeRes0.status === 200, `GET /interviews/active returned HTTP ${activeRes0.status}`);
    assert(activeRes0.data?.data?.active?.isAllAnswered === false, 'isAllAnswered is false at initial state');
    assert(activeRes0.data?.data?.active?.currentQuestion?.questionNumber === 1, 'Current question correctly points to Q1');
    assert(activeRes0.data?.data?.active?.interview?.lifecycleState === 'in_progress', 'Lifecycle state is in_progress');

    // -------------------------------------------------------------
    // WORKSTREAM 2: Ownership & Security Enforcement
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 2: Ownership & Authorization Protection ---');
    const unauthorizedAnswerRes = await apiRequest(tokenB, `/interviews/${testInterviewId}/answer`, {
      method: 'POST',
      body: {
        answerText: 'Unauthorized candidate attempting to submit answer to another candidate interview.',
        questionId: currentQuestion.questionId || currentQuestion._id,
      },
    });
    assert(unauthorizedAnswerRes.status === 403, `Candidate B rejected with HTTP 403 Forbidden (actual: ${unauthorizedAnswerRes.status})`);

    const unauthorizedCompleteRes = await apiRequest(tokenB, `/interviews/${testInterviewId}/complete`, {
      method: 'POST',
    });
    assert(unauthorizedCompleteRes.status === 403, `Candidate B complete request rejected with HTTP 403 Forbidden (actual: ${unauthorizedCompleteRes.status})`);

    // -------------------------------------------------------------
    // WORKSTREAM 5: Question ID Schema & Association Validation
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 5: Question ID Schema & Association Validation ---');
    const mismatchedQId = new mongoose.Types.ObjectId().toString();
    const mismatchedRes = await apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
      method: 'POST',
      body: {
        answerText: 'Testing submission with mismatched question identifier.',
        questionId: mismatchedQId,
      },
    });
    assert(mismatchedRes.status === 400, `Mismatched questionId rejected with HTTP 400 (actual: ${mismatchedRes.status})`);
    assert(
      mismatchedRes.data?.message?.includes('Question ID does not match the active question'),
      `Rejection message clearly cites mismatched question association`
    );

    // -------------------------------------------------------------
    // WORKSTREAM 2: Question 1 Submission & Duplicate / Mutex Protection
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 2: Question 1 Submission & Duplicate Protection ---');
    const validQ1Id = currentQuestion.questionId || currentQuestion._id;
    const answer1Res = await apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
      method: 'POST',
      body: {
        answerText: 'We utilize an event outbox pattern with transactional guarantees in PostgreSQL, combined with Kafka idempotent consumers and state machine reconciliation.',
        questionId: validQ1Id,
      },
    });
    assert(answer1Res.status === 200, `Answer 1 submitted successfully: HTTP ${answer1Res.status}`);
    currentQuestion = answer1Res.data?.data?.nextQuestion;
    assert(Boolean(currentQuestion), 'Next question returned in progression');

    // Test duplicate submission for Q1
    const duplicateQ1Res = await apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
      method: 'POST',
      body: {
        answerText: 'Attempting to resubmit answer 1 a second time.',
        questionId: validQ1Id,
      },
    });
    assert(
      duplicateQ1Res.status === 400 || duplicateQ1Res.status === 409,
      `Duplicate/stale submission rejected with HTTP ${duplicateQ1Res.status}`
    );

    // -------------------------------------------------------------
    // WORKSTREAM 1: Mid-Interview Lifecycle State
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 1: Active Session Retrieval Mid-Interview ---');
    const activeResMid = await apiRequest(tokenA, '/interviews/active');
    assert(activeResMid.status === 200, `GET /interviews/active returned HTTP 200`);
    assert(activeResMid.data?.data?.active?.currentQuestion?.questionNumber === 2, `Resumed active question is Q2 (actual: Q${activeResMid.data?.data?.active?.currentQuestion?.questionNumber})`);
    assert(activeResMid.data?.data?.active?.isAllAnswered === false, 'isAllAnswered is false mid-interview');

    // Progress through intermediate questions until the final question is reached
    console.log('\n--- Progressing Through Interview Questions until Final Question ---');
    let dbInterview = await Interview.findById(testInterviewId);
    let totalQuestionsCount = dbInterview.questions.length;
    console.log(`  -> Total questions in this session: ${totalQuestionsCount}`);

    while (currentQuestion && currentQuestion.questionNumber < totalQuestionsCount) {
      console.log(`  -> Submitting answer for Question ${currentQuestion.questionNumber} of ${totalQuestionsCount}...`);
      const ansRes = await apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
        method: 'POST',
        body: {
          answerText: `Detailed architectural explanation for question ${currentQuestion.questionNumber} covering performance, error boundaries, scalability, and lifecycle guarantees.`,
          questionId: currentQuestion.questionId || currentQuestion._id,
        },
      });
      if (ansRes.status !== 200) {
        console.error(`Error answering Q${currentQuestion.questionNumber}:`, ansRes.data);
      }
      assert(ansRes.status === 200, `Question ${currentQuestion.questionNumber} answered successfully`);
      currentQuestion = ansRes.data?.data?.nextQuestion;
      dbInterview = await Interview.findById(testInterviewId);
      totalQuestionsCount = dbInterview.questions.length;
    }

    assert(Boolean(currentQuestion), `Reached final question (Question ${currentQuestion?.questionNumber} of ${totalQuestionsCount})`);

    // -------------------------------------------------------------
    // WORKSTREAM 2: Concurrent Answer Submissions on Final Question
    // -------------------------------------------------------------
    console.log(`\n--- WORKSTREAM 2: Concurrent Answer Submissions on Final Question (Q${currentQuestion.questionNumber}) ---`);
    const finalQId = currentQuestion.questionId || currentQuestion._id;
    const finalQNum = currentQuestion.questionNumber;

    let concurrentResults;
    let statuses;
    let successCount = 0;
    let conflictCount = 0;

    for (let raceAttempt = 1; raceAttempt <= 2; raceAttempt++) {
      const concurrentAnswerCalls = [
        apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
          method: 'POST',
          body: {
            answerText: 'Solution A: We implement circuit breakers with Netflix Hystrix/Resilience4j and graceful degradation fallbacks.',
            questionId: finalQId,
          },
        }),
        apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
          method: 'POST',
          body: {
            answerText: 'Solution B: We implement exponential backoff retry policies and distributed dead letter queues.',
            questionId: finalQId,
          },
        }),
      ];

      concurrentResults = await Promise.all(concurrentAnswerCalls);
      statuses = concurrentResults.map((r) => r.status);
      console.log(`  -> Concurrent submission statuses: [${statuses.join(', ')}]`);
      successCount = statuses.filter((s) => s === 200).length;
      conflictCount = statuses.filter((s) => s === 409 || s === 400).length;

      if (successCount === 1) break;
      if (statuses.includes(503) || statuses.includes(504)) {
        console.warn(`  [RETRY] Gemini temporary network timeout during concurrent race. Retrying race attempt...`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }

    assert(successCount === 1, `Exactly one concurrent submission succeeded on final question (actual: ${successCount})`);
    assert(conflictCount >= 1, `The concurrent race submission was rejected safely (actual: ${conflictCount})`);

    // Verify response count in database for final question is strictly 1
    const dbResponsesFinal = await Response.find({ interviewId: testInterviewId, questionNumber: finalQNum });
    assert(dbResponsesFinal.length === 1, `Database integrity: exactly 1 Response document exists for Q${finalQNum} (actual: ${dbResponsesFinal.length})`);

    // -------------------------------------------------------------
    // WORKSTREAM 1 & 6: Lifecycle State ALL_QUESTIONS_ANSWERED
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 1 & 6: Active Session Retrieval at ALL_QUESTIONS_ANSWERED State ---');
    const dbInterviewAllAnswered = await Interview.findById(testInterviewId);
    assert(
      dbInterviewAllAnswered.status === 'all_questions_answered',
      `Interview status transitioned to 'all_questions_answered' (actual: ${dbInterviewAllAnswered.status})`
    );

    const activeResAllAnswered = await apiRequest(tokenA, '/interviews/active');
    assert(activeResAllAnswered.status === 200, `GET /interviews/active returned HTTP 200`);
    assert(activeResAllAnswered.data?.data?.active?.isAllAnswered === true, 'isAllAnswered is strictly true');
    assert(activeResAllAnswered.data?.data?.active?.isReadyToComplete === true, 'isReadyToComplete is strictly true');
    assert(activeResAllAnswered.data?.data?.active?.currentQuestion === null, 'currentQuestion is strictly null (zero Q1 fallback!)');
    assert(
      activeResAllAnswered.data?.data?.active?.lifecycleState === 'all_questions_answered',
      `Active interview lifecycleState is 'all_questions_answered'`
    );

    // Verify that attempting to submit an answer after all questions answered returns ALL_QUESTIONS_ANSWERED
    const postAllAnswerRes = await apiRequest(tokenA, `/interviews/${testInterviewId}/answer`, {
      method: 'POST',
      body: {
        answerText: 'Attempting to answer beyond last question.',
        questionId: finalQId,
      },
    });
    assert(postAllAnswerRes.status === 400, `Answering when all questions are answered rejected with HTTP 400 (actual: ${postAllAnswerRes.status})`);
    assert(
      postAllAnswerRes.data?.code === 'ALL_QUESTIONS_ANSWERED' || postAllAnswerRes.data?.message?.includes('All questions have been answered'),
      `Rejection code specifies ALL_QUESTIONS_ANSWERED`
    );

    // -------------------------------------------------------------
    // WORKSTREAM 3: Concurrent Completion Requests & Report Deduplication
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 3: Concurrent Completion & Report Deduplication ---');
    const concurrentCompleteCalls = [
      apiRequest(tokenA, `/interviews/${testInterviewId}/complete`, { method: 'POST' }),
      apiRequest(tokenA, `/interviews/${testInterviewId}/complete`, { method: 'POST' }),
    ];

    const completeResults = await Promise.all(concurrentCompleteCalls);
    const completeStatuses = completeResults.map((r) => r.status);
    console.log(`  -> Concurrent complete statuses: [${completeStatuses.join(', ')}]`);

    assert(
      completeStatuses.every((s) => s === 200),
      `All concurrent completion calls returned HTTP 200 without failure (actual: [${completeStatuses.join(', ')}])`
    );

    const report1 = completeResults[0].data?.data?.report;
    const report2 = completeResults[1].data?.data?.report;
    assert(Boolean(report1 && report2), 'Both concurrent calls returned report objects');
    assert(report1._id === report2._id, `Both requests returned the exact same Report ID: ${report1._id}`);

    // Verify Report count in database
    const dbReports = await Report.find({ interviewId: testInterviewId });
    assert(dbReports.length === 1, `Exactly 1 Report document exists in MongoDB (actual: ${dbReports.length})`);

    // Verify Interview status in database
    const finalInterview = await Interview.findById(testInterviewId);
    assert(finalInterview.status === 'completed', `Interview status is 'completed' (actual: ${finalInterview.status})`);
    assert(finalInterview.overallScore > 0, `Overall score persisted on interview: ${finalInterview.overallScore}`);

    // Verify SessionLock was deleted
    const sessionLock = await InterviewSessionLock.findOne({ userId: userA.mongo_user_id });
    assert(!sessionLock, 'InterviewSessionLock was cleanly removed upon completion');

    // -------------------------------------------------------------
    // WORKSTREAM 3: Idempotent Repeated Completion Call
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 3: Idempotent Repeated Completion Call ---');
    const repeatedCompleteRes = await apiRequest(tokenA, `/interviews/${testInterviewId}/complete`, { method: 'POST' });
    assert(repeatedCompleteRes.status === 200, `Repeated complete request returned HTTP 200 (actual: ${repeatedCompleteRes.status})`);
    assert(repeatedCompleteRes.data?.data?.report?._id === report1._id, 'Repeated call idempotently returned the existing report');

    // -------------------------------------------------------------
    // WORKSTREAM 6: Post-Completion Active Session Check
    // -------------------------------------------------------------
    console.log('\n--- WORKSTREAM 6: Post-Completion Active Session State ---');
    const activeResAfterComplete = await apiRequest(tokenA, '/interviews/active');
    assert(activeResAfterComplete.status === 200, `GET /interviews/active returned HTTP 200`);
    assert(activeResAfterComplete.data?.data?.active === null, 'Active session is null after completion (no lingering interview)');

    console.log('\n===============================================================');
    console.log(`  PHASE 5.4 VERIFICATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  }
}

run();
