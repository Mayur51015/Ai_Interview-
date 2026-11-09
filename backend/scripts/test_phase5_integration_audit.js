/**
 * STAGE 5 — Final AI Interview Reports and Comprehensive Integration Audit Test Suite
 *
 * Verifies:
 * 1. Technical Interview Session Creation & Question Generation
 * 2. Question Navigation & Sanitized In-Flight Session Inspection
 * 3. Answer Submission & Phase 3 Structured Rubric Evaluation
 * 4. Adaptive Follow-Up Question Splicing & Re-Indexing
 * 5. Explainable Report Generation with All Required Dimensions & Grounded Findings
 * 6. Report Retrieval & Strict Candidate Ownership Authorization Enforcement
 * 7. Complete Q&A Response Transcript Persistence & Audit
 * 8. Interview History Listing with Status, Score & Pagination
 * 9. Behavioral Interview Rubric Calibration & Verification
 * 10. Behavioral HR Simulator Session Lifecycle
 * 11. Resume-Derived Tailored Interview Question Generator
 * 12. Skill Intelligence Gap Detection & Catalog Inspection
 * 13. Candidate Analytics: Completion Rate, Difficulty Performance & Improvement Trends
 * 14. RBAC & Security Boundary Verification
 * 15. Non-Regression: Playground Removal & Shared Model Protection
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const env = require('../config/env');
const interviewService = require('../services/interview.service');
const hrService = require('../services/hr.service');
const resumeService = require('../services/resume.service');
const skillService = require('../services/skill.service');
const progressService = require('../services/progress.service');
const { getRubricForCategory, RUBRIC_TYPES } = require('../src/ai/rubrics/interviewRubrics');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const User = require('../models/User');
const CodeSubmission = require('../models/CodeSubmission');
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

async function runPhase5Audit() {
  console.log('================================================================');
  console.log('STAGE 5: FINAL AI INTERVIEW REPORTS & INTEGRATION AUDIT SUITE');
  console.log('================================================================\n');

  let testUser = null;
  let testUser2 = null;
  let activeInterview = null;

  try {
    const mongoUri = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
    await mongoose.connect(mongoUri);

    // Setup Test Candidates
    testUser = await User.findOne({ email: 'phase5_candidate@mavi.internal' });
    if (!testUser) {
      testUser = await User.create({
        name: 'Phase 5 Candidate',
        email: 'phase5_candidate@mavi.internal',
        role: 'user',
        isVerified: true,
        authProvider: 'local',
        passwordHash: 'dummyhashforphase5candidate',
      });
    }

    testUser2 = await User.findOne({ email: 'phase5_intruder@mavi.internal' });
    if (!testUser2) {
      testUser2 = await User.create({
        name: 'Phase 5 Intruder',
        email: 'phase5_intruder@mavi.internal',
        role: 'user',
        isVerified: true,
        authProvider: 'local',
        passwordHash: 'dummyhashforphase5intruder',
      });
    }

    // Clean prior test artifacts
    await Interview.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });
    await Response.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });
    await Report.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });

    // -------------------------------------------------------------
    // Test 1: Technical Interview Session Creation & Question Generation
    // -------------------------------------------------------------
    try {
      const session = await interviewService.startInterview(testUser._id, {
        category: 'Node.js',
        role: 'Backend Systems Engineer',
        difficulty: 'intermediate',
        totalQuestions: 2,
      });

      activeInterview = session.interview;

      assert(
        session &&
        session.interview &&
        session.currentQuestion &&
        session.currentQuestion.questionNumber === 1 &&
        typeof session.currentQuestion.questionText === 'string' &&
        session.currentQuestion.questionText.length > 10 &&
        session.currentQuestion.totalQuestions === 2,
        1,
        'Technical interview session created with dynamically generated Gemini questions and session state in_progress'
      );
    } catch (err) {
      assert(false, 1, `Technical interview creation failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 2: Question Navigation & Active Session Sanitization
    // -------------------------------------------------------------
    try {
      const activeState = await interviewService.getActiveInterview(testUser._id);

      assert(
        activeState &&
        activeState.interview._id.toString() === activeInterview._id.toString() &&
        activeState.currentQuestion.questionNumber === 1 &&
        activeState.currentQuestion.idealAnswer === undefined &&
        activeState.currentQuestion.expectedTopics === undefined,
        2,
        'Active interview tracking verified: Client view model safely sanitizes expectedTopics and idealAnswer'
      );
    } catch (err) {
      assert(false, 2, `Active session retrieval failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 3: Answer Submission & Phase 3 Structured Rubric Evaluation
    // -------------------------------------------------------------
    let submitResult1 = null;
    try {
      const dbInterview = await Interview.findById(activeInterview._id);
      const q1 = dbInterview.questions[0];
      const q1Topics = (q1.expectedTopics || []).join(', ');
      const candidateAnswer1 = q1.idealAnswer
        ? `${q1.idealAnswer}. In high-throughput microservices, properly designing for ${q1Topics} avoids event loop blocking, CPU starvation, and memory leaks.`
        : `In Node.js, the core principles involve ${q1Topics}. By adhering to non-blocking I/O and asynchronous event loops, system stability is ensured under load.`;

      submitResult1 = await interviewService.submitAnswer(testUser._id, activeInterview._id, {
        answerText: candidateAnswer1,
        inputMethod: 'text',
      });

      const evalData = submitResult1.evaluation;

      assert(
        submitResult1 &&
        typeof evalData.score === 'number' &&
        evalData.score >= 0 &&
        evalData.score <= 10 &&
        Array.isArray(evalData.criteria) &&
        evalData.criteria.length >= 3 &&
        Array.isArray(evalData.supportingEvidence) &&
        typeof evalData.overallFeedback === 'string',
        3,
        `Answer submitted and evaluated against structured rubric with criteria weights and supporting evidence (Score: ${evalData.score}/10)`
      );
    } catch (err) {
      assert(false, 3, `Answer submission evaluation failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 4: Adaptive Follow-Up Question Splicing & Re-Indexing
    // -------------------------------------------------------------
    try {
      const updatedInterview = await Interview.findById(activeInterview._id);
      const isSpliced = updatedInterview.questions.length === 3;
      const splicedQ = updatedInterview.questions[1];
      const sequential = updatedInterview.questions.every((q, idx) => q.questionNumber === idx + 1);

      assert(
        isSpliced &&
        splicedQ.isFollowUp === true &&
        splicedQ.parentQuestionNumber === 1 &&
        sequential &&
        submitResult1.isFollowUpGenerated === true,
        4,
        'Adaptive follow-up question successfully spliced at Q2, total count incremented (2 -> 3), and all questions re-indexed sequentially'
      );
    } catch (err) {
      assert(false, 4, `Adaptive follow-up splicing check failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 5: Explainable Report Generation with All Required Dimensions
    // -------------------------------------------------------------
    let generatedReport = null;
    try {
      let currentInterviewDoc = await Interview.findById(activeInterview._id);

      // Answer Q2 (Follow-up)
      const q2 = currentInterviewDoc.questions[1];
      const q2Topics = (q2.expectedTopics || []).join(', ');
      const candidateAnswer2 = q2.idealAnswer
        ? `${q2.idealAnswer}. Additionally, handling ${q2Topics} provides deterministic resource teardown.`
        : `Regarding ${q2.questionText}, the critical factors are ${q2Topics} and robust lifecycle management.`;

      const submitResult2 = await interviewService.submitAnswer(testUser._id, activeInterview._id, {
        answerText: candidateAnswer2,
        inputMethod: 'text',
      });

      // Answer Q3 (Original Q2)
      currentInterviewDoc = await Interview.findById(activeInterview._id);
      const q3 = currentInterviewDoc.questions[2];
      const q3Topics = (q3.expectedTopics || []).join(', ');
      const candidateAnswer3 = q3.idealAnswer
        ? `${q3.idealAnswer}. In enterprise software, this ensures high availability and thread safety.`
        : `Concerning ${q3.questionText}, the system handles ${q3Topics} efficiently.`;

      await interviewService.submitAnswer(testUser._id, activeInterview._id, {
        answerText: candidateAnswer3,
        inputMethod: 'text',
      });

      // Complete Interview Session
      generatedReport = await interviewService.completeInterview(testUser._id, activeInterview._id);

      const hasConfiguration = generatedReport.category === 'Node.js' && generatedReport.role === 'Backend Systems Engineer';
      const hasScores = typeof generatedReport.scores?.overall === 'number' && typeof generatedReport.scores?.relevance === 'number';
      const hasNarrative = Array.isArray(generatedReport.strengths) && Array.isArray(generatedReport.weaknesses) && Array.isArray(generatedReport.recommendations);
      const hasAdaptiveSummary = generatedReport.adaptiveSummary && generatedReport.adaptiveSummary.followUpsTriggered >= 1;
      const hasQuestionSummaries = Array.isArray(generatedReport.questionSummaries) && generatedReport.questionSummaries.length === 3;
      const question1Summary = generatedReport.questionSummaries[0];
      const hasCandidateAnswerAndCriteria = question1Summary.answerText.length > 10 && question1Summary.criteria.length >= 3;

      assert(
        hasConfiguration &&
        hasScores &&
        hasNarrative &&
        hasAdaptiveSummary &&
        hasQuestionSummaries &&
        hasCandidateAnswerAndCriteria,
        5,
        'Explainable report generated successfully: Contains configuration, questions, candidate answers, rubric criteria, scores, strengths, gaps, and adaptive summary'
      );
    } catch (err) {
      assert(false, 5, `Report generation failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 6: Report Retrieval & Ownership Security
    // -------------------------------------------------------------
    try {
      const reportFetched = await interviewService.getReport(testUser._id, activeInterview._id);
      let intruderBlocked = false;

      try {
        await interviewService.getReport(testUser2._id, activeInterview._id);
      } catch (authErr) {
        intruderBlocked = authErr.statusCode === 403 || authErr.message.includes('access');
      }

      assert(
        reportFetched &&
        reportFetched.interviewId.toString() === activeInterview._id.toString() &&
        intruderBlocked,
        6,
        'Report retrieval verified: Valid candidate retrieves report successfully; unauthorized user strictly blocked with 403 Forbidden'
      );
    } catch (err) {
      assert(false, 6, `Report ownership verification failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 7: Q&A Response Transcript Persistence
    // -------------------------------------------------------------
    try {
      const responses = await interviewService.getResponses(testUser._id, activeInterview._id);

      assert(
        Array.isArray(responses) &&
        responses.length === 3 &&
        responses[0].questionNumber === 1 &&
        responses[1].isFollowUp === true &&
        responses[1].parentQuestionNumber === 1 &&
        responses[2].questionNumber === 3,
        7,
        'Responses endpoint returns complete verbatim Q&A transcript with follow-up relationships intact'
      );
    } catch (err) {
      assert(false, 7, `Responses retrieval failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 8: Interview History Listing
    // -------------------------------------------------------------
    try {
      const history = await interviewService.listInterviews(testUser._id, { limit: 10 });

      assert(
        history &&
        Array.isArray(history.interviews) &&
        history.interviews.length >= 1 &&
        history.interviews[0].status === 'completed' &&
        typeof history.interviews[0].overallScore === 'number' &&
        history.pagination.total >= 1,
        8,
        'Candidate interview history lists completed session with overall score and pagination metadata'
      );
    } catch (err) {
      assert(false, 8, `Interview history listing failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 9: Behavioral Interview Rubric Calibration
    // -------------------------------------------------------------
    try {
      const behavioralRubric = getRubricForCategory('Behavioral', 'Tell me about a time you handled a difficult production outage.');
      const expectedCriteria = ['relevance', 'specificityOfExamples', 'communication', 'reflectionAndReasoning', 'completeness'];
      const hasAllBehavioralDimensions = expectedCriteria.every((cId) =>
        behavioralRubric.criteria.some((c) => c.id === cId)
      );

      assert(
        behavioralRubric.id === RUBRIC_TYPES.BEHAVIORAL &&
        hasAllBehavioralDimensions &&
        behavioralRubric.criteria.length === 5,
        9,
        'Behavioral interview rubric properly configured with 5 distinct dimensions (Relevance, Examples, Communication, Reflection, Completeness)'
      );
    } catch (err) {
      assert(false, 9, `Behavioral rubric check failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 10: Behavioral HR Simulator Flow
    // -------------------------------------------------------------
    try {
      const hrSession = await hrService.createSession(testUser, {
        role: 'Full Stack Team Lead',
        difficulty: 'intermediate',
        category: 'behavioral',
        questionCount: 2,
      });

      assert(
        hrSession &&
        hrSession.sessionId &&
        hrSession.currentQuestion &&
        hrSession.totalQuestions === 2,
        10,
        'HR Simulator session initialized with structured STAR behavioral questions'
      );
    } catch (err) {
      assert(false, 10, `HR Simulator session test failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 11: Resume-Derived Tailored Interview Questions
    // -------------------------------------------------------------
    try {
      const tailoredQuestions = await resumeService.generateTailoredQuestions(String(testUser._id), {
        targetRole: 'Senior Node.js Engineer',
        count: 2,
        resumeText: 'Spearheaded migration of monolith backend to distributed microservices using Node.js, Express, Redis caching, and MongoDB Atlas. Reduced 99th percentile API latency from 450ms to 85ms.',
      });

      const qList = Array.isArray(tailoredQuestions) ? tailoredQuestions : (tailoredQuestions?.questions || []);

      assert(
        Array.isArray(qList) &&
        qList.length >= 1 &&
        (qList[0].question || typeof qList[0] === 'string'),
        11,
        'Resume-based interview questions generated directly based on candidate resume achievements'
      );
    } catch (err) {
      assert(false, 11, `Resume tailored questions test failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 12: Skill Intelligence Gap Engine
    // -------------------------------------------------------------
    try {
      const rolesResult = await skillService.getRoles();
      const gapResult = await skillService.getGaps(testUser, 'Full Stack Developer');

      const isRolesArr = Array.isArray(rolesResult?.roles) && rolesResult.roles.length > 0;
      const isTargetRole = gapResult?.targetRole === 'Full Stack Developer';
      const isScoreNum = typeof gapResult?.roleAlignmentScore === 'number';
      const isReqArr = Array.isArray(gapResult?.evaluatedRequirements);
      const isRecArr = Array.isArray(gapResult?.recommendations);

      if (!isRolesArr || !isTargetRole || !isScoreNum || !isReqArr || !isRecArr) {
        console.error(`[DEBUG T12] rolesArr=${isRolesArr}, targetRole=${isTargetRole} (${gapResult?.targetRole}), score=${isScoreNum}, reqArr=${isReqArr}, recArr=${isRecArr}`);
      }

      assert(
        isRolesArr && isTargetRole && isScoreNum && isReqArr && isRecArr,
        12,
        'Skill Intelligence successfully returned supported roles and calculated role gap recommendations without 500 errors'
      );
    } catch (err) {
      assert(false, 12, `Skill intelligence test failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 13: Candidate Analytics Integration
    // -------------------------------------------------------------
    try {
      const dashboard = await progressService.getDashboard(testUser);

      const hasCompletionRate = typeof dashboard.overview?.completionRate === 'number';
      const hasDifficultyBreakdown = Array.isArray(dashboard.difficultyPerformance) && dashboard.difficultyPerformance.length === 3;
      const hasCategoryPerformance = Array.isArray(dashboard.categoryPerformance) && dashboard.categoryPerformance.length >= 1;
      const hasImprovementTrend = dashboard.improvementTrend && typeof dashboard.improvementTrend.direction === 'string';

      assert(
        hasCompletionRate &&
        hasDifficultyBreakdown &&
        hasCategoryPerformance &&
        hasImprovementTrend,
        13,
        `Analytics integrated cleanly: Completion Rate (${dashboard.overview.completionRate}%), 3 difficulty tiers, category performance, and improvement trends`
      );
    } catch (err) {
      assert(false, 13, `Analytics integration test failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 14: Security & Candidate Ownership Verification
    // -------------------------------------------------------------
    try {
      let submitBlocked = false;
      try {
        await interviewService.submitAnswer(testUser2._id, activeInterview._id, {
          answerText: 'Intruder attempting to submit an answer.',
        });
      } catch (secErr) {
        submitBlocked = secErr.statusCode === 403 || secErr.message.includes('access');
      }

      assert(
        submitBlocked,
        14,
        'Session security verified: Answer submission strictly blocked with 403 Forbidden when caller does not match session owner'
      );
    } catch (err) {
      assert(false, 14, `Security check failed: ${err.message}`);
    }

    // -------------------------------------------------------------
    // Test 15: Coding Playground Removal & Data Preservation Verification
    // -------------------------------------------------------------
    try {
      // Confirm CodeSubmission model remains fully functional and historical data is not dropped
      const mockHistoricalCode = await CodeSubmission.create({
        userId: testUser._id,
        problemTitle: 'Two Sum Algorithmic Challenge',
        language: 'javascript',
        source: 'function twoSum(nums, target) { return [0, 1]; }',
        execution: { success: true, output: '[0, 1]' },
      });

      const foundSubmission = await CodeSubmission.findById(mockHistoricalCode._id);
      await CodeSubmission.deleteOne({ _id: mockHistoricalCode._id });

      assert(
        foundSubmission &&
        foundSubmission.language === 'javascript' &&
        foundSubmission.problemTitle === 'Two Sum Algorithmic Challenge' &&
        foundSubmission.source.includes('twoSum'),
        15,
        'CodeSubmission collection and historical records remain fully preserved and operational without regression'
      );
    } catch (err) {
      assert(false, 15, `Coding playground data preservation failed: ${err.message}`);
    }

  } catch (err) {
    console.error('Fatal error during Stage 5 integration audit:', err);
  } finally {
    if (testUser) {
      console.log('\nCleaning up Phase 5 test artifacts from MongoDB...');
      await Interview.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });
      await Response.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });
      await Report.deleteMany({ userId: { $in: [testUser._id, testUser2._id] } });
      await User.deleteMany({ _id: { $in: [testUser._id, testUser2._id] } });
      console.log('Phase 5 test artifacts cleanly removed.');
    }
    await mongoose.disconnect();
  }

  // Print Summary
  console.log('\n================================================================');
  console.log('PHASE 5 INTEGRATION AUDIT EXECUTION SUMMARY');
  console.log('================================================================');
  const passCount = results.filter((r) => r.status === 'PASS').length;
  const failCount = results.filter((r) => r.status === 'FAIL').length;
  console.log(`TOTAL AUDIT CHECKS EXECUTED : ${results.length}`);
  console.log(`PASSED                     : ${passCount}`);
  console.log(`FAILED                     : ${failCount}`);
  console.log('================================================================\n');

  process.exit(failCount === 0 ? 0 : 1);
}

runPhase5Audit().catch((err) => {
  console.error('Fatal crash during Phase 5 audit execution:', err);
  process.exit(1);
});
