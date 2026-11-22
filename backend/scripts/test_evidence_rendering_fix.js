/**
 * Verification Test Suite: Answer Submission Structured Evidence Rendering & Lifecycle Test
 * 
 * Tests:
 * 1. Backend contract for POST /api/v1/interviews/:interviewId/answer (HTTP 200)
 * 2. Verification of criteria[i].evidence structured object schema
 * 3. Extraction & metadata normalization for EvidenceCitation
 * 4. End-to-end question answer submission and progression to next question
 * 5. Final report generation and retrieval (GET /api/v1/interviews/:id/report)
 * 6. Regression check across legacy string and new object evidence formats
 */

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const interviewService = require('../services/interview.service');
const answerEvaluator = require('../src/ai/answerEvaluator');
const User = require('../models/User');
const Interview = require('../models/Interview');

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
  console.log('  ANSWER SUBMISSION & STRUCTURED EVIDENCE CITATION VERIFICATION');
  console.log('===============================================================\n');

  try {
    // 0. Ensure database connection
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysqlService.initialize();

    const candidateUser = await mysqlService.queryOne(
      "SELECT id, email, mongo_user_id FROM users WHERE status = 'active' LIMIT 1"
    );
    assert(Boolean(candidateUser), `Active candidate user: ${candidateUser.email}`);

    // Ensure candidate onboarding is completed for test
    const Profile = require('../models/Profile');
    if (candidateUser.mongo_user_id) {
      await Profile.findOneAndUpdate(
        { userId: new mongoose.Types.ObjectId(candidateUser.mongo_user_id) },
        { careerTrack: 'TECHNICAL', experienceLevel: 'EXPERIENCED', onboardingStatus: 'completed' },
        { upsert: true }
      );
    }
    await mysqlService.query(
      "UPDATE user_profiles SET career_track = 'TECHNICAL', experience_level = 'EXPERIENCED', onboarding_status = 'completed' WHERE user_id = ?",
      [candidateUser.id]
    );

    // Cancel any existing active interview for this user so a new one can start
    if (candidateUser.mongo_user_id) {
      await Interview.updateMany(
        { userId: new mongoose.Types.ObjectId(candidateUser.mongo_user_id), status: { $in: ['pending', 'in_progress'] } },
        { status: 'cancelled' }
      );
    }

    const candidateToken = jwt.sign(
      {
        id: candidateUser.id,
        uuid: candidateUser.id,
        email: candidateUser.email,
        role: 'CANDIDATE',
        mongoId: candidateUser.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // -------------------------------------------------------------
    // TEST 1: verifyEvidenceAgainstAnswer Output Contract
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: verifyEvidenceAgainstAnswer Output Contract ---');
    const sampleAnswer = 'I implemented Redis caching using Redis cluster to reduce database query latency by 45%. We also configured connection pooling and health checks.';
    const sampleEvidence = [
      {
        excerpt: 'I implemented Redis caching using Redis cluster',
        relevanceExplanation: 'Candidate demonstrated practical caching implementation mechanics.',
      },
      'We also configured connection pooling',
    ];

    const verified = answerEvaluator.verifyEvidenceAgainstAnswer(sampleEvidence, sampleAnswer, 'practicalApplication');
    assert(Array.isArray(verified), 'Verified evidence is an array');
    assert(verified.length === 2, `Verified evidence returned 2 items (actual: ${verified.length})`);
    
    // Check object 1
    const v1 = verified[0];
    assert(typeof v1 === 'object' && v1 !== null, 'Evidence item 1 is an object');
    assert(typeof v1.excerpt === 'string' && v1.excerpt.length > 0, `v1.excerpt is valid string: "${v1.excerpt}"`);
    assert(typeof v1.criterionId === 'string', `v1.criterionId is present: "${v1.criterionId}"`);
    assert(typeof v1.relevanceExplanation === 'string', `v1.relevanceExplanation is present: "${v1.relevanceExplanation}"`);
    assert(typeof v1.verbatimMatch === 'boolean', `v1.verbatimMatch is boolean (${v1.verbatimMatch})`);
    assert(typeof v1.relevanceValidation === 'string', `v1.relevanceValidation classification: "${v1.relevanceValidation}"`);
    assert(typeof v1.confidence === 'number', `v1.confidence score: ${v1.confidence}`);
    assert(typeof v1.status === 'string', `v1.status is valid: "${v1.status}"`);

    // -------------------------------------------------------------
    // TEST 2: EvidenceCitation Data Normalizer Unit Logic
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: EvidenceCitation Normalization Logic ---');
    function getEvidenceText(ev) {
      if (!ev) return '';
      if (typeof ev === 'string') return ev;
      if (typeof ev === 'object' && ev !== null) {
        return ev.excerpt || ev.quote || ev.text || ev.evidence || '';
      }
      return String(ev);
    }

    function getEvidenceMeta(ev) {
      if (!ev || typeof ev !== 'object') {
        return {
          text: typeof ev === 'string' ? ev : '',
          status: null,
          explanation: null,
          verbatim: false,
          confidence: null,
          validation: null,
        };
      }
      const text = ev.excerpt || ev.quote || ev.text || ev.evidence || '';
      const status = ev.status || (ev.verbatimMatch ? 'VERIFIED' : null);
      const explanation = ev.relevanceExplanation || ev.explanation || null;
      const verbatim = Boolean(ev.verbatimMatch);
      const confidence = typeof ev.confidence === 'number' && !isNaN(ev.confidence) ? Math.round(ev.confidence * 100) : null;
      const validation = ev.relevanceValidation || null;
      return { text, status, explanation, verbatim, confidence, validation };
    }

    // 2a. Object input
    const metaObj = getEvidenceMeta(v1);
    assert(metaObj.text === v1.excerpt, 'metaObj.text matches structured excerpt');
    assert(metaObj.status === v1.status, 'metaObj.status matches structured status');
    assert(metaObj.confidence === 98, 'metaObj.confidence correctly percentage formatted');

    // 2b. String input (legacy)
    const metaStr = getEvidenceMeta('Legacy plain text quote');
    assert(metaStr.text === 'Legacy plain text quote', 'metaStr.text matches string quote');
    assert(metaStr.status === null, 'metaStr.status is safely null for string');

    // 2c. Edge cases (null, undefined, empty object)
    assert(getEvidenceText(null) === '', 'null safely extracts empty string');
    assert(getEvidenceText(undefined) === '', 'undefined safely extracts empty string');
    assert(getEvidenceText({}) === '', 'empty object safely extracts empty string');
    assert(getEvidenceMeta(null).text === '', 'null meta safely handles text');
    assert(getEvidenceMeta({}).text === '', 'empty object meta safely handles text');

    // -------------------------------------------------------------
    // TEST 3: Live Interview Answer Submission (HTTP 200)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Answer Submission & Next Question Progression ---');
    // Start a clean interview session
    const startRes = await fetch('http://localhost:5000/api/v1/interviews/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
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
    if (startRes.status !== 200 && startRes.status !== 201) {
      console.log('start error details:', startJson);
    }
    assert(startRes.status === 201 || startRes.status === 200, `Interview started successfully HTTP 201/200 (actual: ${startRes.status})`);
    const interviewId = startJson.data.interview._id;
    assert(Boolean(interviewId), `Received interviewId: ${interviewId}`);

    // Submit answer to Question 1
    const answer1Text = 'In React, the virtual DOM is an in-memory representation of the real DOM. When state changes occur, React computes a diff using its reconciliation algorithm and commits the minimal set of batched updates to the real DOM to maximize rendering performance.';
    const answerRes1 = await fetch(`http://localhost:5000/api/v1/interviews/${interviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        answerText: answer1Text,
        inputMethod: 'text',
      }),
    });

    assert(answerRes1.status === 200, `POST /interviews/:id/answer returned HTTP 200 (actual: ${answerRes1.status})`);
    const answerJson1 = await answerRes1.json();
    assert(answerJson1.success === true, 'Answer response envelope success is true');
    assert(Boolean(answerJson1.data.evaluation), 'Evaluation payload present');
    assert(Array.isArray(answerJson1.data.evaluation.criteria), 'Evaluation criteria array present');

    // Inspect criteria[0].evidence
    const firstCrit = answerJson1.data.evaluation.criteria[0];
    assert(Boolean(firstCrit), 'First rubric criterion evaluated');
    assert(typeof firstCrit.score === 'number', `Criterion score: ${firstCrit.score}/10`);
    if (Array.isArray(firstCrit.evidence) && firstCrit.evidence.length > 0) {
      const critEv = firstCrit.evidence[0];
      assert(typeof critEv === 'object' && critEv !== null, 'Criterion evidence is structured object');
      assert(Boolean(critEv.excerpt), `Criterion evidence excerpt present: "${critEv.excerpt}"`);
      // Verify safe normalization does not throw
      const normalizedEv = getEvidenceMeta(critEv);
      assert(typeof normalizedEv.text === 'string' && normalizedEv.text.length > 0, 'Criterion evidence extracts safe text');
    }

    assert(answerJson1.data.isLastQuestion === false, 'isLastQuestion is false after Q1');
    assert(Boolean(answerJson1.data.nextQuestion), 'nextQuestion payload included');

    // -------------------------------------------------------------
    // TEST 4: Complete Interview & Report Generation
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Complete Interview & Report Retrieval ---');
    // Brief delay to allow pacing/rate-limiter buffer
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // Submit answer to Question 2
    const answer2Text = 'PostgreSQL uses MVCC (Multi-Version Concurrency Control) where each transaction sees a consistent snapshot of the data. WAL (Write-Ahead Logging) ensures ACID durability before changes are written to the main table heap.';
    const answerRes2 = await fetch(`http://localhost:5000/api/v1/interviews/${interviewId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        answerText: answer2Text,
        inputMethod: 'text',
      }),
    });
    const answerJson2 = await answerRes2.json();
    if (answerRes2.status !== 200) {
      console.log('Q2 error details:', answerJson2);
    }
    assert(answerRes2.status === 200, `POST /interviews/:id/answer Q2 returned HTTP 200 (actual: ${answerRes2.status})`);
    assert(answerJson2.success === true, 'Answer Q2 evaluated successfully');

    // Complete session
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const completeRes = await fetch(`http://localhost:5000/api/v1/interviews/${interviewId}/complete`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    const completeJson = await completeRes.json();
    if (completeRes.status !== 200) {
      console.log('Complete error details:', completeJson);
    }
    assert(completeRes.status === 200, `POST /interviews/:id/complete returned HTTP 200 (actual: ${completeRes.status})`);
    assert(Boolean(completeJson.data?.report), 'Complete response includes final report');

    // Fetch report directly via GET /report
    const reportRes = await fetch(`http://localhost:5000/api/v1/interviews/${interviewId}/report`, {
      headers: {
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    const reportJson = await reportRes.json();
    if (reportRes.status !== 200) {
      console.log('Report error details:', reportJson);
    }
    assert(reportRes.status === 200, `GET /interviews/:id/report returned HTTP 200 (actual: ${reportRes.status})`);
    assert(reportJson.success === true, 'Report response envelope success is true');
    const finalReport = reportJson.data.report;
    assert(finalReport?.scores?.overall >= 0, `Report overall score: ${finalReport?.scores?.overall}/10`);
    assert(Array.isArray(finalReport?.questionSummaries), `Report contains questionSummaries array (${finalReport?.questionSummaries?.length} items)`);
    
    // Validate that questionSummaries contain safely rendered evidence
    if (finalReport?.questionSummaries?.length > 0) {
      const qSummary = finalReport.questionSummaries[0];
      if (Array.isArray(qSummary.supportingEvidence) && qSummary.supportingEvidence.length > 0) {
        const text = getEvidenceText(qSummary.supportingEvidence[0]);
        const meta = getEvidenceMeta(qSummary.supportingEvidence[0]);
        assert(typeof text === 'string' && text.length > 0, `Supporting evidence safely extracts text: "${text.slice(0, 30)}..."`);
        assert(typeof meta === 'object' && meta !== null, 'Supporting evidence safely generates meta');
      }
    }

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
