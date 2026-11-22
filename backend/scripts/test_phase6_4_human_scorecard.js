/**
 * test_phase6_4_human_scorecard.js
 *
 * PHASE 6.4: Human Scorecard Submission & Dual-Evaluation Report Synthesis
 * Comprehensive Verification & Stress Test Suite
 *
 * Assertions Covered (35 Total):
 *
 * SECTION 1: Rubric Validation & 5-Criteria Alignment (Phase 5 Compatibility)
 *  1. canonical_rubrics_cover_all_categories
 *  2. criteria_scores_validation_accepts_valid_scores
 *  3. out_of_bounds_criteria_score_rejected
 *  4. missing_required_fields_rejected
 *  5. computed_overall_score_matches_weighted_criteria
 *  6. legacy_score_backward_compatibility
 *
 * SECTION 2: Authorization, State Machine & Ownership Verification
 *  7. candidate_blocked_from_submitting_scorecard
 *  8. unassigned_interviewer_blocked_from_submitting_scorecard
 *  9. nonexistent_booking_rejected
 * 10. pending_booking_status_rejected
 * 11. assigned_interviewer_authorized_submission
 * 12. booking_status_transitions_to_completed
 * 13. interviewer_profile_total_interviews_incremented
 *
 * SECTION 3: Immutability & Tampering Protection
 * 14. is_locked_flag_enforced_true
 * 15. duplicate_submission_rejected_conflict
 * 16. candidate_blocked_from_updating_evaluation
 * 17. interviewer_blocked_from_updating_locked_evaluation
 * 18. admin_audit_override_requires_notes
 * 19. admin_audit_override_successfully_updates_and_logs
 *
 * SECTION 4: Dual-Evaluation Report Synthesis
 * 20. ai_report_schema_extended
 * 21. dual_synthesis_links_report_and_evaluation
 * 22. variance_and_agreement_level_calculated
 * 23. criteria_comparison_deltas_and_status
 * 24. hiring_consensus_determined
 * 25. synthesized_summary_generated
 * 26. re_synthesis_triggered_on_admin_override
 *
 * SECTION 5: Access Control, Dual Scorecard Retrieval & Reviews
 * 27. candidate_retrieves_own_evaluation
 * 28. interviewer_retrieves_submitted_evaluation
 * 29. admin_retrieves_any_evaluation
 * 30. unauthorized_third_party_blocked_from_evaluation
 * 31. candidate_retrieves_dual_scorecard_api
 * 32. dual_scorecard_by_id_endpoint
 * 33. candidate_submits_rating_and_review
 * 34. duplicate_review_rejected
 * 35. clean_test_isolation_and_teardown
 */

const mongoose = require('../node_modules/mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Report = require('../models/Report');
const { getRubricForCategory, RUBRIC_DEFINITIONS } = require('../src/ai/rubrics/interviewRubrics');
const dualEvaluationSynthesisService = require('../services/dualEvaluationSynthesis.service');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p64_${Date.now()}`;

let passed = 0;
let failed = 0;
const testCaseResults = [];

function check(section, name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ [PASS] [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'PASSED', details });
  } else {
    failed += 1;
    console.error(`  ✗ [FAIL] [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'FAILED', details });
  }
}

function makeToken(userDoc, canonicalRole = 'CANDIDATE') {
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin', 'ADMIN'] : canonicalRole === 'RECRUITER' ? ['recruiter', 'RECRUITER'] : ['candidate', 'CANDIDATE'];
  return jwt.sign(
    {
      userId: userDoc.supabase_id || userDoc._id?.toString() || userDoc.id,
      id: userDoc.supabase_id || userDoc._id?.toString() || userDoc.id,
      mongoId: userDoc._id?.toString(),
      email: userDoc.email,
      role: canonicalRole,
      roles: jwtRoles,
      status: 'active',
    },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function apiCall(endpoint, { method = 'GET', token = null, body = null, headers: customHeaders = {}, timeoutMs = 15000 } = {}) {
  const headers = { 'Content-Type': 'application/json', ...customHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    const headersObj = {};
    res.headers.forEach((v, k) => { headersObj[k.toLowerCase()] = v; });
    return { status: res.status, json, rawText: text, headers: headersObj };
  } finally {
    clearTimeout(timer);
  }
}

// Track resources for clean teardown
const createdBookingIds = [];
const createdEvaluationIds = [];
const createdReportIds = [];
const createdInterviewIds = [];

async function runPhase64Tests() {
  console.log('\n========================================================================');
  console.log('  PHASE 6.4 — HUMAN SCORECARD SUBMISSION & DUAL SYNTHESIS TEST SUITE');
  console.log('========================================================================\n');

  try {
    // 0. Connect DBs
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // 1. Locate primary candidate
    const candidateUser = await mysql.queryOne(
      "SELECT * FROM users WHERE email = 'mayur1718khandare@gmail.com'"
    );
    if (!candidateUser) throw new Error('Candidate user not found');
    const candidateToken = makeToken(candidateUser, 'CANDIDATE');

    // 2. Locate verified interviewer
    const interviewerUser = await mysql.queryOne(
      "SELECT * FROM users WHERE email = 'doerock0118@gmail.com'"
    );
    if (!interviewerUser) throw new Error('Interviewer user not found');
    let interviewerProfile = await mysql.queryOne(
      "SELECT * FROM interviewer_profiles WHERE user_id = ? AND verification_status = 'verified' LIMIT 1",
      [interviewerUser.id]
    );
    if (!interviewerProfile) {
      throw new Error('No verified interviewer profile found for interviewer user');
    }
    const interviewerToken = makeToken(interviewerUser, 'CANDIDATE');

    // 3. Locate third-party candidate (exists in both MySQL and MongoDB)
    const thirdPartyUser = await mysql.queryOne(
      "SELECT * FROM users WHERE email = 'khandaremayur420@gmail.com'"
    );
    if (!thirdPartyUser) throw new Error('Third party user not found');
    const thirdPartyToken = makeToken(thirdPartyUser, 'CANDIDATE');

    // 4. Locate admin user (exists in both MySQL and MongoDB with Admin role)
    const adminUser = await mysql.queryOne(
      "SELECT * FROM users WHERE email = 'nodemoon1718@gmail.com'"
    );
    if (!adminUser) throw new Error('Admin user not found');
    const adminToken = makeToken(adminUser, 'ADMIN');

    // 5. Create test AI interview & Report for candidate
    const candidateMongoUser = await User.findOne({
      $or: [{ supabaseId: candidateUser.id }, { email: candidateUser.email }],
    });
    if (!candidateMongoUser) throw new Error('Candidate Mongo user not found');

    const testInterview = await Interview.create({
      userId: candidateMongoUser._id,
      category: 'system_design',
      role: 'Staff Distributed Systems Engineer',
      difficulty: 'advanced',
      status: 'completed',
      totalQuestions: 2,
      currentQuestionIndex: 2,
      questions: [
        {
          questionNumber: 1,
          questionText: 'Design a distributed transactional key-value store with raft consensus.',
          competency: 'System Architecture',
          difficulty: 'advanced',
        },
        {
          questionNumber: 2,
          questionText: 'How would you mitigate multi-region replication lag and handle split-brain?',
          competency: 'Fault Tolerance',
          difficulty: 'advanced',
        },
      ],
    });
    createdInterviewIds.push(testInterview._id);

    const testAiReport = await Report.create({
      interviewId: testInterview._id,
      userId: candidateMongoUser._id,
      category: 'system_design',
      role: 'Staff Distributed Systems Engineer',
      difficulty: 'advanced',
      totalQuestions: 2,
      scores: {
        overall: 8.2,
        relevance: 8.5,
        clarity: 8.0,
        completeness: 8.1,
      },
      questionSummaries: [
        {
          questionNumber: 1,
          questionText: 'Design a distributed transactional key-value store with raft consensus.',
          answerText: 'We use Raft with multi-paxos log replication, leader leasing, and MVCC storage engine.',
          score: 8.5,
          feedback: 'Comprehensive architectural depth and solid consensus protocol understanding.',
          criterionScores: {
            architecturalSoundness: { score: 8.8, weight: 0.3, feedback: 'Modular decoupled raft groups' },
            requirementsAndTradeoffs: { score: 8.2, weight: 0.25, feedback: 'Sound CAP theorem analysis' },
            dataModelingAndFlow: { score: 8.5, weight: 0.15, feedback: 'LSM-tree write pipeline is optimal' },
            reliabilityAndFaultTolerance: { score: 8.4, weight: 0.15, feedback: 'Leader election split brain handled' },
            clarityOfExplanation: { score: 8.0, weight: 0.15, feedback: 'Clear structured diagrams' },
          },
        },
        {
          questionNumber: 2,
          questionText: 'How would you mitigate multi-region replication lag and handle split-brain?',
          answerText: 'Quorum reads, asynchronous replication with conflict resolution, and witness nodes.',
          score: 8.0,
          feedback: 'Effective quorum sizing and conflict-free replicated data types.',
          criterionScores: {
            architecturalSoundness: { score: 8.2, weight: 0.3, feedback: 'Good geo-distributed topology' },
            requirementsAndTradeoffs: { score: 8.0, weight: 0.25, feedback: 'Latency vs consistency trade-offs' },
            dataModelingAndFlow: { score: 8.0, weight: 0.15, feedback: 'CRDT state reconciliation' },
            reliabilityAndFaultTolerance: { score: 8.0, weight: 0.15, feedback: 'Witness node failure domain' },
            clarityOfExplanation: { score: 7.8, weight: 0.15, feedback: 'Thorough explanation' },
          },
        },
      ],
      strengths: ['Strong distributed systems consensus expertise', 'Clear understanding of Raft leader election'],
      weaknesses: ['Could elaborate on cross-datacenter WAN latency bottlenecks'],
      overallFeedback: 'Candidate demonstrates strong senior engineering judgment and architectural maturity.',
    });
    createdReportIds.push(testAiReport._id);

    console.log(`[Setup] Primary Candidate: ${candidateUser.email} (ID: ${candidateUser.id})`);
    console.log(`[Setup] Verified Interviewer: ${interviewerUser.email} (Profile ID: ${interviewerProfile.id})`);
    console.log(`[Setup] Baseline AI Report: ${testAiReport._id} (Score: 8.2/10)\n`);

    // =========================================================================
    // SECTION 1: Rubric Validation & 5-Criteria Alignment (Phase 5 Compatibility)
    // =========================================================================
    console.log('--- SECTION 1: Rubric Validation & 5-Criteria Alignment (Phase 5 Compatibility) ---');

    // 1. canonical_rubrics_cover_all_categories
    const systemDesignRubric = getRubricForCategory('system_design');
    const technicalRubric = getRubricForCategory('technical');
    const behavioralRubric = getRubricForCategory('behavioral');
    const hrRubric = getRubricForCategory('hr');
    const salesRubric = getRubricForCategory('sales');

    const rubricsValid =
      systemDesignRubric?.criteria?.length === 5 &&
      technicalRubric?.criteria?.length === 5 &&
      behavioralRubric?.criteria?.length === 5 &&
      hrRubric?.criteria?.length === 5 &&
      salesRubric?.criteria?.length === 5;
    check('S1', 'canonical_rubrics_cover_all_categories', rubricsValid, 'System Design, Technical, Behavioral, HR, Sales have 5 criteria');

    // 2. criteria_scores_validation_accepts_valid_scores
    const validScores = {
      architecturalSoundness: 8.5,
      requirementsAndTradeoffs: 8.0,
      dataModelingAndFlow: 7.5,
      reliabilityAndFaultTolerance: 8.0,
      clarityOfExplanation: 9.0,
    };
    const normResult = dualEvaluationSynthesisService.validateAndNormalizeHumanCriteria(validScores, 'system_design');
    check(
      'S1',
      'criteria_scores_validation_accepts_valid_scores',
      normResult.normalizedCriteria.architecturalSoundness?.score === 8.5 &&
        normResult.normalizedCriteria.clarityOfExplanation?.score === 9.0,
      'Normalized criteria retain accurate scores'
    );

    // 3. out_of_bounds_criteria_score_rejected
    let outOfBoundsCaught = false;
    try {
      dualEvaluationSynthesisService.validateAndNormalizeHumanCriteria(
        { architecturalSoundness: 11.5, requirementsAndTradeoffs: 8.0 },
        'system_design'
      );
    } catch (err) {
      outOfBoundsCaught = err.statusCode === 400;
    }
    check('S1', 'out_of_bounds_criteria_score_rejected', outOfBoundsCaught, 'Score 11.5 rejected with HTTP 400 Bad Request');

    // 4. missing_required_fields_rejected
    const missingRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: interviewerToken,
      body: { bookingId: crypto.randomUUID() }, // Missing detailedFeedback
    });
    check('S1', 'missing_required_fields_rejected', missingRes.status === 400, `Status: ${missingRes.status}`);

    // 5. computed_overall_score_matches_weighted_criteria
    // Weights: 0.3, 0.25, 0.15, 0.15, 0.15
    // Sum = (8.5*0.3) + (8.0*0.25) + (7.5*0.15) + (8.0*0.15) + (9.0*0.15) = 2.55 + 2.0 + 1.125 + 1.2 + 1.35 = 8.225 -> 8.2
    check(
      'S1',
      'computed_overall_score_matches_weighted_criteria',
      Math.abs(normResult.computedOverallScore - 8.2) < 0.1,
      `Computed score: ${normResult.computedOverallScore} (Expected ~8.2)`
    );

    // 6. legacy_score_backward_compatibility
    const hasLegacyScores =
      normResult.legacyScores?.technicalScore !== undefined &&
      normResult.legacyScores?.problemSolvingScore !== undefined &&
      normResult.legacyScores?.communicationScore !== undefined &&
      normResult.legacyScores?.confidenceScore !== undefined;
    check('S1', 'legacy_score_backward_compatibility', hasLegacyScores, 'Legacy 4-scores cleanly mapped');

    // =========================================================================
    // SECTION 2: Authorization, State Machine & Ownership Verification
    // =========================================================================
    console.log('\n--- SECTION 2: Authorization, State Machine & Ownership Verification ---');

    // Create an accepted booking for testing
    const testBookingId = crypto.randomUUID();
    const testRoomId = `room_${RUN_TAG}`;
    await mysql.query(
      `INSERT INTO interviewer_bookings
       (id, candidate_id, interviewer_id, room_id, interview_type, scheduled_date,
        start_time, end_time, duration_minutes, scheduled_at, status)
       VALUES (?, ?, ?, ?, 'system_design', '2026-11-25', '14:00:00', '14:45:00', 45, NOW(), 'accepted')`,
      [testBookingId, candidateUser.id, interviewerProfile.id, testRoomId]
    );
    createdBookingIds.push(testBookingId);

    // 7. candidate_blocked_from_submitting_scorecard
    const candSubRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: candidateToken,
      body: {
        bookingId: testBookingId,
        detailedFeedback: 'Candidate feedback submission attempt',
      },
    });
    check('S2', 'candidate_blocked_from_submitting_scorecard', candSubRes.status === 403, `Status: ${candSubRes.status}`);

    // 8. unassigned_interviewer_blocked_from_submitting_scorecard
    const thirdPartySubRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: thirdPartyToken,
      body: {
        bookingId: testBookingId,
        detailedFeedback: 'Third party submission attempt',
      },
    });
    check('S2', 'unassigned_interviewer_blocked_from_submitting_scorecard', thirdPartySubRes.status === 403, `Status: ${thirdPartySubRes.status}`);

    // 9. nonexistent_booking_rejected
    const nonExistentRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: interviewerToken,
      body: {
        bookingId: crypto.randomUUID(),
        detailedFeedback: 'Nonexistent booking evaluation',
      },
    });
    check('S2', 'nonexistent_booking_rejected', nonExistentRes.status === 404, `Status: ${nonExistentRes.status}`);

    // 10. pending_booking_status_rejected
    const pendingBookingId = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO interviewer_bookings
       (id, candidate_id, interviewer_id, room_id, interview_type, scheduled_date,
        start_time, end_time, duration_minutes, scheduled_at, status)
       VALUES (?, ?, ?, ?, 'system_design', '2026-11-26', '10:00:00', '10:45:00', 45, NOW(), 'pending')`,
      [pendingBookingId, candidateUser.id, interviewerProfile.id, `room_pend_${RUN_TAG}`]
    );
    createdBookingIds.push(pendingBookingId);

    const pendingSubRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: interviewerToken,
      body: {
        bookingId: pendingBookingId,
        detailedFeedback: 'Should be rejected on pending booking',
      },
    });
    check('S2', 'pending_booking_status_rejected', pendingSubRes.status === 400, `Status: ${pendingSubRes.status}`);

    // 11. assigned_interviewer_authorized_submission
    const initialTotalInterviews = interviewerProfile.total_interviews || 0;
    const validSubmitRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: interviewerToken,
      body: {
        bookingId: testBookingId,
        rubricType: 'system_design',
        overallScore: 8.5,
        criteriaScores: {
          architecturalSoundness: { score: 9.0, feedback: 'Decoupled and resilient topology' },
          requirementsAndTradeoffs: { score: 8.0, feedback: 'Good estimation of read-heavy traffic' },
          dataModelingAndFlow: { score: 8.5, feedback: 'Appropriate multi-region shard keying' },
          reliabilityAndFaultTolerance: { score: 8.0, feedback: 'Circuit breaking and failover detailed' },
          clarityOfExplanation: { score: 9.0, feedback: 'Methodical whiteboarding and presentation' },
        },
        strengths: ['Decoupled microservice architecture', 'Exceptional communication during trade-off analysis'],
        growthAreas: ['Cross-region replication consistency edge cases'],
        detailedFeedback: 'The candidate demonstrated comprehensive distributed systems expertise, methodically dissecting consensus protocols and storage paradigms.',
        recommendedTopics: ['Spanner TrueTime architecture', 'Raft joint consensus reconfiguration'],
        recommendation: 'strong_hire',
        interviewId: testInterview._id.toString(),
      },
    });

    const evalSubmitted = validSubmitRes.status === 201 && validSubmitRes.json?.success === true;
    check('S2', 'assigned_interviewer_authorized_submission', evalSubmitted, `Status: ${validSubmitRes.status}`);
    const createdEvaluation = validSubmitRes.json?.data?.evaluation;
    if (createdEvaluation?.id) {
      createdEvaluationIds.push(createdEvaluation.id);
    }

    // 12. booking_status_transitions_to_completed
    const updatedBooking = await mysql.queryOne('SELECT status, completed_at FROM interviewer_bookings WHERE id = ?', [testBookingId]);
    check(
      'S2',
      'booking_status_transitions_to_completed',
      updatedBooking?.status === 'completed' && updatedBooking?.completed_at !== null,
      `Status: ${updatedBooking?.status}, CompletedAt: ${updatedBooking?.completed_at}`
    );

    // 13. interviewer_profile_total_interviews_incremented
    const updatedProfile = await mysql.queryOne('SELECT total_interviews FROM interviewer_profiles WHERE id = ?', [interviewerProfile.id]);
    check(
      'S2',
      'interviewer_profile_total_interviews_incremented',
      updatedProfile?.total_interviews === initialTotalInterviews + 1,
      `Interviews: ${initialTotalInterviews} -> ${updatedProfile?.total_interviews}`
    );

    // =========================================================================
    // SECTION 3: Immutability & Tampering Protection
    // =========================================================================
    console.log('\n--- SECTION 3: Immutability & Tampering Protection ---');

    // 14. is_locked_flag_enforced_true
    const dbEval = await mysql.queryOne('SELECT * FROM interviewer_evaluations WHERE id = ?', [createdEvaluation.id]);
    check('S3', 'is_locked_flag_enforced_true', Boolean(dbEval?.is_locked) === true, `is_locked: ${dbEval?.is_locked}`);

    // 15. duplicate_submission_rejected_conflict
    const dupRes = await apiCall('/expert-interviewers/evaluations', {
      method: 'POST',
      token: interviewerToken,
      body: {
        bookingId: testBookingId,
        detailedFeedback: 'Second duplicate submission attempt',
      },
    });
    check('S3', 'duplicate_submission_rejected_conflict', dupRes.status === 409, `Status: ${dupRes.status}`);

    // 16. candidate_blocked_from_updating_evaluation
    const candPutRes = await apiCall(`/expert-interviewers/evaluations/${createdEvaluation.id}`, {
      method: 'PUT',
      token: candidateToken,
      body: { overallScore: 10.0, auditOverrideNotes: 'Tampering attempt' },
    });
    check('S3', 'candidate_blocked_from_updating_evaluation', candPutRes.status === 403, `Status: ${candPutRes.status}`);

    // 17. interviewer_blocked_from_updating_locked_evaluation
    const intPutRes = await apiCall(`/expert-interviewers/evaluations/${createdEvaluation.id}`, {
      method: 'PUT',
      token: interviewerToken,
      body: { overallScore: 9.5, auditOverrideNotes: 'Post-submission edit attempt' },
    });
    check(
      'S3',
      'interviewer_blocked_from_updating_locked_evaluation',
      intPutRes.status === 403,
      `Status: ${intPutRes.status} (Locked and immutable)`
    );

    // 18. admin_audit_override_requires_notes
    const adminNoNotesRes = await apiCall(`/expert-interviewers/evaluations/${createdEvaluation.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { overallScore: 8.8 }, // Missing auditOverrideNotes
    });
    check('S3', 'admin_audit_override_requires_notes', adminNoNotesRes.status === 400, `Status: ${adminNoNotesRes.status}`);

    // 19. admin_audit_override_successfully_updates_and_logs
    const adminOverrideRes = await apiCall(`/expert-interviewers/evaluations/${createdEvaluation.id}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        overallScore: 8.8,
        detailedFeedback: 'Audited and adjusted by Lead Reviewer with updated consensus scoring.',
        auditOverrideNotes: 'Candidate demonstrated advanced consensus protocol design; adjusted from 8.5 to 8.8.',
      },
    });
    const overrideSuccess = adminOverrideRes.status === 200 && adminOverrideRes.json?.success === true;
    const auditedRow = await mysql.queryOne('SELECT * FROM interviewer_evaluations WHERE id = ?', [createdEvaluation.id]);
    check(
      'S3',
      'admin_audit_override_successfully_updates_and_logs',
      overrideSuccess &&
        parseFloat(auditedRow.overall_score) === 8.8 &&
        auditedRow.audit_override_notes !== null &&
        auditedRow.audit_override_by !== null,
      `Audited score: ${auditedRow?.overall_score}, Notes: ${auditedRow?.audit_override_notes?.substring(0, 30)}...`
    );

    // =========================================================================
    // SECTION 4: Dual-Evaluation Report Synthesis
    // =========================================================================
    console.log('\n--- SECTION 4: Dual-Evaluation Report Synthesis ---');

    // 20. ai_report_schema_extended
    const reportSchemaPaths = Object.keys(Report.schema.paths);
    const hasSchemaFields =
      reportSchemaPaths.includes('humanEvaluationId') &&
      reportSchemaPaths.includes('humanScorecard.overallScore') &&
      reportSchemaPaths.includes('dualScorecard.hasDualEvaluation');
    check('S4', 'ai_report_schema_extended', hasSchemaFields, 'MongoDB Report contains humanEvaluationId & dualScorecard');

    // 21. dual_synthesis_links_report_and_evaluation
    const updatedAiReport = await Report.findById(testAiReport._id).lean();
    const linkedEvalRow = await mysql.queryOne('SELECT dual_report_id FROM interviewer_evaluations WHERE id = ?', [createdEvaluation.id]);
    const isCrossLinked =
      updatedAiReport?.humanEvaluationId === createdEvaluation.id &&
      linkedEvalRow?.dual_report_id === testAiReport._id.toString();
    check(
      'S4',
      'dual_synthesis_links_report_and_evaluation',
      isCrossLinked,
      `Report.humanEvaluationId: ${updatedAiReport?.humanEvaluationId}, Eval.dual_report_id: ${linkedEvalRow?.dual_report_id}`
    );

    // 22. variance_and_agreement_level_calculated
    // AI Score = 8.2, Audited Human Score = 8.8, Variance = 0.6 -> STRONG_ALIGNMENT (<= 1.5)
    const overallComp = updatedAiReport?.dualScorecard?.overallComparison;
    const varianceCorrect =
      overallComp?.variance === 0.6 &&
      overallComp?.agreementLevel === 'STRONG_ALIGNMENT' &&
      overallComp?.aiOverallScore === 8.2 &&
      overallComp?.humanOverallScore === 8.8;
    check(
      'S4',
      'variance_and_agreement_level_calculated',
      varianceCorrect,
      `Variance: ${overallComp?.variance}, Agreement: ${overallComp?.agreementLevel}`
    );

    // 23. criteria_comparison_deltas_and_status
    const criteriaComp = updatedAiReport?.dualScorecard?.criteriaComparison || [];
    const hasCriteriaDeltas =
      criteriaComp.length === 5 &&
      criteriaComp.every(
        (c) =>
          c.criterionId &&
          c.aiScore !== undefined &&
          c.humanScore !== undefined &&
          c.delta !== undefined &&
          ['aligned', 'higher_human', 'higher_ai'].includes(c.status)
      );
    check('S4', 'criteria_comparison_deltas_and_status', hasCriteriaDeltas, `Compared ${criteriaComp.length} criteria with valid deltas and statuses`);

    // 24. hiring_consensus_determined
    const consensus = updatedAiReport?.dualScorecard?.hiringConsensus;
    const hasConsensus =
      consensus?.aiRecommendation === 'strong_hire' &&
      consensus?.humanRecommendation === 'strong_hire' &&
      consensus?.consensus === 'UNANIMOUS_HIRE';
    check('S4', 'hiring_consensus_determined', hasConsensus, `Consensus: ${consensus?.consensus} (AI: ${consensus?.aiRecommendation}, Human: ${consensus?.humanRecommendation})`);

    // 25. synthesized_summary_generated
    const summary = updatedAiReport?.dualScorecard?.synthesizedSummary;
    const hasValidSummary = typeof summary === 'string' && summary.length > 50 && summary.includes('consensus');
    check('S4', 'synthesized_summary_generated', hasValidSummary, `Summary: "${summary?.substring(0, 75)}..."`);

    // 26. re_synthesis_triggered_on_admin_override
    // Validates that when admin override updated the score from 8.5 to 8.8, Report was re-synthesized with humanOverallScore = 8.8
    check(
      'S4',
      're_synthesis_triggered_on_admin_override',
      updatedAiReport?.dualScorecard?.overallComparison?.humanOverallScore === 8.8,
      `Report dualScorecard reflects updated score: ${updatedAiReport?.dualScorecard?.overallComparison?.humanOverallScore}`
    );

    // =========================================================================
    // SECTION 5: Access Control, Dual Scorecard Retrieval & Reviews
    // =========================================================================
    console.log('\n--- SECTION 5: Access Control, Dual Scorecard Retrieval & Reviews ---');

    // 27. candidate_retrieves_own_evaluation
    const candGetRes = await apiCall(`/expert-interviewers/evaluations/booking/${testBookingId}`, {
      method: 'GET',
      token: candidateToken,
    });
    check('S5', 'candidate_retrieves_own_evaluation', candGetRes.status === 200, `Status: ${candGetRes.status}`);

    // 28. interviewer_retrieves_submitted_evaluation
    const intGetRes = await apiCall(`/expert-interviewers/evaluations/booking/${testBookingId}`, {
      method: 'GET',
      token: interviewerToken,
    });
    check('S5', 'interviewer_retrieves_submitted_evaluation', intGetRes.status === 200, `Status: ${intGetRes.status}`);

    // 29. admin_retrieves_any_evaluation
    const adminGetRes = await apiCall(`/expert-interviewers/evaluations/booking/${testBookingId}`, {
      method: 'GET',
      token: adminToken,
    });
    check('S5', 'admin_retrieves_any_evaluation', adminGetRes.status === 200, `Status: ${adminGetRes.status}`);

    // 30. unauthorized_third_party_blocked_from_evaluation
    const thirdPartyGetRes = await apiCall(`/expert-interviewers/evaluations/booking/${testBookingId}`, {
      method: 'GET',
      token: thirdPartyToken,
    });
    check('S5', 'unauthorized_third_party_blocked_from_evaluation', thirdPartyGetRes.status === 403, `Status: ${thirdPartyGetRes.status}`);

    // 31. candidate_retrieves_dual_scorecard_api
    const dualBookingRes = await apiCall(`/expert-interviewers/evaluations/booking/${testBookingId}/dual`, {
      method: 'GET',
      token: candidateToken,
    });
    const hasDualData =
      dualBookingRes.status === 200 &&
      dualBookingRes.json?.data?.hasDualScorecard === true &&
      dualBookingRes.json?.data?.dualScorecard?.hasDualEvaluation === true;
    check('S5', 'candidate_retrieves_dual_scorecard_api', hasDualData, `Status: ${dualBookingRes.status}, hasDualScorecard: ${dualBookingRes.json?.data?.hasDualScorecard}`);

    // 32. dual_scorecard_by_id_endpoint
    const dualIdRes = await apiCall(`/expert-interviewers/evaluations/${createdEvaluation.id}/dual`, {
      method: 'GET',
      token: interviewerToken,
    });
    check('S5', 'dual_scorecard_by_id_endpoint', dualIdRes.status === 200 && dualIdRes.json?.data?.hasDualScorecard === true, `Status: ${dualIdRes.status}`);

    // 33. candidate_submits_rating_and_review
    const reviewRes = await apiCall('/expert-interviewers/reviews', {
      method: 'POST',
      token: candidateToken,
      body: {
        bookingId: testBookingId,
        rating: 5,
        technicalDepthRating: 5,
        punctualityRating: 5,
        helpfulnessRating: 5,
        reviewText: 'Outstanding mock interview! The distributed systems architecture deep-dive was practical and deeply insightful.',
      },
    });
    const reviewSuccess = reviewRes.status === 201 && reviewRes.json?.success === true;
    check('S5', 'candidate_submits_rating_and_review', reviewSuccess, `Status: ${reviewRes.status}`);

    // 34. duplicate_review_rejected
    const dupReviewRes = await apiCall('/expert-interviewers/reviews', {
      method: 'POST',
      token: candidateToken,
      body: {
        bookingId: testBookingId,
        rating: 5,
        reviewText: 'Duplicate review attempt',
      },
    });
    check('S5', 'duplicate_review_rejected', dupReviewRes.status === 409, `Status: ${dupReviewRes.status}`);

    // 35. clean_test_isolation_and_teardown
    let cleanedCount = 0;
    for (const bId of createdBookingIds) {
      await mysql.query('DELETE FROM interviewer_reviews WHERE booking_id = ?', [bId]);
      await mysql.query('DELETE FROM interviewer_evaluations WHERE booking_id = ?', [bId]);
      await mysql.query('DELETE FROM interviewer_bookings WHERE id = ?', [bId]);
      cleanedCount += 1;
    }
    for (const rId of createdReportIds) {
      await Report.deleteOne({ _id: rId });
    }
    for (const iId of createdInterviewIds) {
      await Interview.deleteOne({ _id: iId });
    }

    check('S5', 'clean_test_isolation_and_teardown', cleanedCount > 0, `Safely cleaned ${cleanedCount} test bookings, evaluations & reports`);

  } catch (err) {
    console.error('\n[FATAL ERROR during test execution]:', err);
    failed += 1;
  } finally {
    console.log('\n========================================================================');
    console.log(`  PHASE 6.4 RESULTS: ${passed} PASSED | ${failed} FAILED | TOTAL: ${passed + failed}`);
    console.log('========================================================================\n');

    // Persist verification results to JSON
    const resultsFile = path.join(__dirname, 'phase6_4_verification_results.json');
    fs.writeFileSync(
      resultsFile,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          passed,
          failed,
          total: passed + failed,
          passRate: `${Math.round((passed / (passed + failed || 1)) * 100)}%`,
          testCases: testCaseResults,
        },
        null,
        2
      )
    );

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase64Tests();
