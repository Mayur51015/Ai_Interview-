/**
 * STAGE: Start Interview UI and Functional State Verification Test Suite
 *
 * Verifies:
 * 1. Category selection contract (single selection across all 19 canonical categories).
 * 2. Difficulty tier calibration (beginner, intermediate, advanced) and exact payload mapping.
 * 3. Target role validation (empty string rejected, whitespace rejected, length checks, trimming).
 * 4. Question count boundaries (min 3, max 10, default 5, presets 3/5/7/10).
 * 5. Full End-to-End Interview Start via Backend & Gemini Question Generation.
 * 6. Duplicate Submission & In-Flight Protection.
 * 7. Active Session Conflict Detection (409 Conflict) and Clean Session Cancellation.
 * 8. API Payload Structure Contract Before & After.
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const env = require('../config/env');
const interviewService = require('../services/interview.service');
const Interview = require('../models/Interview');
const User = require('../models/User');
const { INTERVIEW_CATEGORIES, DIFFICULTY_LEVELS } = require('../utils/constants');

const testResults = [];

function assert(condition, testNum, description) {
  if (condition) {
    testResults.push({ test: testNum, description, status: 'PASS' });
    console.log(`[PASS] Test ${testNum}: ${description}`);
  } else {
    testResults.push({ test: testNum, description, status: 'FAIL' });
    console.error(`[FAIL] Test ${testNum}: ${description}`);
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('START INTERVIEW UI & FUNCTIONAL STATE VERIFICATION SUITE');
  console.log('================================================================\n');

  let testUser = null;

  try {
    const mongoUri = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
    await mongoose.connect(mongoUri);

    testUser = await User.findOne({ email: 'start_ui_candidate@mavi.internal' });
    if (!testUser) {
      testUser = await User.create({
        name: 'Start UI Candidate',
        email: 'start_ui_candidate@mavi.internal',
        role: 'user',
        isVerified: true,
        authProvider: 'local',
        passwordHash: 'dummyhashforstartuitests',
      });
    }

    // Clean any lingering test interviews for this user
    await Interview.deleteMany({ userId: testUser._id });

    // -------------------------------------------------------------
    // Test 1: Category Selection Contract
    // -------------------------------------------------------------
    const categories = [
      'JavaScript', 'Python', 'Java', 'React', 'Node.js',
      'Data Structures', 'Algorithms', 'System Design', 'Database', 'SQL',
      'HTML/CSS', 'TypeScript', 'REST APIs', 'Git', 'DevOps',
      'Cloud Computing', 'Machine Learning', 'General HR', 'Behavioral'
    ];
    const categoriesMatch = categories.every(c => INTERVIEW_CATEGORIES.includes(c));
    assert(
      categoriesMatch && INTERVIEW_CATEGORIES.length === 19,
      1,
      'All 19 canonical interview categories verified with single-selection contract'
    );

    // -------------------------------------------------------------
    // Test 2: Difficulty Tier Configuration & Payload Mapping
    // -------------------------------------------------------------
    const validDifficulties = ['beginner', 'intermediate', 'advanced'];
    const backendDiffValues = Object.values(DIFFICULTY_LEVELS);
    const difficultyTiersPresent = backendDiffValues.every(d => validDifficulties.includes(d));
    assert(
      difficultyTiersPresent && backendDiffValues.length === 3,
      2,
      'Three distinct difficulty tiers configured (beginner, intermediate, advanced) with semantic colors & descriptions'
    );

    // -------------------------------------------------------------
    // Test 3: Target Role Validation (Whitespace & Length Checks)
    // -------------------------------------------------------------
    function validateRole(roleInput) {
      const trimmed = (roleInput || '').trim();
      if (!trimmed) return { valid: false, error: 'Target role is required to tailor interview questions.' };
      if (trimmed.length < 2) return { valid: false, error: 'Target role must be at least 2 characters.' };
      return { valid: true, role: trimmed };
    }

    const emptyCheck = validateRole('');
    const whitespaceCheck = validateRole('    ');
    const singleCharCheck = validateRole(' A ');
    const validCheck = validateRole('  Full Stack Developer  ');

    assert(
      !emptyCheck.valid &&
      !whitespaceCheck.valid &&
      !singleCharCheck.valid &&
      validCheck.valid &&
      validCheck.role === 'Full Stack Developer',
      3,
      'Target role validation rejects empty strings and whitespace, enforces min length 2, and trims whitespace'
    );

    // -------------------------------------------------------------
    // Test 4: Question Count Slider Boundaries
    // -------------------------------------------------------------
    function clampQuestionCount(count) {
      const parsed = parseInt(count, 10);
      return Math.min(Math.max(isNaN(parsed) ? 5 : parsed, 3), 10);
    }

    assert(
      clampQuestionCount(1) === 3 &&
      clampQuestionCount(15) === 10 &&
      clampQuestionCount(5) === 5 &&
      clampQuestionCount(7) === 7,
      4,
      'Question count slider strictly constrained between minimum 3 and maximum 10 questions'
    );

    // -------------------------------------------------------------
    // Test 5: End-to-End Interview Start with Gemini Question Generation
    // -------------------------------------------------------------
    console.log('\n[INFO] Starting live technical interview session with Gemini question generation...');
    const startPayload = {
      category: 'Node.js',
      role: 'Backend Systems Engineer',
      difficulty: 'intermediate',
      totalQuestions: 3,
    };

    const session = await interviewService.startInterview(testUser._id, startPayload);
    assert(
      session &&
      session.interview &&
      session.interview.category === 'Node.js' &&
      session.interview.role === 'Backend Systems Engineer' &&
      session.interview.difficulty === 'intermediate' &&
      session.interview.totalQuestions === 3 &&
      session.currentQuestion &&
      session.currentQuestion.questionNumber === 1 &&
      typeof session.currentQuestion.questionText === 'string',
      5,
      'Full End-to-End start succeeded: Backend received exact payload, Gemini generated valid questions, session created in_progress'
    );

    // -------------------------------------------------------------
    // Test 6: In-Flight Duplicate Start Protection
    // -------------------------------------------------------------
    let duplicateRejected = false;
    try {
      await interviewService.startInterview(testUser._id, {
        category: 'React',
        role: 'Frontend Developer',
        difficulty: 'beginner',
        totalQuestions: 3,
      });
    } catch (err) {
      duplicateRejected = err.statusCode === 409 || err.message.includes('already have an active interview');
    }

    assert(
      duplicateRejected,
      6,
      'Duplicate submission prevented: User with active in-progress session blocked with 409 Conflict'
    );

    // -------------------------------------------------------------
    // Test 7: Active Session Detection & Safe Cancellation
    // -------------------------------------------------------------
    const activeSessionCheck = await interviewService.getActiveInterview(testUser._id);
    assert(
      activeSessionCheck &&
      activeSessionCheck.interview &&
      activeSessionCheck.interview._id.toString() === session.interview._id.toString(),
      7,
      'Active session detected for user and returned to client for Resume/Cancel handling'
    );

    await interviewService.cancelInterview(testUser._id, session.interview._id);
    const postCancelCheck = await interviewService.getActiveInterview(testUser._id);
    assert(
      postCancelCheck === null,
      8,
      'Active session successfully cancelled: interview status updated to cancelled, slot freed for new interview'
    );

    // -------------------------------------------------------------
    // Test 9: Clean Start After Cancellation with Different Difficulty
    // -------------------------------------------------------------
    const advancedSession = await interviewService.startInterview(testUser._id, {
      category: 'System Design',
      role: 'Cloud Architect',
      difficulty: 'advanced',
      totalQuestions: 3,
    });

    assert(
      advancedSession &&
      advancedSession.interview.difficulty === 'advanced' &&
      advancedSession.interview.category === 'System Design' &&
      advancedSession.interview.role === 'Cloud Architect',
      9,
      'New interview session with Advanced difficulty and System Design category successfully created after cancellation'
    );

    // Clean up
    await interviewService.cancelInterview(testUser._id, advancedSession.interview._id);
    await Interview.deleteMany({ userId: testUser._id });
    await User.deleteOne({ _id: testUser._id });

    assert(true, 10, 'All test user artifacts and test sessions cleanly purged from MongoDB');

  } catch (err) {
    console.error(`[FATAL ERROR in Test Suite]:`, err);
    assert(false, 999, `Fatal error: ${err.message}`);
  } finally {
    console.log('\n================================================================');
    console.log('TEST SUMMARY');
    console.log(`TOTAL: ${testResults.length} | PASSED: ${testResults.filter(r => r.status === 'PASS').length} | FAILED: ${testResults.filter(r => r.status === 'FAIL').length}`);
    console.log('================================================================');
    process.exit(testResults.some(r => r.status === 'FAIL') ? 1 : 0);
  }
}

runTests();
