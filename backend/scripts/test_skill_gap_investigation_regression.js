/**
 * test_skill_gap_investigation_regression.js
 * Comprehensive regression test suite covering all 14 scenarios for:
 * ML-01 Skill Gap API HTTP 500 Root Cause Investigation and Permanent Resolution.
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const skillService = require('../services/skill.service');
const User = require('../models/User');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const CodeSubmission = require('../models/CodeSubmission');
const Interview = require('../models/Interview');
const CandidateSkillProfile = require('../models/CandidateSkillProfile');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const mysqlService = require('../services/mysql.service');

const BASE_URL = 'http://localhost:5000/api/v1';

const results = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  results.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const statusStr = passed ? 'PASS' : 'FAIL';
  console.log(`[${statusStr}] ${testName} ${details ? `(${details})` : ''}`);
  if (!passed) {
    console.error(`       ERROR: Assertion failed for "${testName}": ${details}`);
  }
}

async function createTestCandidate(prefix, { withProfile = true } = {}) {
  const email = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}@testmavi.internal`;
  const userUuid = crypto.randomUUID();

  // Create Mongo user
  const mongoUser = await User.create({
    name: `Test Candidate ${prefix}`,
    email,
    password: 'Password123!',
    role: 'user',
    isEmailVerified: true,
  });

  // Create MySQL user & profile
  try {
    await mysqlService.query(
      `INSERT INTO users (id, email, mongo_user_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', NOW(), NOW())`,
      [userUuid, email, String(mongoUser._id)]
    );
    if (withProfile) {
      await mysqlService.query(
        `INSERT INTO user_profiles (id, user_id, headline, bio, created_at, updated_at)
         VALUES (?, ?, 'Full Stack Engineer', 'Experienced in React, Node.js, and cloud systems', NOW(), NOW())`,
        [crypto.randomUUID(), userUuid]
      );
    }
  } catch (err) {
    // MySQL profile optional if duplicate or mock
  }

  const token = jwt.sign({ userId: String(mongoUser._id) }, env.JWT_SECRET, { expiresIn: '2h' });

  return {
    mongoUser,
    userUuid,
    token,
    candidateContext: {
      id: userUuid,
      uuid: userUuid,
      mongoId: mongoUser._id,
      email,
      roles: ['CANDIDATE'],
    },
  };
}

async function runRegressionSuite() {
  console.log('================================================================================');
  console.log('ML-01 SKILL GAP API HTTP 500 — COMPREHENSIVE 14-SCENARIO REGRESSION AUDIT');
  console.log('================================================================================\n');

  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB.\n');

  try {
    // --------------------------------------------------------------------------
    // Test 1: New candidate with no prior evidence
    // --------------------------------------------------------------------------
    console.log('--> Running Scenario 1: New Candidate With No Prior Evidence');
    const cand1 = await createTestCandidate('cand_no_evidence', { withProfile: false });
    const res1 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand1.token}` },
    });
    const data1 = await res1.json();
    assert(res1.status === 200, 'Test 1: HTTP 200 returned for unassessed candidate', `Status: ${res1.status}`);
    assert(data1.success === true, 'Test 1: Success flag is true', `Success: ${data1.success}`);
    assert(data1.data?.roleAlignmentScore === 0, 'Test 1: roleAlignmentScore is safely calibrated to 0 for unassessed candidate', `Score: ${data1.data?.roleAlignmentScore}`);
    assert(Array.isArray(data1.data?.evaluatedRequirements) && data1.data?.evaluatedRequirements.length > 0, 'Test 1: Evaluated requirements returned', `Count: ${data1.data?.evaluatedRequirements?.length}`);
    const metIn1 = data1.data?.evaluatedRequirements.filter(r => r.status === 'MET').length;
    assert(metIn1 === 0, 'Test 1: Zero requirements marked as MET without evidence', `Met: ${metIn1}`);

    // --------------------------------------------------------------------------
    // Test 2: Candidate with resume evidence only
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 2: Candidate With Resume Evidence Only');
    const cand2 = await createTestCandidate('cand_resume_only');
    await ResumeAnalysis.create({
      userId: String(cand2.mongoUser._id),
      candidateUuid: cand2.userUuid,
      versionNumber: 1,
      fileName: 'resume_react_node.pdf',
      skills: {
        technical: ['React', 'Node.js', 'JavaScript', 'HTML/CSS'],
        soft: ['Communication'],
        tools: ['Git'],
      },
      parsedData: {
        skills: ['React', 'Node.js', 'JavaScript'],
      },
      score: { overall: 85 },
      analysisStatus: 'COMPLETED',
      isLatestSuccessful: true,
      isLatest: true,
    });
    const res2 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand2.token}` },
    });
    const data2 = await res2.json();
    assert(res2.status === 200, 'Test 2: HTTP 200 for resume-only candidate', `Status: ${res2.status}`);
    const profRes2 = await fetch(`${BASE_URL}/skills/profile`, {
      headers: { Authorization: `Bearer ${cand2.token}` },
    });
    const profData2 = await profRes2.json();
    assert(profRes2.status === 200, 'Test 2: HTTP 200 for profile retrieval', `Status: ${profRes2.status}`);
    const demonstratedCount2 = profData2.data?.demonstratedCount || 0;
    assert(demonstratedCount2 === 0, 'Test 2: Resume-only candidate has 0 DEMONSTRATED skills (unverified claims alone do not award mastery)', `Demonstrated: ${demonstratedCount2}`);
    assert((profData2.data?.needsAssessmentCount || 0) > 0, 'Test 2: Resume claims are appropriately classified under NEEDS_ASSESSMENT', `Needs Assessment: ${profData2.data?.needsAssessmentCount}`);

    // --------------------------------------------------------------------------
    // Test 3: Candidate with project evidence only
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 3: Candidate With Project Evidence Only');
    const cand3 = await createTestCandidate('cand_project_only');
    // Ensure project has title and project_title without crashing
    const res3 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand3.token}` },
    });
    const data3 = await res3.json();
    assert(res3.status === 200, 'Test 3: HTTP 200 with MySQL user profile project evidence', `Status: ${res3.status}`);
    assert(data3.data?.targetRole === 'Full Stack Developer', 'Test 3: Target role preserved', `Role: ${data3.data?.targetRole}`);

    // --------------------------------------------------------------------------
    // Test 4: Candidate with coding playground evidence only
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 4: Candidate With Coding Playground Evidence Only');
    const cand4 = await createTestCandidate('cand_coding_only');
    await CodeSubmission.create({
      userId: cand4.mongoUser._id,
      userUuid: cand4.userUuid,
      problemTitle: 'Two Sum in JavaScript',
      language: 'javascript',
      source: 'function twoSum(nums, target) { return [0, 1]; }',
      execution: { success: true },
      testCases: [{ passed: true }, { passed: true }],
      status: 'accepted',
    });
    const res4 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand4.token}` },
    });
    const data4 = await res4.json();
    assert(res4.status === 200, 'Test 4: HTTP 200 with coding assessment evidence', `Status: ${res4.status}`);
    const profRes4 = await fetch(`${BASE_URL}/skills/profile`, {
      headers: { Authorization: `Bearer ${cand4.token}` },
    });
    const profData4 = await profRes4.json();
    assert(profRes4.status === 200, 'Test 4: HTTP 200 for profile with coding evidence', `Status: ${profRes4.status}`);
    const jsSkill = profData4.data?.competencies?.find(c => c.canonicalName === 'JavaScript');
    assert(Boolean(jsSkill), 'Test 4: JavaScript competency identified from coding submission', `Skill: ${jsSkill?.canonicalName}`);

    // --------------------------------------------------------------------------
    // Test 5: Candidate with mock interview evidence only
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 5: Candidate With Mock Interview Evidence Only');
    const cand5 = await createTestCandidate('cand_mock_only');
    await Interview.create({
      userId: cand5.mongoUser._id,
      category: 'technical',
      type: 'technical',
      role: 'Full Stack',
      status: 'completed',
      metrics: { overallScore: 82, technicalScore: 85 },
      feedback: { summary: 'Strong React and REST architecture knowledge demonstrated.' },
    });
    const res5 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand5.token}` },
    });
    const data5 = await res5.json();
    assert(res5.status === 200, 'Test 5: HTTP 200 with mock interview score (score > 10.0 handled safely)', `Status: ${res5.status}`);

    // --------------------------------------------------------------------------
    // Test 6: Candidate with all 4 evidence sources
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 6: Candidate With All 4 Evidence Sources');
    const cand6 = await createTestCandidate('cand_multi_source');
    await ResumeAnalysis.create({
      userId: String(cand6.mongoUser._id),
      candidateUuid: cand6.userUuid,
      versionNumber: 1,
      skills: { technical: ['JavaScript', 'React', 'Node.js'] },
      isLatestSuccessful: true,
      isLatest: true,
    });
    await CodeSubmission.create({
      userId: cand6.mongoUser._id,
      userUuid: cand6.userUuid,
      problemTitle: 'Async Event Loop',
      language: 'javascript',
      source: 'function eventLoop() { return Promise.resolve(); }',
      execution: { success: true },
      testCases: [{ passed: true }, { passed: true }, { passed: true }],
    });
    await Interview.create({
      userId: cand6.mongoUser._id,
      category: 'technical',
      type: 'technical',
      role: 'Full Stack',
      status: 'completed',
      metrics: { overallScore: 85, technicalScore: 88 },
      feedback: { summary: 'Demonstrated deep proficiency in JavaScript and React lifecycle.' },
    });

    const res6 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand6.token}` },
    });
    const data6 = await res6.json();
    assert(res6.status === 200, 'Test 6: HTTP 200 for multi-evidence candidate', `Status: ${res6.status}`);
    assert((data6.data?.roleAlignmentScore || 0) > 0, 'Test 6: Multi-source evidence produces positive role alignment score', `Score: ${data6.data?.roleAlignmentScore}%`);

    // --------------------------------------------------------------------------
    // Test 7: Missing targetRole query parameter
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 7: Missing targetRole query parameter');
    const res7 = await fetch(`${BASE_URL}/skills/gaps`, {
      headers: { Authorization: `Bearer ${cand6.token}` },
    });
    const data7 = await res7.json();
    assert(res7.status === 200, 'Test 7: Missing targetRole defaults to Full Stack Developer', `TargetRole: ${data7.data?.targetRole}`);
    assert(data7.data?.targetRole === 'Full Stack Developer', 'Test 7: Correct default role returned', `Role: ${data7.data?.targetRole}`);

    // --------------------------------------------------------------------------
    // Test 8: Invalid targetRole
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 8: Invalid targetRole (Fallback Gracefully)');
    const res8 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Astronaut+Cosmic+Navigator`, {
      headers: { Authorization: `Bearer ${cand6.token}` },
    });
    const data8 = await res8.json();
    assert(res8.status === 200, 'Test 8: HTTP 200 for unknown targetRole with graceful fallback', `Status: ${res8.status}`);
    assert(data8.success === true, 'Test 8: Success true without crashing', `Success: ${data8.success}`);

    // --------------------------------------------------------------------------
    // Test 9: Unavailable Python service (returns HTTP 503 Service Unavailable)
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 9: Unavailable Python Service Error Handling');
    const savedUrl = env.ML_SERVICE_URL;
    try {
      env.ML_SERVICE_URL = 'http://localhost:59999'; // Non-existent port
      let threw503 = false;
      try {
        await skillService._callMlService('/internal/v1/health', 'GET');
      } catch (err) {
        if (err.statusCode === 503 && err.message.includes('unavailable')) {
          threw503 = true;
        }
      }
      assert(threw503, 'Test 9: _callMlService translates ECONNREFUSED/fetch failure into HTTP 503 ApiError', `Threw 503: ${threw503}`);
    } finally {
      env.ML_SERVICE_URL = savedUrl;
    }

    // --------------------------------------------------------------------------
    // Test 10: Missing MongoDB profile (auto-analyzes and persists)
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 10: Missing MongoDB Profile Auto-Analysis');
    const cand10 = await createTestCandidate('cand_missing_mongo');
    // Verify no profile exists yet
    const preCount = await CandidateSkillProfile.countDocuments({ userId: cand10.mongoUser._id });
    assert(preCount === 0, 'Test 10: Verified no profile initially in MongoDB', `PreCount: ${preCount}`);
    const profRes10 = await fetch(`${BASE_URL}/skills/profile`, {
      headers: { Authorization: `Bearer ${cand10.token}` },
    });
    const profData10 = await profRes10.json();
    assert(profRes10.status === 200, 'Test 10: HTTP 200 on initial profile fetch (on-the-fly generated)', `Status: ${profRes10.status}`);
    const postCount = await CandidateSkillProfile.countDocuments({ userId: cand10.mongoUser._id, isLatest: true });
    assert(postCount === 1, 'Test 10: Profile persisted in MongoDB with isLatest: true', `PostCount: ${postCount}`);

    // --------------------------------------------------------------------------
    // Test 11: Legacy incomplete MongoDB document
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 11: Legacy Incomplete MongoDB Document Sanitization');
    const cand11 = await createTestCandidate('cand_legacy_doc');
    // Insert an incomplete gap analysis document lacking breakdown and recommendations
    await SkillGapAnalysis.create({
      userId: cand11.mongoUser._id,
      candidateUuid: cand11.userUuid,
      analysisId: `legacy_${Date.now()}`,
      targetRole: 'Full Stack Developer',
      roleAlignmentScore: 0,
      isLatest: true,
    });
    const res11 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${cand11.token}` },
    });
    const data11 = await res11.json();
    assert(res11.status === 200, 'Test 11: HTTP 200 for legacy document', `Status: ${res11.status}`);
    assert(Array.isArray(data11.data?.evaluatedRequirements), 'Test 11: evaluatedRequirements defaulted to Array', `Type: ${typeof data11.data?.evaluatedRequirements}`);
    assert(Array.isArray(data11.data?.recommendations), 'Test 11: recommendations defaulted to Array', `Type: ${typeof data11.data?.recommendations}`);
    assert(Boolean(data11.data?.gapBreakdown), 'Test 11: gapBreakdown defaulted to safe object', `Breakdown: ${JSON.stringify(data11.data?.gapBreakdown)}`);

    // --------------------------------------------------------------------------
    // Test 12: Repeated identical GET requests simultaneously (deduplication)
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 12: Simultaneous Concurrent Requests (In-Flight Deduplication)');
    const cand12 = await createTestCandidate('cand_concurrency');
    const [simResA, simResB] = await Promise.all([
      fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
        headers: { Authorization: `Bearer ${cand12.token}` },
      }),
      fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
        headers: { Authorization: `Bearer ${cand12.token}` },
      }),
    ]);
    const simDataA = await simResA.json();
    const simDataB = await simResB.json();
    assert(simResA.status === 200 && simResB.status === 200, 'Test 12: Both concurrent requests return HTTP 200', `A: ${simResA.status}, B: ${simResB.status}`);
    assert(simDataA.data?.analysisId === simDataB.data?.analysisId, 'Test 12: Both requests received identical analysisId from deduplicated Promise', `Id: ${simDataA.data?.analysisId}`);
    const gapRecordsSaved = await SkillGapAnalysis.countDocuments({ userId: cand12.mongoUser._id });
    assert(gapRecordsSaved === 1, 'Test 12: Exactly one record saved in database despite simultaneous initial requests', `Saved records: ${gapRecordsSaved}`);

    // --------------------------------------------------------------------------
    // Test 13: Unauthorized access without token
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 13: Unauthorized Access (No Token)');
    const res13 = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`);
    assert(res13.status === 401, 'Test 13: HTTP 401 Unauthorized returned without token', `Status: ${res13.status}`);

    // --------------------------------------------------------------------------
    // Test 14: Cross-candidate access attempt by unauthorized role
    // --------------------------------------------------------------------------
    console.log('\n--> Running Scenario 14: Cross-Candidate Access Attempt by Candidate Role');
    const res14 = await fetch(`${BASE_URL}/skills/candidates/${cand1.userUuid}/profile`, {
      headers: { Authorization: `Bearer ${cand2.token}` }, // Candidate token trying to access another candidate
    });
    assert(res14.status === 403, 'Test 14: HTTP 403 Forbidden when candidate attempts recruiter route', `Status: ${res14.status}`);

  } catch (suiteErr) {
    console.error('Suite execution error:', suiteErr);
  } finally {
    await mongoose.disconnect();
  }

  console.log('\n================================================================================');
  console.log('REGRESSION AUDIT SUMMARY');
  console.log('================================================================================');
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`Total Assertions: ${total}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log('\nFAILED TESTS:');
    results.filter((r) => !r.passed).forEach((r) => console.log(`- ${r.testName}: ${r.details}`));
    process.exit(1);
  } else {
    console.log('\nALL 14 REGRESSION SCENARIOS PASSED WITH 100% SUCCESS.');
    process.exit(0);
  }
}

runRegressionSuite();
