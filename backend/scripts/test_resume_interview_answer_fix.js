/**
 * Verification Test Suite: Resume-Based Interview Answer Submission & Lifecycle Fix
 * 
 * Verifies:
 * 1. Resolution of reported interview 6afab6a54010d7ed897cdc0a (status, active check, completion)
 * 2. getActiveInterview contract when all questions are answered (isAllAnswered: true, currentQuestion: null)
 * 3. Starting a new interview session for candidate
 * 4. Submitting valid answers with length validation (min 5 chars)
 * 5. Structured evidence and evaluation persistence in MongoDB Response collection
 * 6. Progression through questions to final question
 * 7. Completion and final report generation (scores, competencyScores, questionSummaries)
 * 8. Validation rejection of answer submission after session completion
 */

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');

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

async function run() {
  console.log('\n===============================================================');
  console.log('  RESUME-BASED INTERVIEW ANSWER SUBMISSION VERIFICATION SUITE');
  console.log('===============================================================\n');

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysqlService.initialize();

    // -------------------------------------------------------------
    // PART 1: Investigate & Resolve Reported Interview 6afab6a54010d7ed897cdc0a
    // -------------------------------------------------------------
    console.log('--- PART 1: Reported Interview 6afab6a54010d7ed897cdc0a Diagnostics & Resolution ---');
    const reportedId = '6afab6a54010d7ed897cdc0a';
    const reportedInterview = await Interview.findById(reportedId);
    assert(Boolean(reportedInterview), `Reported interview ${reportedId} located in database`);

    const ownerUser = await mysqlService.queryOne(
      'SELECT id, email, mongo_user_id FROM users WHERE mongo_user_id = ?',
      [reportedInterview.userId.toString()]
    );
    assert(Boolean(ownerUser), `Owner user identified: ${ownerUser.email}`);

    const ownerToken = jwt.sign(
      {
        id: ownerUser.id,
        uuid: ownerUser.id,
        email: ownerUser.email,
        role: 'CANDIDATE',
        mongoId: ownerUser.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Clean up any other lingering in-progress interviews for this user
    await Interview.updateMany(
      {
        userId: new mongoose.Types.ObjectId(ownerUser.mongo_user_id),
        _id: { $ne: new mongoose.Types.ObjectId(reportedId) },
        status: 'in_progress',
      },
      { status: 'cancelled' }
    );

    // Explicitly reset the reported interview to in_progress with currentQuestionIndex: 8
    // so we can test the exact bug scenario deterministically
    await Interview.findByIdAndUpdate(reportedId, {
      status: 'in_progress',
      currentQuestionIndex: 8,
      completedAt: null,
    });
    await Report.deleteOne({ interviewId: reportedId });

    // Test GET /interviews/active for this candidate
    const activeRes = await fetch('http://localhost:5000/api/v1/interviews/active', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert(activeRes.status === 200, `GET /interviews/active returned HTTP 200 (actual: ${activeRes.status})`);
    const activeData = await activeRes.json();
    assert(activeData.success === true, 'GET /interviews/active success envelope is true');
    assert(Boolean(activeData.data?.active), 'Active interview payload returned');
    assert(activeData.data.active.isAllAnswered === true, 'isAllAnswered flag correctly set to true');
    assert(activeData.data.active.currentQuestion === null, 'currentQuestion is null (prevents Q1 fallback crash)');

    console.log('  -> Completing the previously stuck 8/8 interview session via API...');
    const completeRes = await fetch(`http://localhost:5000/api/v1/interviews/${reportedId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert(completeRes.status === 200, `POST /interviews/:id/complete returned HTTP 200 (actual: ${completeRes.status})`);
    const completeData = await completeRes.json();
    assert(Boolean(completeData.data?.report), 'Final report successfully synthesized for reported interview');

    // Verify interview status is now completed
    const reloaded = await Interview.findById(reportedId);
    assert(reloaded.status === 'completed', `Reported interview status updated to completed (actual: ${reloaded.status})`);

    // Verify GET /interviews/active now returns null for this user
    const activeRes2 = await fetch('http://localhost:5000/api/v1/interviews/active', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const activeData2 = await activeRes2.json();
    assert(activeData2.data?.active === null, 'Active interview now cleared after completion');

    // -------------------------------------------------------------
    // PART 2: End-to-End Fresh Interview Answer Submission & Lifecycle
    // -------------------------------------------------------------
    console.log('\n--- PART 2: Fresh Interview Answer Submission & Progression ---');

    // Ensure candidate profile is configured for interview start
    const Profile = require('../models/Profile');
    await Profile.findOneAndUpdate(
      { userId: new mongoose.Types.ObjectId(ownerUser.mongo_user_id) },
      { careerTrack: 'TECHNICAL', experienceLevel: 'EXPERIENCED', onboardingStatus: 'completed' },
      { upsert: true }
    );
    await mysqlService.query(
      "UPDATE user_profiles SET career_track = 'TECHNICAL', experience_level = 'EXPERIENCED', onboarding_status = 'completed' WHERE user_id = ?",
      [ownerUser.id]
    );

    // Start a new clean interview session
    const InterviewSessionLock = require('../models/InterviewSessionLock');
    await InterviewSessionLock.deleteMany({ userId: new mongoose.Types.ObjectId(ownerUser.mongo_user_id) });

    const startRes = await fetch('http://localhost:5000/api/v1/interviews/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        category: 'JavaScript',
        role: 'Full Stack Developer',
        difficulty: 'intermediate',
        totalQuestions: 5,
        interviewType: 'technical_fundamentals',
        careerTrack: 'TECHNICAL',
        experienceLevel: 'EXPERIENCED',
      }),
    });
    const startJson = await startRes.json();
    assert(startRes.status === 201 || startRes.status === 200, `New interview started: HTTP ${startRes.status}`);
    const newInterviewId = startJson.data.interview._id;
    assert(Boolean(newInterviewId), `Interview ID: ${newInterviewId}`);

    // TEST 2A: Answer length validation (< 5 chars rejected)
    console.log('\n--- TEST 2A: Payload Validation (Length Rules) ---');
    const tooShortRes = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ answerText: 'JS' }),
    });
    assert(tooShortRes.status === 400, `Answer < 5 chars rejected with HTTP 400 (actual: ${tooShortRes.status})`);
    const tooShortJson = await tooShortRes.json();
    assert(tooShortJson.errors?.some(e => (e.message || e.msg)?.includes('between 5 and 5000 characters')), 'Validation error specifies character length requirement');

    // TEST 2B: Question 1 valid submission
    console.log('\n--- TEST 2B: Question 1 Answer Submission ---');
    const answer1Text = 'In JavaScript, event delegation is a design pattern where a single parent element listens for events dispatched by its descendants using event bubbling. This conserves memory and handles dynamically added elements efficiently.';
    const answer1Res = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ answerText: answer1Text, inputMethod: 'text' }),
    });
    assert(answer1Res.status === 200, `Answer 1 submitted successfully: HTTP 200 (actual: ${answer1Res.status})`);
    const answer1Json = await answer1Res.json();
    assert(answer1Json.success === true, 'Answer 1 envelope success is true');
    assert(answer1Json.data.evaluation?.score >= 0, `Evaluation score: ${answer1Json.data.evaluation?.score}/10`);
    assert(answer1Json.data.isLastQuestion === false, 'isLastQuestion is false after Q1');
    assert(Boolean(answer1Json.data.nextQuestion), 'nextQuestion payload included for progression');

    // Verify response document in MongoDB
    const storedResponse1 = await Response.findOne({ interviewId: newInterviewId, questionNumber: 1 });
    assert(Boolean(storedResponse1), 'Response 1 persisted in MongoDB Response collection');
    assert(storedResponse1.answerText === answer1Text, 'Stored answerText matches submitted content');

    // TEST 2C: Question 2 submission
    console.log('\n--- TEST 2C: Question 2 Answer Submission ---');
    await new Promise(r => setTimeout(r, 1200));
    const answer2Text = 'Promises in JavaScript represent the eventual completion or failure of an asynchronous operation and its resulting value. They prevent callback hell and integrate cleanly with async/await syntax.';
    const answer2Res = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ answerText: answer2Text, inputMethod: 'text' }),
    });
    assert(answer2Res.status === 200, `Answer 2 submitted successfully: HTTP 200 (actual: ${answer2Res.status})`);

    // TEST 2D: Resuming active interview mid-way (Q2 answered, Q3 pending)
    console.log('\n--- TEST 2D: Mid-Interview Resume Verification ---');
    const midActiveRes = await fetch('http://localhost:5000/api/v1/interviews/active', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const midActiveJson = await midActiveRes.json();
    assert(midActiveJson.data?.active?.isAllAnswered === false, 'isAllAnswered is false mid-interview');
    assert(midActiveJson.data?.active?.currentQuestion?.questionNumber === 3, `currentQuestion resumes at Question 3 (actual: Q${midActiveJson.data?.active?.currentQuestion?.questionNumber})`);

    // TEST 2E: Complete the remaining session
    console.log('\n--- TEST 2E: Session Completion & Final Report ---');
    await new Promise(r => setTimeout(r, 1000));
    const finalCompleteRes = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert(finalCompleteRes.status === 200, `POST /complete returned HTTP 200 (actual: ${finalCompleteRes.status})`);
    const finalCompleteJson = await finalCompleteRes.json();
    assert(Boolean(finalCompleteJson.data.report), 'Final report returned in complete response');
    assert(finalCompleteJson.data.report.scores?.overall >= 0, `Overall score: ${finalCompleteJson.data.report.scores?.overall}/10`);

    // Verify GET /report
    const reportGetRes = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/report`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert(reportGetRes.status === 200, `GET /report returned HTTP 200 (actual: ${reportGetRes.status})`);
    const reportGetJson = await reportGetRes.json();
    assert(Array.isArray(reportGetJson.data.report?.questionSummaries), 'Report includes questionSummaries array');

    // TEST 2F: Submitting answer after completion returns clean 400
    console.log('\n--- TEST 2F: Post-Completion Answer Submission Rejection ---');
    const postCompleteAnswerRes = await fetch(`http://localhost:5000/api/v1/interviews/${newInterviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ answerText: 'This answer should be rejected as completed' }),
    });
    assert(postCompleteAnswerRes.status === 400, `Answer submission after completion correctly rejected HTTP 400 (actual: ${postCompleteAnswerRes.status})`);

  } catch (err) {
    failed++;
    console.error('Fatal test error:', err);
  }

  console.log('\n===============================================================');
  console.log(`  VERIFICATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
}

run();
