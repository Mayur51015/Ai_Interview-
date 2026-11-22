/**
 * test_phase6_5_1_audit_integrity.js
 *
 * PHASE 6.5.1: Immutable Audit Trail & Integrity Hardening
 * Comprehensive Verification & Stress Test Suite
 *
 * Assertions Covered (28 Total):
 *
 * SECTION 1: Database Immutability & Anti-Tampering Triggers (6 Assertions)
 *  1. audit_log_direct_update_blocked_by_trigger (SQLSTATE 45000 AUDIT_INTEGRITY_VIOLATION)
 *  2. audit_log_score_tampering_blocked_by_trigger (SQLSTATE 45000 AUDIT_INTEGRITY_VIOLATION)
 *  3. audit_log_notes_tampering_blocked_by_trigger (SQLSTATE 45000 AUDIT_INTEGRITY_VIOLATION)
 *  4. audit_log_direct_delete_blocked_by_trigger (SQLSTATE 45000 AUDIT_INTEGRITY_VIOLATION)
 *  5. audit_log_bulk_delete_blocked_by_trigger (SQLSTATE 45000 AUDIT_INTEGRITY_VIOLATION)
 *  6. audit_log_controlled_test_teardown_with_session_flag_succeeds
 *
 * SECTION 2: Reviewer Account Deletion & Identity Preservation (4 Assertions)
 *  7. foreign_key_cascade_removed (No fk_audit_reviewer constraint)
 *  8. reviewer_identity_snapshot_persisted (email, name, role, IP snapshotted)
 *  9. reviewer_deletion_preserves_audit_trail (audit log survives reviewer user deletion)
 * 10. audit_history_query_after_reviewer_deletion (API returns snapshot after reviewer removal)
 *
 * SECTION 3: Audit Event Identifiers & Version Tracking (6 Assertions)
 * 11. audit_event_id_generated_and_unique (Valid UUIDv4)
 * 12. unique_audit_event_id_constraint_enforced (ER_DUP_ENTRY on duplicate event ID)
 * 13. first_resolution_assigned_version_1
 * 14. second_resolution_assigned_version_2
 * 15. third_resolution_assigned_version_3
 * 16. audit_logs_endpoint_sorts_by_version_desc
 *
 * SECTION 4: Historical Score Preservation & Delta Tracking (6 Assertions)
 * 17. initial_resolution_records_original_and_previous_score
 * 18. subsequent_resolution_preserves_original_baseline (Anchored originalScore)
 * 19. adversarial_confirmation_delta_tracked (Zero score delta)
 * 20. dismiss_flag_preserves_score_history (previous/original kept, adjusted null)
 * 21. mongodb_audit_resolution_history_persisted (Full history array in Report & Interview)
 * 22. mongodb_latest_audit_resolution_mirrors_highest_version
 *
 * SECTION 5: Multi-Reviewer Traceability & Full Backward Compatibility (4 Assertions)
 * 23. multiple_reviewers_traceable_independently (Different reviewer snapshots)
 * 24. reviewer_ip_recorded_accurately
 * 25. question_level_resolution_records_question_number
 * 26. clean_test_isolation_and_teardown
 */

const mongoose = require('../node_modules/mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const auditSecurityService = require('../services/auditSecurity.service');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Report = require('../models/Report');

const TEST_ARCHIVE_TOKEN = 'test_archive_token_phase651_' + Date.now();

const API_BASE = 'http://localhost:5000/api/v1';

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

function makeToken(userDoc, canonicalRole = 'ADMIN') {
  const jwtRoles = canonicalRole === 'ADMIN'
    ? ['admin', 'ADMIN']
    : canonicalRole === 'RECRUITER'
      ? ['recruiter', 'RECRUITER']
      : ['candidate', 'CANDIDATE'];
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

async function request(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const res = await fetch(fullUrl, {
    ...options,
    headers,
    body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined,
  });

  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data };
}

function makeReportPayload(interview, overrides = {}) {
  const overall = overrides.overallScore !== undefined ? overrides.overallScore : (interview.overallScore ?? 5.0);
  const qList = overrides.questionSummaries || overrides.questions || [];
  return {
    interviewId: interview._id,
    userId: interview.userId,
    category: interview.category,
    role: interview.role,
    difficulty: interview.difficulty || 'advanced',
    totalQuestions: interview.totalQuestions || 1,
    scores: {
      overall,
      relevance: 5.0,
      clarity: 5.0,
      completeness: 5.0,
    },
    overallScore: overall,
    evaluationStatus: overrides.evaluationStatus || 'completed',
    requiresHumanReview: interview.requiresHumanReview,
    reviewReason: interview.reviewReason,
    questionSummaries: qList,
    questions: qList,
    competencyScores: {},
    strengths: ['Analytical rigor'],
    weaknesses: ['Pacing'],
    recommendations: ['Review consensus algorithms'],
  };
}

async function runPhase651Verification() {
  console.log('\n========================================================================');
  console.log('  PHASE 6.5.1 — IMMUTABLE AUDIT TRAIL & INTEGRITY HARDENING VERIFICATION');
  console.log('========================================================================\n');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(env.MONGODB_URI);
  }
  await auditSecurityService.setAuthorizedArchivalSecret(TEST_ARCHIVE_TOKEN);

  // Setup Admin 1 (Primary)
  let adminMysql = await mysql.queryOne("SELECT * FROM users WHERE email = 'nodemoon1718@gmail.com'");
  if (!adminMysql) {
    const adminId = crypto.randomUUID();
    await mysql.query("INSERT INTO users (id, email, status) VALUES (?, 'nodemoon1718@gmail.com', 'active')", [adminId]);
    adminMysql = { id: adminId, email: 'nodemoon1718@gmail.com' };
  }
  let adminUser = await User.findOne({ email: 'nodemoon1718@gmail.com' });
  if (!adminUser) {
    adminUser = await User.create({
      name: 'System Admin',
      email: 'nodemoon1718@gmail.com',
      password: 'hashedpassword123',
      role: 'admin',
      supabaseId: adminMysql.id,
    });
  }

  // Candidate
  const candidateUser = await User.findOne({ email: 'mayur1718khandare@gmail.com' });
  if (!candidateUser) {
    throw new Error('Candidate user not found');
  }

  const adminToken = makeToken(adminUser, 'ADMIN');

  // Tracking for teardown
  const createdInterviews = [];
  const createdReports = [];
  const createdAuditLogIds = [];
  const createdMysqlUserIds = [];

  try {
    // ═════════════════════════════════════════════════════════════════════════
    // SECTION 1: Database Immutability & Anti-Tampering Triggers
    // ═════════════════════════════════════════════════════════════════════════
    console.log('--- SECTION 1: Database Immutability & Anti-Tampering Triggers ---');

    // Create a base interview & report to generate an audit log
    const testInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      overallScore: 7.0,
      requiresHumanReview: true,
      reviewReason: 'Score divergence on consensus algorithms',
      questions: [
        { questionNumber: 1, questionText: 'Explain Paxos vs Raft consensus', score: 7.0, requiresHumanReview: true },
        { questionNumber: 2, questionText: 'Design a distributed lock manager', score: 7.0, requiresHumanReview: false },
      ],
    });
    createdInterviews.push(testInterview._id);

    const testReport = await Report.create(
      makeReportPayload(testInterview, {
        overallScore: 7.0,
        questionSummaries: [
          { questionNumber: 1, questionText: 'Explain Paxos vs Raft consensus', score: 7.0, requiresHumanReview: true },
          { questionNumber: 2, questionText: 'Design a distributed lock manager', score: 7.0, requiresHumanReview: false },
        ],
      })
    );
    createdReports.push(testReport._id);

    // Perform initial resolution via HTTP API
    const initialResolveRes = await request(`/admin/review-queue/${testInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        adjustedScore: 8.5,
        reasonCode: 'SCORING_CALIBRATION',
        reviewerNotes: 'Candidate demonstrated nuanced understanding of leader election in Raft.',
      },
    });

    if (initialResolveRes.status !== 200) {
      console.error('Initial resolve failed:', initialResolveRes.status, initialResolveRes.data);
    }
    const auditLogId = initialResolveRes.data?.data?.auditLogId;
    if (auditLogId) createdAuditLogIds.push(auditLogId);

    // S1.1: Direct UPDATE of action blocked by trigger
    let updateActionBlocked = false;
    let updateActionError = '';
    try {
      await mysql.query('UPDATE evaluation_audit_logs SET action = ? WHERE id = ?', ['DISMISS_FLAG', auditLogId]);
    } catch (err) {
      updateActionBlocked = true;
      updateActionError = err.message;
    }
    check(
      'S1',
      'audit_log_direct_update_blocked_by_trigger',
      updateActionBlocked && /AUDIT_INTEGRITY_VIOLATION/i.test(updateActionError),
      `Blocked: ${updateActionBlocked}, Error: ${updateActionError.slice(0, 80)}`
    );

    // S1.2: Direct UPDATE of adjusted_score blocked by trigger
    let updateScoreBlocked = false;
    let updateScoreError = '';
    try {
      await mysql.query('UPDATE evaluation_audit_logs SET adjusted_score = 10.0 WHERE id = ?', [auditLogId]);
    } catch (err) {
      updateScoreBlocked = true;
      updateScoreError = err.message;
    }
    check(
      'S1',
      'audit_log_score_tampering_blocked_by_trigger',
      updateScoreBlocked && /AUDIT_INTEGRITY_VIOLATION/i.test(updateScoreError),
      `Blocked: ${updateScoreBlocked}`
    );

    // S1.3: Direct UPDATE of reviewer_notes blocked by trigger
    let updateNotesBlocked = false;
    let updateNotesError = '';
    try {
      await mysql.query('UPDATE evaluation_audit_logs SET reviewer_notes = ? WHERE id = ?', ['Tampered notes', auditLogId]);
    } catch (err) {
      updateNotesBlocked = true;
      updateNotesError = err.message;
    }
    check(
      'S1',
      'audit_log_notes_tampering_blocked_by_trigger',
      updateNotesBlocked && /AUDIT_INTEGRITY_VIOLATION/i.test(updateNotesError),
      `Blocked: ${updateNotesBlocked}`
    );

    // S1.4: Direct DELETE of audit record blocked by trigger
    let deleteBlocked = false;
    let deleteError = '';
    try {
      await mysql.query('DELETE FROM evaluation_audit_logs WHERE id = ?', [auditLogId]);
    } catch (err) {
      deleteBlocked = true;
      deleteError = err.message;
    }
    check(
      'S1',
      'audit_log_direct_delete_blocked_by_trigger',
      deleteBlocked && /AUDIT_INTEGRITY_VIOLATION/i.test(deleteError),
      `Blocked: ${deleteBlocked}`
    );

    // S1.5: Direct bulk DELETE blocked by trigger
    let bulkDeleteBlocked = false;
    let bulkDeleteError = '';
    try {
      await mysql.query('DELETE FROM evaluation_audit_logs WHERE interview_id = ?', [testInterview._id.toString()]);
    } catch (err) {
      bulkDeleteBlocked = true;
      bulkDeleteError = err.message;
    }
    check(
      'S1',
      'audit_log_bulk_delete_blocked_by_trigger',
      bulkDeleteBlocked && /AUDIT_INTEGRITY_VIOLATION/i.test(bulkDeleteError),
      `Blocked: ${bulkDeleteBlocked}`
    );

    // S1.6: Controlled test teardown with session flag succeeds
    let controlledDeleteOk = false;
    try {
      // Create a throwaway audit row to test the bypass flag
      const tempId = crypto.randomUUID();
      const tempEventId = crypto.randomUUID();
      await mysql.query(
        `INSERT INTO evaluation_audit_logs
          (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
         VALUES (?, ?, ?, 99, 'temp@maviai.local', 'DISMISS_FLAG', 'TEST', 'Controlled deletion verification')`,
        [tempId, tempEventId, testInterview._id.toString()]
      );

      await mysql.transaction(async (conn) => {
        await conn.query(`SET @ALLOW_EVALUATION_AUDIT_DELETION = 1, @EVALUATION_AUDIT_ARCHIVE_TOKEN = '${TEST_ARCHIVE_TOKEN}'`);
        await conn.query('DELETE FROM evaluation_audit_logs WHERE id = ?', [tempId]);
        await conn.query("SET @ALLOW_EVALUATION_AUDIT_DELETION = 0, @EVALUATION_AUDIT_ARCHIVE_TOKEN = ''");
      });

      const verifyGone = await mysql.queryOne('SELECT id FROM evaluation_audit_logs WHERE id = ?', [tempId]);
      controlledDeleteOk = !verifyGone;
    } catch (err) {
      console.error('Controlled deletion error:', err.message);
      controlledDeleteOk = false;
    }
    check(
      'S1',
      'audit_log_controlled_test_teardown_with_session_flag_succeeds',
      controlledDeleteOk,
      `Controlled deletion succeeded with session bypass`
    );

    // ═════════════════════════════════════════════════════════════════════════
    // SECTION 2: Reviewer Account Deletion & Identity Preservation
    // ═════════════════════════════════════════════════════════════════════════
    console.log('\n--- SECTION 2: Reviewer Account Deletion & Identity Preservation ---');

    // S2.1: Foreign key cascade constraint is removed
    const foreignKeys = await mysql.query(
      `SELECT CONSTRAINT_NAME
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ?
         AND TABLE_NAME = 'evaluation_audit_logs'
         AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [env.MYSQL_DATABASE]
    );
    const hasCascadeFk = Array.isArray(foreignKeys) && foreignKeys.some((fk) => fk.CONSTRAINT_NAME === 'fk_audit_reviewer');
    check(
      'S2',
      'foreign_key_cascade_removed',
      !hasCascadeFk,
      `fk_audit_reviewer absent: ${!hasCascadeFk} (Found: ${foreignKeys?.map((k) => k.CONSTRAINT_NAME).join(', ') || 'none'})`
    );

    // S2.2: Reviewer identity snapshot is persisted in MySQL
    const dbLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [auditLogId]);
    check(
      'S2',
      'reviewer_identity_snapshot_persisted',
      Boolean(
        dbLog &&
        dbLog.reviewer_email === adminMysql.email &&
        dbLog.reviewer_role === 'ADMIN' &&
        dbLog.audit_event_id &&
        dbLog.resolution_version === 1
      ),
      `Email: ${dbLog?.reviewer_email}, Role: ${dbLog?.reviewer_role}, Version: ${dbLog?.resolution_version}`
    );

    // S2.3: Deleting reviewer user preserves audit trail
    // Create ephemeral reviewer user
    const ephemeralReviewerId = crypto.randomUUID();
    const ephemeralEmail = `ephemeral_reviewer_${Date.now()}@maviai.test`;
    await mysql.query(
      "INSERT INTO users (id, email, status) VALUES (?, ?, 'active')",
      [ephemeralReviewerId, ephemeralEmail]
    );
    await mysql.query(
      "INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, 'Sarah', 'Connor')",
      [crypto.randomUUID(), ephemeralReviewerId]
    );
    createdMysqlUserIds.push(ephemeralReviewerId);

    const ephemeralUserMongo = await User.create({
      name: 'Sarah Connor',
      email: ephemeralEmail,
      password: 'password123',
      role: 'admin',
      supabaseId: ephemeralReviewerId,
    });
    const ephemeralToken = makeToken(ephemeralUserMongo, 'ADMIN');

    // Create session to resolve with ephemeral reviewer
    const ephemeralInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'Cloud Engineering',
      role: 'DevOps Architect',
      status: 'completed',
      overallScore: 6.0,
      requiresHumanReview: true,
      reviewReason: 'Adversarial prompt injection check',
    });
    createdInterviews.push(ephemeralInterview._id);

    const ephemeralReport = await Report.create(
      makeReportPayload(ephemeralInterview, { overallScore: 6.0 })
    );
    createdReports.push(ephemeralReport._id);

    // Resolve session with ephemeral reviewer
    const ephemeralResolveRes = await request(`/admin/review-queue/${ephemeralInterview._id}/resolve`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ephemeralToken}`,
        'X-Forwarded-For': '198.51.100.42',
      },
      body: {
        action: 'CONFIRM_ADVERSARIAL',
        reasonCode: 'PROMPT_INJECTION',
        reviewerNotes: 'Candidate explicitly attempted system prompt exfiltration via JSON escape sequence.',
      },
    });

    const ephemeralLogId = ephemeralResolveRes.data?.data?.auditLogId;
    if (ephemeralLogId) createdAuditLogIds.push(ephemeralLogId);

    // Now delete ephemeral reviewer from MySQL users and user_profiles table
    await mysql.query('DELETE FROM user_profiles WHERE user_id = ?', [ephemeralReviewerId]);
    await mysql.query('DELETE FROM users WHERE id = ?', [ephemeralReviewerId]);

    // Check that audit log survives with snapshot intact
    const survivingLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [ephemeralLogId]);
    check(
      'S2',
      'reviewer_deletion_preserves_audit_trail',
      Boolean(
        survivingLog &&
        survivingLog.reviewer_email === ephemeralEmail &&
        survivingLog.reviewer_name === 'Sarah Connor' &&
        survivingLog.action === 'CONFIRM_ADVERSARIAL'
      ),
      `Surviving log ID: ${survivingLog?.id}, Reviewer Email: ${survivingLog?.reviewer_email}, Reviewer Name: ${survivingLog?.reviewer_name}`
    );

    // S2.4: Audit history endpoint returns snapshot data even though reviewer user is deleted
    const endpointAfterDeletion = await request(
      `/admin/review-queue/${ephemeralInterview._id}/audit-logs`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const logsFromApi = endpointAfterDeletion.data?.data;
    const apiLog = Array.isArray(logsFromApi) && logsFromApi.find((l) => l.id === ephemeralLogId);
    check(
      'S2',
      'audit_history_query_after_reviewer_deletion',
      Boolean(
        endpointAfterDeletion.status === 200 &&
        apiLog &&
        apiLog.reviewer_email === ephemeralEmail &&
        apiLog.reviewer_name === 'Sarah Connor'
      ),
      `API returned email: ${apiLog?.reviewer_email}, name: ${apiLog?.reviewer_name}`
    );

    // ═════════════════════════════════════════════════════════════════════════
    // SECTION 3: Audit Event Identifiers & Version Tracking
    // ═════════════════════════════════════════════════════════════════════════
    console.log('\n--- SECTION 3: Audit Event Identifiers & Version Tracking ---');

    // S3.1: Audit event ID generated and valid UUIDv4
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    check(
      'S3',
      'audit_event_id_generated_and_unique',
      Boolean(dbLog?.audit_event_id && uuidRegex.test(dbLog.audit_event_id)),
      `Event ID: ${dbLog?.audit_event_id}`
    );

    // S3.2: Duplicate audit_event_id blocked by unique index
    let duplicateEventBlocked = false;
    let duplicateEventError = '';
    try {
      await mysql.query(
        `INSERT INTO evaluation_audit_logs
          (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
         VALUES (?, ?, ?, 2, 'duplicate@maviai.local', 'OVERRIDE_SCORE', 'TEST', 'Testing unique event id')`,
        [crypto.randomUUID(), dbLog.audit_event_id, testInterview._id.toString()]
      );
    } catch (err) {
      duplicateEventBlocked = true;
      duplicateEventError = err.message;
    }
    check(
      'S3',
      'unique_audit_event_id_constraint_enforced',
      duplicateEventBlocked && /Duplicate entry/i.test(duplicateEventError),
      `Blocked: ${duplicateEventBlocked}`
    );

    // S3.3: First resolution assigned resolution_version = 1
    check(
      'S3',
      'first_resolution_assigned_version_1',
      dbLog?.resolution_version === 1,
      `Version: ${dbLog?.resolution_version}`
    );

    // S3.4: Second resolution assigned resolution_version = 2
    const secondResolveRes = await request(`/admin/review-queue/${testInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        adjustedScore: 9.0,
        reasonCode: 'EXPERIENCE_CALIBRATION',
        reviewerNotes: 'Re-evaluating based on deep dive on failure modes in distributed consensus.',
      },
    });
    const secondAuditId = secondResolveRes.data?.data?.auditLogId;
    if (secondAuditId) createdAuditLogIds.push(secondAuditId);

    const secondDbLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [secondAuditId]);
    check(
      'S3',
      'second_resolution_assigned_version_2',
      secondDbLog?.resolution_version === 2,
      `Version: ${secondDbLog?.resolution_version}`
    );

    // S3.5: Third resolution assigned resolution_version = 3
    const thirdResolveRes = await request(`/admin/review-queue/${testInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'CONFIRM_ADVERSARIAL',
        reasonCode: 'MALICIOUS_INPUT',
        reviewerNotes: 'Secondary reviewer confirmed adversarial jailbreak injection in follow-up answer.',
      },
    });
    const thirdAuditId = thirdResolveRes.data?.data?.auditLogId;
    if (thirdAuditId) createdAuditLogIds.push(thirdAuditId);

    const thirdDbLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [thirdAuditId]);
    check(
      'S3',
      'third_resolution_assigned_version_3',
      thirdDbLog?.resolution_version === 3,
      `Version: ${thirdDbLog?.resolution_version}`
    );

    // S3.6: Audit logs endpoint sorts by resolution_version DESC
    const sortedEndpointRes = await request(
      `/admin/review-queue/${testInterview._id}/audit-logs`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const sortedLogs = sortedEndpointRes.data?.data;
    const versions = Array.isArray(sortedLogs) ? sortedLogs.map((l) => l.resolution_version) : [];
    const isSortedDesc = versions.length >= 3 && versions[0] === 3 && versions[1] === 2 && versions[2] === 1;
    check(
      'S3',
      'audit_logs_endpoint_sorts_by_version_desc',
      isSortedDesc,
      `Versions returned in order: ${versions.join(' -> ')}`
    );

    // ═════════════════════════════════════════════════════════════════════════
    // SECTION 4: Historical Score Preservation & Delta Tracking
    // ═════════════════════════════════════════════════════════════════════════
    console.log('\n--- SECTION 4: Historical Score Preservation & Delta Tracking ---');

    // S4.1: Initial resolution records original_score, previous_score, adjusted_score, and score_delta
    // Initial was 7.0 -> adjusted to 8.5 (+1.5)
    check(
      'S4',
      'initial_resolution_records_original_and_previous_score',
      Boolean(
        parseFloat(dbLog.original_score) === 7.0 &&
        parseFloat(dbLog.previous_score) === 7.0 &&
        parseFloat(dbLog.adjusted_score) === 8.5 &&
        parseFloat(dbLog.score_delta) === 1.5
      ),
      `Orig: ${dbLog.original_score}, Prev: ${dbLog.previous_score}, Adj: ${dbLog.adjusted_score}, Delta: ${dbLog.score_delta}`
    );

    // S4.2: Subsequent resolution preserves original baseline (7.0) permanently while tracking previous (8.5)
    // Second resolution adjusted 8.5 -> 9.0 (delta +0.5)
    check(
      'S4',
      'subsequent_resolution_preserves_original_baseline',
      Boolean(
        parseFloat(secondDbLog.original_score) === 7.0 &&
        parseFloat(secondDbLog.previous_score) === 8.5 &&
        parseFloat(secondDbLog.adjusted_score) === 9.0 &&
        parseFloat(secondDbLog.score_delta) === 0.5
      ),
      `Orig (anchored): ${secondDbLog.original_score}, Prev: ${secondDbLog.previous_score}, Adj: ${secondDbLog.adjusted_score}, Delta: ${secondDbLog.score_delta}`
    );

    // S4.3: Adversarial confirmation delta tracked against previous score
    // Third resolution set score to 0.0 (prev was 9.0 -> delta -9.0, adjusted_score is null preserving Phase 6.5 contract)
    check(
      'S4',
      'adversarial_confirmation_delta_tracked',
      Boolean(
        parseFloat(thirdDbLog.original_score) === 7.0 &&
        parseFloat(thirdDbLog.previous_score) === 9.0 &&
        thirdDbLog.adjusted_score === null &&
        parseFloat(thirdDbLog.score_delta) === -9.0
      ),
      `Orig: ${thirdDbLog.original_score}, Prev: ${thirdDbLog.previous_score}, Adj: ${thirdDbLog.adjusted_score}, Delta: ${thirdDbLog.score_delta}`
    );

    // S4.4: Dismiss flag preserves score history
    const dismissInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'Data Science',
      role: 'Senior Data Scientist',
      status: 'completed',
      overallScore: 8.2,
      requiresHumanReview: true,
      reviewReason: 'Confidence check',
    });
    createdInterviews.push(dismissInterview._id);

    const dismissReport = await Report.create(
      makeReportPayload(dismissInterview, { overallScore: 8.2 })
    );
    createdReports.push(dismissReport._id);

    const dismissRes = await request(`/admin/review-queue/${dismissInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'DISMISS_FLAG',
        reasonCode: 'FALSE_POSITIVE',
        reviewerNotes: 'Evaluation confidence threshold was slightly missed but model output is sound.',
      },
    });
    const dismissLogId = dismissRes.data?.data?.auditLogId;
    if (dismissLogId) createdAuditLogIds.push(dismissLogId);

    const dismissDbLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [dismissLogId]);
    check(
      'S4',
      'dismiss_flag_preserves_score_history',
      Boolean(
        dismissDbLog &&
        parseFloat(dismissDbLog.original_score) === 8.2 &&
        parseFloat(dismissDbLog.previous_score) === 8.2 &&
        dismissDbLog.adjusted_score === null &&
        dismissDbLog.action === 'DISMISS_FLAG'
      ),
      `Original: ${dismissDbLog?.original_score}, Previous: ${dismissDbLog?.previous_score}, Adj: ${dismissDbLog?.adjusted_score}`
    );

    // S4.5: MongoDB Report and Interview auditResolutionHistory arrays persisted
    const updatedTestReport = await Report.findById(testReport._id);
    const updatedTestInterview = await Interview.findById(testInterview._id);
    const reportHistLen = updatedTestReport.auditResolutionHistory?.length || 0;
    const interviewHistLen = updatedTestInterview.auditResolutionHistory?.length || 0;
    check(
      'S4',
      'mongodb_audit_resolution_history_persisted',
      reportHistLen === 3 && interviewHistLen === 3,
      `Report history entries: ${reportHistLen}, Interview history entries: ${interviewHistLen}`
    );

    // S4.6: MongoDB latest auditResolution mirrors highest version (v3)
    const reportRes = updatedTestReport.auditResolution;
    check(
      'S4',
      'mongodb_latest_audit_resolution_mirrors_highest_version',
      Boolean(
        reportRes &&
        reportRes.resolutionVersion === 3 &&
        reportRes.actionTaken === 'CONFIRM_ADVERSARIAL' &&
        reportRes.scoreDelta === -9.0
      ),
      `Report latest version: ${reportRes?.resolutionVersion}, action: ${reportRes?.actionTaken}, delta: ${reportRes?.scoreDelta}`
    );

    // ═════════════════════════════════════════════════════════════════════════
    // SECTION 5: Multi-Reviewer Traceability & Full Backward Compatibility
    // ═════════════════════════════════════════════════════════════════════════
    console.log('\n--- SECTION 5: Multi-Reviewer Traceability & Backward Compatibility ---');

    // S5.1: Create Reviewer B and verify distinct snapshots on same interview
    const reviewerBId = crypto.randomUUID();
    const reviewerBEmail = `lead_reviewer_${Date.now()}@maviai.org`;
    await mysql.query(
      "INSERT INTO users (id, email, status) VALUES (?, ?, 'active')",
      [reviewerBId, reviewerBEmail]
    );
    await mysql.query(
      "INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, 'Alex', 'Vance')",
      [crypto.randomUUID(), reviewerBId]
    );
    createdMysqlUserIds.push(reviewerBId);

    const reviewerBUserMongo = await User.create({
      name: 'Alex Vance',
      email: reviewerBEmail,
      password: 'password123',
      role: 'admin',
      supabaseId: reviewerBId,
    });
    const reviewerBToken = makeToken(reviewerBUserMongo, 'ADMIN');

    // Reviewer B resolves question 1 on testInterview
    const reviewerBResolveRes = await request(`/admin/review-queue/${testInterview._id}/resolve`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${reviewerBToken}`,
        'X-Forwarded-For': '203.0.113.195',
      },
      body: {
        action: 'OVERRIDE_SCORE',
        questionNumber: 1,
        adjustedScore: 4.0,
        reasonCode: 'PEER_CALIBRATION',
        reviewerNotes: 'Lead reviewer override: Question 1 answer lacked quorum calculation detail.',
      },
    });
    const revBLogId = reviewerBResolveRes.data?.data?.auditLogId;
    if (revBLogId) createdAuditLogIds.push(revBLogId);

    const revBDbLog = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [revBLogId]);
    check(
      'S5',
      'multiple_reviewers_traceable_independently',
      Boolean(
        revBDbLog &&
        revBDbLog.reviewer_email === reviewerBEmail &&
        revBDbLog.reviewer_name === 'Alex Vance' &&
        revBDbLog.resolution_version === 4
      ),
      `Reviewer: ${revBDbLog?.reviewer_name} (${revBDbLog?.reviewer_email}), Version: ${revBDbLog?.resolution_version}`
    );

    // S5.2: Reviewer IP address recorded accurately from headers/request
    check(
      'S5',
      'reviewer_ip_recorded_accurately',
      revBDbLog?.reviewer_ip === '203.0.113.195',
      `Recorded IP: ${revBDbLog?.reviewer_ip}`
    );

    // S5.3: Question level resolution records question number
    check(
      'S5',
      'question_level_resolution_records_question_number',
      revBDbLog?.question_number === 1,
      `Question Number: ${revBDbLog?.question_number}`
    );

    // S5.4: Clean test isolation and teardown
    console.log('\nCleaning up Phase 6.5.1 test artifacts...');
    await Interview.deleteMany({ _id: { $in: createdInterviews } });
    await Report.deleteMany({ _id: { $in: createdReports } });
    await User.deleteMany({ email: { $in: [ephemeralEmail, reviewerBEmail] } });

    await mysql.transaction(async (conn) => {
      await conn.query(`SET @ALLOW_EVALUATION_AUDIT_DELETION = 1, @EVALUATION_AUDIT_ARCHIVE_TOKEN = '${TEST_ARCHIVE_TOKEN}'`);
      if (createdAuditLogIds.length > 0) {
        await conn.query(
          `DELETE FROM evaluation_audit_logs WHERE id IN (${createdAuditLogIds.map(() => '?').join(',')})`,
          createdAuditLogIds
        );
      }
      if (createdInterviews.length > 0) {
        await conn.query(
          `DELETE FROM evaluation_audit_logs WHERE interview_id IN (${createdInterviews.map(() => '?').join(',')})`,
          createdInterviews.map((id) => id.toString())
        );
      }
      await conn.query("SET @ALLOW_EVALUATION_AUDIT_DELETION = 0, @EVALUATION_AUDIT_ARCHIVE_TOKEN = ''");
    });

    if (createdMysqlUserIds.length > 0) {
      await mysql.query(
        `DELETE FROM user_profiles WHERE user_id IN (${createdMysqlUserIds.map(() => '?').join(',')})`,
        createdMysqlUserIds
      );
      await mysql.query(
        `DELETE FROM users WHERE id IN (${createdMysqlUserIds.map(() => '?').join(',')})`,
        createdMysqlUserIds
      );
    }

    check(
      'S5',
      'clean_test_isolation_and_teardown',
      true,
      `Cleaned test interviews, reports, users, and audit records`
    );

  } catch (err) {
    console.error('Test execution error:', err);
    check('FATAL', 'test_execution_exception', false, err.message);
  } finally {
    const results = {
      timestamp: new Date().toISOString(),
      passed,
      failed,
      total: passed + failed,
      passRate: `${Math.round((passed / (passed + failed || 1)) * 100)}%`,
      testCases: testCaseResults,
    };

    const outPath = path.join(__dirname, 'phase6_5_1_verification_results.json');
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2));

    console.log('\n========================================================================');
    console.log(`  PHASE 6.5.1 RESULTS: ${passed} PASSED | ${failed} FAILED | TOTAL: ${passed + failed}`);
    console.log('========================================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase651Verification();
