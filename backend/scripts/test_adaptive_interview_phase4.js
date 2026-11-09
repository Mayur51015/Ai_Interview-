/**
 * STAGE 4 — Automated Test Suite for Adaptive Interview & Follow-Up Question Engine
 *
 * Covers:
 * 1. Infinite loop guard (max follow-up depth = 1)
 * 2. Session follow-up quota enforcement (maxFollowUpsTotal)
 * 3. Total session question limit guard (max 15 questions)
 * 4. Empty/non-responsive answer guard (no follow-ups on empty answers)
 * 5. Adaptive strategy calibration: Deep Dive on high score (>= 8.0)
 * 6. Adaptive strategy calibration: Simplify Foundation on low score (< 4.0)
 * 7. Adaptive strategy calibration: Probe Missing on gaps (4.0 - 7.5)
 * 8. Adaptive strategy calibration: Clarify Ambiguity on brief answers (< 15 words)
 * 9. Live Gemini follow-up question generation & canonical schema validation
 * 10. Non-repetition enforcement against previously asked questions
 * 11. Graceful degradation on provider failure (no lost answers or HTTP 500s)
 * 12. End-to-end question queue splicing and sequential re-indexing
 * 13. Follow-up response persistence with parent relationship
 * 14. Follow-up answer submission with depth-1 termination
 * 15. Session completion and report generation with adaptive metadata
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const env = require('../config/env');
const adaptiveEngine = require('../src/ai/adaptiveEngine');
const interviewService = require('../services/interview.service');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const User = require('../models/User');
const geminiClient = require('../src/ai/geminiClient');
const { DIFFICULTY_LEVELS } = require('../utils/constants');

const results = [];

function assert(condition, testNum, description) {
  if (condition) {
    results.push({ test: testNum, description, status: 'PASS' });
    console.log(`[PASS] Test ${testNum}: ${description}`);
  } else {
    results.push({ test: testNum, description, status: 'FAIL' });
    console.error(`[FAIL] Test ${testNum}: ${description}`);
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('STAGE 4: ADAPTIVE INTERVIEW & FOLLOW-UP ENGINE AUDIT SUITE');
  console.log('================================================================\n');

  // -------------------------------------------------------------
  // Test 1: Infinite Loop Guard (Depth = 1)
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 1, questions: [{}, {}] };
    const mockFollowUpQuestion = { questionNumber: 2, isFollowUp: true, parentQuestionNumber: 1 };
    const mockEval = { score: 9.0, missingConcepts: [] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockFollowUpQuestion,
      evaluation: mockEval,
      candidateAnswer: 'Strong answer to a follow-up question.',
    });

    assert(
      check.shouldFollowUp === false && check.reason.includes('Maximum follow-up depth reached'),
      1,
      'Infinite loop guard verified: follow-up on top of an existing follow-up is strictly prohibited (max depth = 1)'
    );
  } catch (err) {
    assert(false, 1, `Infinite loop guard test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 2: Session Follow-up Quota Enforcement
  // -------------------------------------------------------------
  try {
    const mockInterview = {
      adaptiveMode: true,
      maxFollowUpsTotal: 2,
      followUpsGeneratedCount: 2, // Quota exhausted
      questions: [{}, {}, {}, {}],
    };
    const mockBaseQuestion = { questionNumber: 3, isFollowUp: false };
    const mockEval = { score: 9.0, missingConcepts: [] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockEval,
      candidateAnswer: 'Candidate gave another strong answer.',
    });

    assert(
      check.shouldFollowUp === false && check.reason.includes('Session follow-up quota reached'),
      2,
      'Session follow-up quota enforced: generation prevented once maxFollowUpsTotal (2/2) is reached'
    );
  } catch (err) {
    assert(false, 2, `Session quota test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 3: Total Session Question Limit Guard
  // -------------------------------------------------------------
  try {
    const mockInterview = {
      adaptiveMode: true,
      maxFollowUpsTotal: 5,
      followUpsGeneratedCount: 1,
      questions: new Array(15).fill({}), // Cap at 15
    };
    const mockBaseQuestion = { questionNumber: 15, isFollowUp: false };
    const mockEval = { score: 8.5, missingConcepts: [] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockEval,
      candidateAnswer: 'Good response.',
    });

    assert(
      check.shouldFollowUp === false && check.reason.includes('Total question limit reached'),
      3,
      'Session question limit guard enforced: generation blocked when session reaches 15 questions'
    );
  } catch (err) {
    assert(false, 3, `Question limit guard test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 4: Empty / Non-Responsive Answer Guard
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 0, questions: [{}, {}] };
    const mockBaseQuestion = { questionNumber: 1, isFollowUp: false };
    const mockEmptyEval = { score: 0.0, missingConcepts: ['all'] };

    const checkEmpty = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockEmptyEval,
      candidateAnswer: '   ',
    });

    const checkIdk = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockEmptyEval,
      candidateAnswer: 'idk',
    });

    assert(
      checkEmpty.shouldFollowUp === false && checkIdk.shouldFollowUp === false,
      4,
      'Empty and trivial non-answers safely bypass follow-up generation to avoid frustrating the candidate'
    );
  } catch (err) {
    assert(false, 4, `Empty answer guard test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 5: Adaptive Strategy — Deep Dive on High Score (>= 8.0)
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 0, questions: [{}] };
    const mockBaseQuestion = { questionNumber: 1, isFollowUp: false, difficulty: 'beginner' };
    const mockHighEval = { score: 8.8, missingConcepts: [], correctConcepts: ['event loop', 'microtasks'] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockHighEval,
      candidateAnswer: 'Extensive detailed explanation of event loop phases and libuv integration.',
    });

    assert(
      check.shouldFollowUp === true &&
      check.strategy === 'deep_dive' &&
      check.targetDifficulty === DIFFICULTY_LEVELS.INTERMEDIATE,
      5,
      'High score (8.8/10) calibrated to "deep_dive" strategy and difficulty stepped up from beginner to intermediate'
    );
  } catch (err) {
    assert(false, 5, `Deep dive strategy test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 6: Adaptive Strategy — Simplify Foundation on Low Score (< 4.0)
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 0, questions: [{}] };
    const mockBaseQuestion = { questionNumber: 1, isFollowUp: false, difficulty: 'advanced' };
    const mockLowEval = { score: 2.5, missingConcepts: ['memory models', 'atomics'] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockLowEval,
      candidateAnswer: 'I think memory models just refer to computer RAM storage.',
    });

    assert(
      check.shouldFollowUp === true &&
      check.strategy === 'simplify_foundation' &&
      check.targetDifficulty === DIFFICULTY_LEVELS.INTERMEDIATE,
      6,
      'Low score (2.5/10) calibrated to "simplify_foundation" strategy and difficulty stepped down from advanced to intermediate'
    );
  } catch (err) {
    assert(false, 6, `Simplify foundation strategy test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 7: Adaptive Strategy — Probe Missing Concepts (4.0 - 7.5)
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 0, questions: [{}] };
    const mockBaseQuestion = { questionNumber: 1, isFollowUp: false, difficulty: 'intermediate' };
    const mockMissingEval = { score: 6.0, missingConcepts: ['libuv', 'process.nextTick priority'] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockMissingEval,
      candidateAnswer: 'Node.js has an event loop with timers and callbacks.',
    });

    assert(
      check.shouldFollowUp === true &&
      check.strategy === 'probe_missing' &&
      check.reason.includes('libuv') &&
      check.targetDifficulty === 'intermediate',
      7,
      'Partial score (6.0/10) calibrated to "probe_missing" strategy targeting missing concepts at same difficulty'
    );
  } catch (err) {
    assert(false, 7, `Probe missing strategy test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 8: Adaptive Strategy — Clarify Ambiguity on Brief Answers
  // -------------------------------------------------------------
  try {
    const mockInterview = { adaptiveMode: true, maxFollowUpsTotal: 3, followUpsGeneratedCount: 0, questions: [{}] };
    const mockBaseQuestion = { questionNumber: 1, isFollowUp: false, difficulty: 'intermediate' };
    const mockBriefEval = { score: 5.0, missingConcepts: [] };

    const check = adaptiveEngine.shouldGenerateFollowUp({
      interview: mockInterview,
      currentQuestion: mockBaseQuestion,
      evaluation: mockBriefEval,
      candidateAnswer: 'Promises are for handling async in JavaScript.', // 7 words
    });

    assert(
      check.shouldFollowUp === true && check.strategy === 'clarify_ambiguity',
      8,
      'Brief answer (< 15 words) calibrated to "clarify_ambiguity" strategy to request concrete details'
    );
  } catch (err) {
    assert(false, 8, `Clarify ambiguity strategy test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 9: Live Gemini Follow-Up Generation & Canonical Schema
  // -------------------------------------------------------------
  let generatedFollowUp = null;
  try {
    const mockInterviewContext = {
      category: 'Node.js',
      role: 'Backend Engineer',
      difficulty: 'intermediate',
      questions: [
        { questionText: 'Explain the Node.js event loop and its phases.' },
      ],
    };

    generatedFollowUp = await adaptiveEngine.generateFollowUpQuestion({
      interview: mockInterviewContext,
      currentQuestion: {
        questionNumber: 1,
        questionText: 'Explain the Node.js event loop and its phases.',
        difficulty: 'intermediate',
        _id: new mongoose.Types.ObjectId(),
      },
      candidateAnswer: 'The event loop has timers, I/O callbacks, poll, and check phases for asynchronous code.',
      evaluation: {
        score: 6.5,
        missingConcepts: ['microtasks', 'process.nextTick vs setImmediate'],
      },
      strategy: 'probe_missing',
      targetDifficulty: 'intermediate',
      reason: 'Probing microtasks and process.nextTick vs setImmediate.',
    });

    assert(
      generatedFollowUp &&
      typeof generatedFollowUp.questionText === 'string' &&
      generatedFollowUp.questionText.length > 15 &&
      Array.isArray(generatedFollowUp.expectedTopics) &&
      generatedFollowUp.expectedTopics.length > 0 &&
      generatedFollowUp.isFollowUp === true &&
      generatedFollowUp.parentQuestionNumber === 1 &&
      generatedFollowUp.followUpType === 'probe_missing',
      9,
      `Live Gemini follow-up generated successfully: "${generatedFollowUp.questionText.slice(0, 75)}..." conforming to canonical schema`
    );
  } catch (err) {
    assert(false, 9, `Live follow-up generation failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 10: Non-Repetition Guard Against Prior Session Questions
  // -------------------------------------------------------------
  try {
    const baseQuestion = 'Explain the Node.js event loop and its phases.';
    assert(
      generatedFollowUp &&
      generatedFollowUp.questionText.trim().toLowerCase() !== baseQuestion.trim().toLowerCase(),
      10,
      'Non-repetition guard verified: Generated follow-up did not duplicate the base question'
    );
  } catch (err) {
    assert(false, 10, `Non-repetition test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 11: Provider Failure Graceful Degradation (Fallback Safety)
  // -------------------------------------------------------------
  try {
    const originalGenerateJson = geminiClient.generateJson;
    geminiClient.generateJson = async () => {
      throw new Error('Simulated Gemini 503 Provider Outage / Network Failure');
    };

    let fallbackResult = null;
    try {
      fallbackResult = await adaptiveEngine.generateFollowUpQuestion({
        interview: { category: 'Node.js', role: 'Backend Engineer', questions: [] },
        currentQuestion: { questionNumber: 1, questionText: 'Base question', _id: new mongoose.Types.ObjectId() },
        candidateAnswer: 'some answer',
        evaluation: { score: 5.0 },
      });
    } finally {
      geminiClient.generateJson = originalGenerateJson;
    }

    assert(
      fallbackResult === null,
      11,
      'Graceful degradation verified: Provider error caught internally, returned null safely without throwing'
    );
  } catch (err) {
    assert(false, 11, `Provider failure test threw unhandled exception: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Test 12: End-to-End Dynamic Splicing & Sequential Re-Indexing in MongoDB
  // -------------------------------------------------------------
  let testUser = null;
  let testInterview = null;
  try {
    const mongoUri = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
    await mongoose.connect(mongoUri);

    testUser = await User.findOne({ email: 'stage4_adaptive_test@mavi.internal' });
    if (!testUser) {
      testUser = await User.create({
        name: 'Stage 4 Adaptive Candidate',
        email: 'stage4_adaptive_test@mavi.internal',
        role: 'user',
        isVerified: true,
        authProvider: 'local',
        passwordHash: 'dummyhashforstage4testing',
      });
    }

    // Clean any prior sessions
    await Interview.deleteMany({ userId: testUser._id });
    await Response.deleteMany({ userId: testUser._id });
    await Report.deleteMany({ userId: testUser._id });

    // Start a 2-question interview session
    const session = await interviewService.startInterview(testUser._id, {
      category: 'JavaScript',
      role: 'Full Stack Engineer',
      difficulty: 'beginner',
      totalQuestions: 2,
    });
    testInterview = session.interview;

    // Fetch the stored questions from MongoDB to construct a high-scoring answer
    let interviewDoc = await Interview.findById(testInterview._id);
    const q1 = interviewDoc.questions[0];
    const q1Topics = (q1.expectedTopics && q1.expectedTopics.length > 0)
      ? q1.expectedTopics.join(', ')
      : 'underlying mechanics, syntax, and execution flow';
    const q1Answer = q1.idealAnswer
      ? `${q1.idealAnswer}. In modern web application architecture, mastering ${q1Topics} ensures optimal performance, deterministic state management, and memory safety.`
      : `In JavaScript, regarding ${q1.questionText}, the primary mechanisms involve ${q1Topics}. Proper implementation adheres strictly to ES6+ standards and avoids race conditions.`;

    const submitResult1 = await interviewService.submitAnswer(testUser._id, testInterview._id, {
      answerText: q1Answer,
      inputMethod: 'text',
    });

    // Fetch the updated Interview document directly from MongoDB
    interviewDoc = await Interview.findById(testInterview._id);

    const splicedFollowUp = interviewDoc.questions[1];
    const totalCountIncremented = interviewDoc.totalQuestions === 3;
    const questionsAreSequential = interviewDoc.questions.every((q, idx) => q.questionNumber === idx + 1);
    const nextQIsFollowUp = submitResult1.nextQuestion && submitResult1.nextQuestion.isFollowUp === true;

    assert(
      splicedFollowUp &&
      splicedFollowUp.isFollowUp === true &&
      splicedFollowUp.parentQuestionNumber === 1 &&
      totalCountIncremented &&
      questionsAreSequential &&
      nextQIsFollowUp,
      12,
      `End-to-end adaptive splicing verified: Follow-up inserted at Q2, total questions incremented (2 -> 3), all questions sequentially re-indexed (1, 2, 3)`
    );

    // -----------------------------------------------------------
    // Test 13: Follow-Up Response Persistence with Parent Metadata
    // -----------------------------------------------------------
    const responseQ1 = await Response.findOne({ interviewId: testInterview._id, questionNumber: 1 });
    assert(
      responseQ1 &&
      responseQ1.questionNumber === 1 &&
      responseQ1.isFollowUp === false &&
      responseQ1.parentQuestionNumber === null,
      13,
      'Base response persisted with isFollowUp: false and parentQuestionNumber: null'
    );

    // -----------------------------------------------------------
    // Test 14: Answering Follow-Up Question with Depth-1 Termination
    // -----------------------------------------------------------
    // Submit answer to the newly generated follow-up question (Q2)
    const q2 = interviewDoc.questions[1];
    const q2Topics = (q2.expectedTopics && q2.expectedTopics.length > 0)
      ? q2.expectedTopics.join(', ')
      : 'advanced architecture and runtime lifecycle';
    const q2Answer = q2.idealAnswer
      ? `${q2.idealAnswer}. In addition, accounting for ${q2Topics} provides robust error handling and maintainable module boundaries.`
      : `Addressing ${q2.questionText}, the core technical factors include ${q2Topics} and proper resource cleanup.`;

    const submitResult2 = await interviewService.submitAnswer(testUser._id, testInterview._id, {
      answerText: q2Answer,
      inputMethod: 'text',
    });

    const responseQ2 = await Response.findOne({ interviewId: testInterview._id, questionNumber: 2 });
    const postFollowUpInterview = await Interview.findById(testInterview._id);

    // Question 2 was a follow-up, so answering it must NOT generate another follow-up
    const noSecondFollowUp = submitResult2.isFollowUpGenerated === false;
    const totalQuestionsUnchanged = postFollowUpInterview.totalQuestions === 3;

    assert(
      responseQ2 &&
      responseQ2.isFollowUp === true &&
      responseQ2.parentQuestionNumber === 1 &&
      noSecondFollowUp &&
      totalQuestionsUnchanged,
      14,
      'Follow-up answer persisted with isFollowUp: true; depth-1 termination verified (no recursive second-level follow-up created)'
    );

    // -----------------------------------------------------------
    // Test 15: Session Completion and Report Aggregation with Adaptive Metadata
    // -----------------------------------------------------------
    // Submit answer to final pre-planned question (Q3)
    const q3 = postFollowUpInterview.questions[2];
    const q3Topics = (q3.expectedTopics && q3.expectedTopics.length > 0)
      ? q3.expectedTopics.join(', ')
      : 'standard engineering patterns';
    const q3Answer = q3.idealAnswer
      ? `${q3.idealAnswer}. Understanding ${q3Topics} is critical for scalable engineering.`
      : `Concerning ${q3.questionText}, the system leverages ${q3Topics} for reliability.`;

    await interviewService.submitAnswer(testUser._id, testInterview._id, {
      answerText: q3Answer,
      inputMethod: 'text',
    });

    const report = await interviewService.completeInterview(testUser._id, testInterview._id);

    assert(
      report &&
      report.interviewId.toString() === testInterview._id.toString() &&
      report.questionSummaries.length === 3 &&
      report.questionSummaries.some((qs) => qs.questionNumber === 2 && qs.isFollowUp === true),
      15,
      'Session completed successfully: Report aggregated all 3 responses including the dynamically spliced follow-up with isFollowUp: true'
    );
  } catch (err) {
    assert(false, 12, `End-to-end adaptive interview test failed: ${err.message}`);
  } finally {
    if (testUser) {
      console.log('\nCleaning up Phase 4 test artifacts from MongoDB...');
      await Interview.deleteMany({ userId: testUser._id });
      await Response.deleteMany({ userId: testUser._id });
      await Report.deleteMany({ userId: testUser._id });
      await User.deleteMany({ _id: testUser._id });
      console.log('Phase 4 test artifacts cleanly removed.');
    }
    await mongoose.disconnect();
  }

  // Print Summary
  console.log('\n================================================================');
  console.log('PHASE 4 AUDIT EXECUTION SUMMARY');
  console.log('================================================================');
  const passCount = results.filter((r) => r.status === 'PASS').length;
  const failCount = results.filter((r) => r.status === 'FAIL').length;
  console.log(`TOTAL TESTS EXECUTED : ${results.length}`);
  console.log(`PASSED               : ${passCount}`);
  console.log(`FAILED               : ${failCount}`);
  console.log('================================================================\n');

  process.exit(failCount === 0 ? 0 : 1);
}

runTestSuite().catch((err) => {
  console.error('Fatal error during Phase 4 test suite execution:', err);
  process.exit(1);
});
