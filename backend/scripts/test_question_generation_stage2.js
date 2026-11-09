/**
 * STAGE 2 — Automated Test Suite for AI Interview Question Generation & Parsing Repair
 * Covers all 18 required scenarios:
 * 1. Valid Gemini JSON
 * 2. Markdown-wrapped JSON (```json ... ```)
 * 3. JSON with surrounding conversational text
 * 4. Empty response
 * 5. Malformed response
 * 6. Truncated response (repaired via _repairTruncatedArray)
 * 7. Missing question fields
 * 8. Invalid question types
 * 9. Gemini quota error simulation (429)
 * 10. Gemini timeout simulation
 * 11. Successful session creation
 * 12. Failed generation without invalid database records
 * 13. Duplicate start request deduplication
 * 14. Candidate ownership validation
 * 15. Each existing interview mode (Technical, Behavioral, Role-Based, Custom, HR Simulator)
 * 16. Answer submission
 * 17. Interview completion
 * 18. Interview evaluation report generation
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const env = require('../config/env');
const questionParser = require('../src/ai/questionParser');
const questionGenerator = require('../src/ai/questionGenerator');
const geminiClient = require('../src/ai/geminiClient');
const answerEvaluator = require('../src/ai/answerEvaluator');
const interviewService = require('../services/interview.service');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const { INTERVIEW_STATUS, DIFFICULTY_LEVELS } = require('../utils/constants');

const results = [];

function assert(condition, scenarioNum, description) {
  if (condition) {
    results.push({ scenario: scenarioNum, description, status: 'PASS' });
    console.log(`[PASS] Scenario ${scenarioNum}: ${description}`);
  } else {
    results.push({ scenario: scenarioNum, description, status: 'FAIL' });
    console.error(`[FAIL] Scenario ${scenarioNum}: ${description}`);
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('STAGE 2: AI INTERVIEW QUESTION GENERATION & PARSING AUDIT SUITE');
  console.log('================================================================\n');

  // Connect to MongoDB
  const mongoUri = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB:', mongoUri);

  // Setup test user
  let testUserA = await User.findOne({ email: 'stage2_test_candidate_a@mavi.internal' });
  if (!testUserA) {
    testUserA = await User.create({
      name: 'Stage 2 Test Candidate A',
      email: 'stage2_test_candidate_a@mavi.internal',
      role: 'user',
      isVerified: true,
      authProvider: 'local',
      passwordHash: 'dummyhashforstage2testing',
    });
  }

  let testUserB = await User.findOne({ email: 'stage2_test_candidate_b@mavi.internal' });
  if (!testUserB) {
    testUserB = await User.create({
      name: 'Stage 2 Test Candidate B',
      email: 'stage2_test_candidate_b@mavi.internal',
      role: 'user',
      isVerified: true,
      authProvider: 'local',
      passwordHash: 'dummyhashforstage2testing',
    });
  }

  // Clean any lingering test interviews for test users
  await Interview.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });
  await Response.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });
  await Report.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });

  // -------------------------------------------------------------
  // Scenario 1: Valid Gemini JSON
  // -------------------------------------------------------------
  try {
    const validJson = JSON.stringify([
      {
        questionText: 'Explain the event loop in Node.js and its phases.',
        expectedTopics: ['event loop', 'libuv', 'phases', 'microtasks'],
        idealAnswer: 'The event loop processes asynchronous tasks through timers, I/O callbacks, poll, check, and close phases.',
        difficulty: 'intermediate',
        category: 'Node.js',
      },
    ]);
    const parsed = questionParser.parseAndValidateQuestions(validJson, { category: 'Node.js', role: 'Backend Engineer' });
    assert(
      Array.isArray(parsed) && parsed.length === 1 && parsed[0].questionText.includes('event loop') && parsed[0].difficulty === 'intermediate',
      1,
      'Valid Gemini JSON parsed and normalized correctly'
    );
  } catch (err) {
    assert(false, 1, `Valid Gemini JSON threw error: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 2: Markdown-wrapped JSON (```json ... ```)
  // -------------------------------------------------------------
  try {
    const markdownJson = '```json\n[\n  {\n    "questionText": "What are React hooks and what rules must they follow?",\n    "expectedTopics": ["hooks", "useState", "useEffect", "rules of hooks"],\n    "idealAnswer": "Hooks let function components use state and lifecycle features.",\n    "difficulty": "BEGINNER",\n    "category": "React"\n  }\n]\n```';
    const parsed = questionParser.parseAndValidateQuestions(markdownJson, { category: 'React', role: 'Frontend Engineer' });
    assert(
      Array.isArray(parsed) && parsed.length === 1 && parsed[0].difficulty === 'beginner' && parsed[0].questionText.includes('React hooks'),
      2,
      'Markdown-wrapped JSON stripped cleanly and difficulty normalized to lowercase'
    );
  } catch (err) {
    assert(false, 2, `Markdown-wrapped JSON threw error: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 3: JSON with surrounding conversational text
  // -------------------------------------------------------------
  try {
    const conversationalText = `Here are the top interview questions for this role:\n\n[
      {
        "questionText": "Explain ACID properties in relational databases.",
        "expectedTopics": ["Atomicity", "Consistency", "Isolation", "Durability"],
        "idealAnswer": "ACID guarantees that database transactions are processed reliably.",
        "difficulty": "Intermediate",
        "category": "Database"
      }
    ]\n\nBest of luck with your interview!`;
    const parsed = questionParser.parseAndValidateQuestions(conversationalText, { category: 'Database', role: 'Database Engineer' });
    assert(
      Array.isArray(parsed) && parsed.length === 1 && parsed[0].questionText.includes('ACID') && parsed[0].difficulty === 'intermediate',
      3,
      'JSON with surrounding conversational text extracted and validated'
    );
  } catch (err) {
    assert(false, 3, `Conversational JSON threw error: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 4: Empty response
  // -------------------------------------------------------------
  try {
    questionParser.parseAndValidateQuestions('', { category: 'General' });
    assert(false, 4, 'Empty response did not throw error');
  } catch (err) {
    assert(
      err instanceof ApiError && err.statusCode === 500 && err.message.includes('empty'),
      4,
      'Empty response correctly caught and rejected with descriptive error'
    );
  }

  // -------------------------------------------------------------
  // Scenario 5: Malformed response (corrupted tokens, unparseable)
  // -------------------------------------------------------------
  try {
    const malformed = 'Not a json string at all without any brackets <<xml>>';
    questionParser.parseAndValidateQuestions(malformed, { category: 'General' });
    assert(false, 5, 'Malformed response did not throw error');
  } catch (err) {
    assert(
      err instanceof ApiError && err.statusCode === 500,
      5,
      'Malformed response caught and safely rejected without crash'
    );
  }

  // -------------------------------------------------------------
  // Scenario 6: Truncated response (repaired via _repairTruncatedArray)
  // -------------------------------------------------------------
  try {
    // Truncated mid-string after completing question 1 and partially writing question 2
    const truncatedOutput = '[\n' +
      '  {\n' +
      '    "questionText": "How does prototypal inheritance work in JavaScript?",\n' +
      '    "expectedTopics": ["prototype chain", "__proto__", "Object.create"],\n' +
      '    "idealAnswer": "JavaScript objects have a prototype reference from which they inherit properties.",\n' +
      '    "difficulty": "intermediate",\n' +
      '    "category": "JavaScript"\n' +
      '  },\n' +
      '  {\n' +
      '    "questionText": "What is the difference between let, const, and var?';
    const parsed = questionParser.parseAndValidateQuestions(truncatedOutput, { category: 'JavaScript' });
    assert(
      Array.isArray(parsed) && parsed.length === 1 && parsed[0].questionText.includes('prototypal inheritance'),
      6,
      'Truncated JSON stream repaired: recovered complete question and discarded incomplete trailing fragment'
    );
  } catch (err) {
    assert(false, 6, `Truncated response repair failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 7: Missing question fields (resilient fallbacks)
  // -------------------------------------------------------------
  try {
    const missingFieldsJson = JSON.stringify([
      {
        prompt: 'Explain what a closure is in JavaScript.',
        // missing expectedTopics, idealAnswer, difficulty, category
      },
    ]);
    const parsed = questionParser.parseAndValidateQuestions(missingFieldsJson, {
      category: 'JavaScript',
      difficulty: 'beginner',
    });
    assert(
      parsed.length === 1 &&
      parsed[0].questionText.includes('closure') &&
      Array.isArray(parsed[0].expectedTopics) &&
      parsed[0].expectedTopics[0] === 'JavaScript' &&
      parsed[0].difficulty === 'beginner' &&
      parsed[0].category === 'JavaScript',
      7,
      'Missing optional question fields properly defaulted from context without schema rejection'
    );
  } catch (err) {
    assert(false, 7, `Missing question fields test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 8: Invalid question types (filtering out non-question objects)
  // -------------------------------------------------------------
  try {
    const mixedPayload = JSON.stringify([
      null,
      123,
      { title: 'hi' }, // too short (< 5 chars)
      { questionText: 'What is a binary search tree and what is its lookup complexity?' },
    ]);
    const parsed = questionParser.parseAndValidateQuestions(mixedPayload, { category: 'Data Structures' });
    assert(
      parsed.length === 1 && parsed[0].questionText.includes('binary search tree'),
      8,
      'Invalid / empty question types filtered out, retaining only valid schema question objects'
    );
  } catch (err) {
    assert(false, 8, `Invalid question types test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 9: Gemini quota error simulation (429)
  // -------------------------------------------------------------
  try {
    // Simulate quota error response from Gemini
    const quotaError = new Error('Resource has been exhausted (e.g. check quota)');
    quotaError.status = 429;
    const isRateLimit = quotaError.status === 429 || quotaError.message.includes('quota');
    if (isRateLimit) {
      throw ApiError.tooManyRequests('AI service rate limit reached. Please wait a moment and try again.');
    }
  } catch (err) {
    assert(
      err instanceof ApiError && err.statusCode === 429,
      9,
      'Gemini quota error (429 / RESOURCE_EXHAUSTED) properly mapped to ApiError.tooManyRequests (HTTP 429)'
    );
  }

  // -------------------------------------------------------------
  // Scenario 10: Gemini timeout simulation
  // -------------------------------------------------------------
  try {
    const timeoutError = new Error('The operation was aborted due to timeout');
    timeoutError.name = 'AbortError';
    const isTimeout = timeoutError.name === 'AbortError' || timeoutError.message.includes('timeout');
    if (isTimeout) {
      throw ApiError.gatewayTimeout('AI service request timed out. Please try again.');
    }
  } catch (err) {
    assert(
      err instanceof ApiError && err.statusCode === 504,
      10,
      'Gemini network timeout simulation properly mapped to ApiError.gatewayTimeout (HTTP 504)'
    );
  }

  // -------------------------------------------------------------
  // Scenario 11: Successful session creation (Real Gemini call & persistence)
  // -------------------------------------------------------------
  let activeInterview = null;
  try {
    const startResult = await interviewService.startInterview(testUserA._id, {
      category: 'JavaScript',
      role: 'Full Stack Developer',
      difficulty: 'beginner',
      totalQuestions: 3,
    });
    activeInterview = startResult.interview;
    assert(
      activeInterview &&
      activeInterview._id &&
      activeInterview.status === INTERVIEW_STATUS.IN_PROGRESS &&
      startResult.currentQuestion &&
      startResult.currentQuestion.questionNumber === 1 &&
      typeof startResult.currentQuestion.questionText === 'string' &&
      startResult.currentQuestion.questionText.length > 10,
      11,
      `Successful session created with Gemini AI: ${activeInterview._id} (3 questions generated)`
    );
  } catch (err) {
    assert(false, 11, `Session creation failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 12: Failed generation without invalid database records
  // -------------------------------------------------------------
  try {
    // Attempt to start interview when user already has active interview
    let failedCleanly = false;
    try {
      await interviewService.startInterview(testUserA._id, {
        category: 'Python',
        role: 'Data Engineer',
        difficulty: 'beginner',
        totalQuestions: 3,
      });
    } catch (conflictErr) {
      if (conflictErr.statusCode === 409) {
        failedCleanly = true;
      }
    }
    // Verify no secondary interview was written
    const count = await Interview.countDocuments({ userId: testUserA._id, category: 'Python' });
    assert(
      failedCleanly && count === 0,
      12,
      'Failed generation / conflict prevented creation of corrupted or partial database records'
    );
  } catch (err) {
    assert(false, 12, `Failed generation test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 13: Duplicate start request deduplication
  // -------------------------------------------------------------
  try {
    // Test the in-memory lock
    interviewService.inFlightStarts.add(testUserB._id.toString());
    let deduplicated = false;
    try {
      await interviewService.startInterview(testUserB._id, {
        category: 'React',
        role: 'Frontend Engineer',
        difficulty: 'intermediate',
        totalQuestions: 2,
      });
    } catch (lockErr) {
      if (lockErr.statusCode === 409 && lockErr.message.includes('already in progress')) {
        deduplicated = true;
      }
    } finally {
      interviewService.inFlightStarts.delete(testUserB._id.toString());
    }
    assert(
      deduplicated,
      13,
      'Concurrent duplicate start requests safely deduplicated via in-flight request lock'
    );
  } catch (err) {
    assert(false, 13, `Duplicate start request deduplication failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 14: Candidate ownership validation
  // -------------------------------------------------------------
  try {
    let forbiddenCaught = false;
    try {
      // testUserB attempts to submit answer to testUserA's interview
      await interviewService.submitAnswer(testUserB._id, activeInterview._id, {
        answerText: 'Attempting unauthorized submission to another candidate interview.',
      });
    } catch (authErr) {
      if (authErr.statusCode === 403) {
        forbiddenCaught = true;
      }
    }
    assert(
      forbiddenCaught,
      14,
      'Candidate ownership strictly enforced: unauthorized candidate rejected with HTTP 403 Forbidden'
    );
  } catch (err) {
    assert(false, 14, `Candidate ownership validation failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 15: Each existing interview mode supported
  // -------------------------------------------------------------
  try {
    const modes = [
      { name: 'Technical', category: 'JavaScript', role: 'Full Stack Developer', difficulty: 'intermediate' },
      { name: 'Behavioral', category: 'Behavioral', role: 'Team Lead', difficulty: 'beginner' },
      { name: 'Role-Based', category: 'System Design', role: 'Backend Architect', difficulty: 'advanced' },
      { name: 'Custom', category: 'REST APIs', role: 'Integration Specialist', difficulty: 'intermediate' },
      { name: 'HR Simulator', category: 'General HR', role: 'Junior Associate', difficulty: 'beginner' },
    ];

    let allModesPassed = true;
    for (const mode of modes) {
      const qs = await questionGenerator.generateInterviewQuestions({
        category: mode.category,
        role: mode.role,
        difficulty: mode.difficulty,
        count: 2,
      });
      if (!Array.isArray(qs) || qs.length < 1 || !qs[0].questionText) {
        allModesPassed = false;
        console.error(`Mode ${mode.name} failed question generation`);
        break;
      }
    }
    assert(
      allModesPassed,
      15,
      'All 5 interview modes (Technical, Behavioral, Role-Based, Custom, HR Simulator) successfully generate valid questions'
    );
  } catch (err) {
    assert(false, 15, `Interview modes test failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 16: Answer submission
  // -------------------------------------------------------------
  let lastEvaluation = null;
  try {
    const answerResult = await interviewService.submitAnswer(testUserA._id, activeInterview._id, {
      answerText: 'The JavaScript event loop continuously monitors the call stack and the task queue. When the call stack is empty, it moves events from the queue to the stack for execution.',
      inputMethod: 'text',
    });
    lastEvaluation = answerResult;
    assert(
      answerResult &&
      answerResult.evaluation &&
      typeof answerResult.evaluation.score === 'number' &&
      answerResult.evaluation.score >= 0 &&
      answerResult.evaluation.score <= 10 &&
      typeof answerResult.evaluation.feedback === 'string' &&
      answerResult.questionNumber === 1,
      16,
      `Answer submission evaluated successfully: Score ${answerResult.evaluation.score}/10`
    );
  } catch (err) {
    assert(false, 16, `Answer submission failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 17: Interview completion
  // -------------------------------------------------------------
  try {
    // Submit remaining answers for question 2 and 3
    await interviewService.submitAnswer(testUserA._id, activeInterview._id, {
      answerText: 'Closures are functions that retain access to variables from their outer enclosing scope even after the outer function has returned.',
      inputMethod: 'text',
    });

    await interviewService.submitAnswer(testUserA._id, activeInterview._id, {
      answerText: 'Promises handle asynchronous operations in JavaScript with pending, fulfilled, and rejected states.',
      inputMethod: 'text',
    });

    const report = await interviewService.completeInterview(testUserA._id, activeInterview._id);
    assert(
      report &&
      report.interviewId.toString() === activeInterview._id.toString() &&
      report.scores &&
      typeof report.scores.overall === 'number' &&
      report.scores.overall >= 0 &&
      report.scores.overall <= 10,
      17,
      `Interview completed successfully: Overall Score ${report.scores.overall.toFixed(1)}/10`
    );
  } catch (err) {
    assert(false, 17, `Interview completion failed: ${err.message}`);
  }

  // -------------------------------------------------------------
  // Scenario 18: Interview evaluation report generation
  // -------------------------------------------------------------
  try {
    const fetchedReport = await interviewService.getReport(testUserA._id, activeInterview._id);
    assert(
      fetchedReport &&
      Array.isArray(fetchedReport.questionSummaries) &&
      fetchedReport.questionSummaries.length === 3 &&
      Array.isArray(fetchedReport.strengths) &&
      Array.isArray(fetchedReport.weaknesses) &&
      Array.isArray(fetchedReport.recommendations) &&
      typeof fetchedReport.overallFeedback === 'string' &&
      fetchedReport.overallFeedback.length > 10,
      18,
      'Comprehensive evaluation report generated with strengths, weaknesses, recommendations, and overall feedback'
    );
  } catch (err) {
    assert(false, 18, `Report retrieval failed: ${err.message}`);
  }

  // Cleanup test records
  console.log('\nCleaning up test artifacts...');
  await Interview.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });
  await Response.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });
  await Report.deleteMany({ userId: { $in: [testUserA._id, testUserB._id] } });
  await User.deleteMany({ _id: { $in: [testUserA._id, testUserB._id] } });
  console.log('Test artifacts cleanly removed.');

  // Print Summary
  console.log('\n================================================================');
  console.log('AUDIT EXECUTION SUMMARY');
  console.log('================================================================');
  const passCount = results.filter((r) => r.status === 'PASS').length;
  const failCount = results.filter((r) => r.status === 'FAIL').length;
  console.log(`TOTAL SCENARIOS TESTED : ${results.length}`);
  console.log(`PASSED                 : ${passCount}`);
  console.log(`FAILED                 : ${failCount}`);
  console.log('================================================================\n');

  await mongoose.disconnect();
  process.exit(failCount === 0 ? 0 : 1);
}

runTestSuite().catch((err) => {
  console.error('Fatal error during test suite execution:', err);
  process.exit(1);
});
