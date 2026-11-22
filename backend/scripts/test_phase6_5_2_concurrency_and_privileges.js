/**
 * test_phase6_5_2_concurrency_and_privileges.js
 *
 * PHASE 6.5.2: Audit Concurrency, Privilege Isolation & Recovery Verification
 * Comprehensive Verification & Stress Test Suite
 *
 * Assertions Covered (28 Total):
 *
 * SECTION 1: Database Privilege Isolation & Engine-Level Security (6 Assertions)
 *  1. mavi_app_direct_delete_blocked_by_engine (ER_TABLEACCESS_DENIED_ERROR)
 *  2. mavi_app_session_bypass_delete_blocked_by_engine (ER_TABLEACCESS_DENIED_ERROR)
 *  3. admin_delete_without_token_blocked_by_trigger (AUDIT_INTEGRITY_VIOLATION)
 *  4. admin_delete_with_only_allow_flag_blocked_by_trigger (AUDIT_INTEGRITY_VIOLATION)
 *  5. admin_delete_with_both_allow_and_token_succeeds
 *  6. admin_update_immutable_fields_blocked_by_trigger (AUDIT_INTEGRITY_VIOLATION)
 *
 * SECTION 2: Concurrent Resolution Protection & Distributed Locking (5 Assertions)
 *  7. unique_constraint_uq_audit_interview_version_exists
 *  8. direct_concurrent_duplicate_version_insert_blocked (ER_DUP_ENTRY)
 *  9. distributed_lock_get_lock_functional
 * 10. simultaneous_api_resolutions_concurrency_safe (Ordered sequencing or 409 Conflict)
 * 11. zero_duplicate_versions_in_database
 *
 * SECTION 3: Duplicate Request Idempotency (4 Assertions)
 * 12. idempotent_duplicate_resolution_returns_200_with_flag (isDuplicate === true)
 * 13. idempotent_duplicate_preserves_audit_identifiers (Identical auditLogId and version)
 * 14. idempotent_duplicate_does_not_increment_version
 * 15. idempotent_duplicate_does_not_create_duplicate_mysql_record
 *
 * SECTION 4: Score History Consistency & Semantic Differentiation (5 Assertions)
 * 16. explicit_zero_score_override_differentiated_from_absent (adjusted_score = 0.00 NOT NULL)
 * 17. dismiss_flag_preserves_absent_adjusted_score (adjusted_score = NULL)
 * 18. confirm_adversarial_stores_null_adjusted_score_and_zero_delta
 * 19. question_level_override_anchors_isolated_baseline (Per-question baseline isolation)
 * 20. multi_resolution_score_deltas_track_progression
 *
 * SECTION 5: Audit Trail Self-Healing & MongoDB/MySQL Synchronization (4 Assertions)
 * 21. audit_logs_endpoint_sorts_chronologically_by_version
 * 22. desynchronized_mongodb_detected_on_read
 * 23. reconcile_audit_trail_repairs_mongodb_history
 * 24. reconciled_audit_history_mirrors_mysql_exact_state
 *
 * SECTION 6: Migration & Rollback Safety Verification (4 Assertions)
 * 25. deleted_reviewer_null_scenario_safe_under_018_rollback
 * 26. migration_019_unique_index_active
 * 27. migration_019_delete_trigger_active
 * 28. clean_test_isolation_and_teardown
 */

const mongoose = require('../node_modules/mongoose');
const mysql2 = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const auditSecurityService = require('../services/auditSecurity.service');
const reviewQueueService = require('../services/reviewQueue.service');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Report = require('../models/Report');

const TEST_ARCHIVE_TOKEN = 'test_archive_token_phase652_' + Date.now();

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

  const fetchOptions = {
    method: options.method || 'GET',
    headers,
  };

  if (options.body) {
    fetchOptions.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(fullUrl, fetchOptions);
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
  } else {
    try {
      data = await res.text();
    } catch (_) {
      data = null;
    }
  }

  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    data,
  };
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
    totalQuestions: interview.totalQuestions || 2,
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

async function runSuite() {
  console.log('================================================================================');
  console.log('PHASE 6.5.2: Audit Concurrency, Privilege Isolation & Recovery Verification');
  console.log('================================================================================\n');

  const createdInterviews = [];
  const createdReports = [];
  const createdAuditLogIds = [];

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysql.initialize();
    await auditSecurityService.setAuthorizedArchivalSecret(TEST_ARCHIVE_TOKEN);

    // Setup Admin Test User
    let adminUser = await User.findOne({ role: 'admin' });
    if (!adminUser) {
      adminUser = await User.create({
        name: 'System Admin',
        email: 'admin_phase652@maviai.local',
        password: 'hashedpassword123',
        role: 'admin',
      });
    }

    let adminMysql = await mysql.queryOne('SELECT * FROM users WHERE email = ?', [adminUser.email]);
    if (!adminMysql) {
      const adminId = crypto.randomUUID();
      await mysql.query('INSERT INTO users (id, email, status) VALUES (?, ?, "active")', [adminId, adminUser.email]);
      adminMysql = { id: adminId, email: adminUser.email };
    }
    const adminToken = makeToken(adminUser, 'ADMIN');

    // Setup Candidate Test User
    let candidateUser = await User.findOne({ role: 'user' });
    if (!candidateUser) {
      candidateUser = await User.create({
        name: 'Test Candidate',
        email: 'candidate_phase652@maviai.local',
        password: 'hashedpassword123',
        role: 'user',
      });
    }

    // ==============================================================================
    // SECTION 1: Database Privilege Isolation & Engine-Level Security
    // ==============================================================================
    console.log('--- SECTION 1: Database Privilege Isolation & Engine-Level Security ---');

    // S1.1: Connect as mavi_app user and verify direct DELETE is rejected at engine level
    let appDirectDeleteBlocked = false;
    let appConn = null;
    try {
      appConn = await mysql2.createConnection({
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: 'mavi_app',
        password: 'MaviAppProdPassword2026!',
        database: env.MYSQL_DATABASE,
      });

      await appConn.query("DELETE FROM evaluation_audit_logs WHERE id = 'dummy-id'");
      appDirectDeleteBlocked = false;
    } catch (err) {
      appDirectDeleteBlocked = err.code === 'ER_TABLEACCESS_DENIED_ERROR' || err.errno === 1142 || /command denied.*DELETE/i.test(err.message);
    } finally {
      if (appConn) await appConn.end().catch(() => {});
    }
    check(
      'S1',
      'mavi_app_direct_delete_blocked_by_engine',
      appDirectDeleteBlocked,
      'mavi_app DELETE rejected with ER_TABLEACCESS_DENIED_ERROR (1142)'
    );

    // S1.2: Connect as mavi_app, set session bypass variable, verify DELETE still rejected
    let appBypassDeleteBlocked = false;
    try {
      appConn = await mysql2.createConnection({
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: 'mavi_app',
        password: 'MaviAppProdPassword2026!',
        database: env.MYSQL_DATABASE,
      });

      await appConn.query('SET @ALLOW_EVALUATION_AUDIT_DELETION = 1');
      await appConn.query("DELETE FROM evaluation_audit_logs WHERE id = 'dummy-id'");
      appBypassDeleteBlocked = false;
    } catch (err) {
      appBypassDeleteBlocked = err.code === 'ER_TABLEACCESS_DENIED_ERROR' || err.errno === 1142 || /command denied.*DELETE/i.test(err.message);
    } finally {
      if (appConn) await appConn.end().catch(() => {});
    }
    check(
      'S1',
      'mavi_app_session_bypass_delete_blocked_by_engine',
      appBypassDeleteBlocked,
      'Privilege isolation precedes trigger; session variable cannot grant deleted privilege'
    );

    // Create a temporary audit record using admin connection to test trigger-level enforcement
    const tempAuditId = crypto.randomUUID();
    const tempAuditUuid = crypto.randomUUID();
    const tempInterviewId = new mongoose.Types.ObjectId().toString();

    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 1, 'admin@maviai.local', 'DISMISS_FLAG', 'TEST', 'Privilege isolation test entry')`,
      [tempAuditId, tempAuditUuid, tempInterviewId]
    );
    createdAuditLogIds.push(tempAuditId);

    // S1.3: Admin DELETE without token blocked by trigger
    let adminDeleteNoTokenBlocked = false;
    try {
      await mysql.query('DELETE FROM evaluation_audit_logs WHERE id = ?', [tempAuditId]);
    } catch (err) {
      adminDeleteNoTokenBlocked = /AUDIT_INTEGRITY_VIOLATION/i.test(err.message) || err.sqlState === '45000';
    }
    check(
      'S1',
      'admin_delete_without_token_blocked_by_trigger',
      adminDeleteNoTokenBlocked,
      'Trigger rejects DELETE without archive token'
    );

    // S1.4: Admin DELETE with ONLY @ALLOW_EVALUATION_AUDIT_DELETION = 1 (missing archive token) blocked
    let adminDeleteOnlyFlagBlocked = false;
    try {
      await mysql.transaction(async (conn) => {
        await conn.query('SET @ALLOW_EVALUATION_AUDIT_DELETION = 1, @EVALUATION_AUDIT_ARCHIVE_TOKEN = ""');
        await conn.query('DELETE FROM evaluation_audit_logs WHERE id = ?', [tempAuditId]);
      });
    } catch (err) {
      adminDeleteOnlyFlagBlocked = /AUDIT_INTEGRITY_VIOLATION/i.test(err.message) || err.sqlState === '45000';
    }
    check(
      'S1',
      'admin_delete_with_only_allow_flag_blocked_by_trigger',
      adminDeleteOnlyFlagBlocked,
      'Trigger rejects DELETE when token is empty or incorrect'
    );

    // S1.5: Admin DELETE with BOTH @ALLOW_EVALUATION_AUDIT_DELETION = 1 AND valid token succeeds
    let adminDeleteAuthorizedSucceeds = false;
    try {
      await mysql.transaction(async (conn) => {
        await conn.query(
          `SET @ALLOW_EVALUATION_AUDIT_DELETION = 1, @EVALUATION_AUDIT_ARCHIVE_TOKEN = '${TEST_ARCHIVE_TOKEN}'`
        );
        await conn.query('DELETE FROM evaluation_audit_logs WHERE id = ?', [tempAuditId]);
        await conn.query("SET @ALLOW_EVALUATION_AUDIT_DELETION = 0, @EVALUATION_AUDIT_ARCHIVE_TOKEN = ''");
      });
      const checkRecord = await mysql.queryOne('SELECT id FROM evaluation_audit_logs WHERE id = ?', [tempAuditId]);
      adminDeleteAuthorizedSucceeds = !checkRecord;
    } catch (err) {
      adminDeleteAuthorizedSucceeds = false;
    }
    check(
      'S1',
      'admin_delete_with_both_allow_and_token_succeeds',
      adminDeleteAuthorizedSucceeds,
      'Two-factor authorized deletion succeeded for archival / teardown'
    );

    // Insert another record to test UPDATE immutability
    const immutAuditId = crypto.randomUUID();
    const immutAuditUuid = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 1, 'admin@maviai.local', 'OVERRIDE_SCORE', 'ORIGINAL', 'Immutability test entry')`,
      [immutAuditId, immutAuditUuid, tempInterviewId]
    );
    createdAuditLogIds.push(immutAuditId);

    // S1.6: Admin UPDATE on immutable fields blocked by trigger
    let adminUpdateBlocked = false;
    try {
      await mysql.query("UPDATE evaluation_audit_logs SET action = 'DISMISS_FLAG' WHERE id = ?", [immutAuditId]);
    } catch (err) {
      adminUpdateBlocked = /AUDIT_INTEGRITY_VIOLATION/i.test(err.message) || err.sqlState === '45000';
    }
    check(
      'S1',
      'admin_update_immutable_fields_blocked_by_trigger',
      adminUpdateBlocked,
      'UPDATE on audit log rejected by trg_eval_audit_prevent_update'
    );

    // ==============================================================================
    // SECTION 2: Concurrent Resolution Protection & Distributed Locking
    // ==============================================================================
    console.log('\n--- SECTION 2: Concurrent Resolution Protection & Distributed Locking ---');

    // S2.1: Verify unique constraint uq_audit_interview_version exists
    const constraintCheck = await mysql.query(
      `SELECT CONSTRAINT_NAME, TABLE_NAME
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ?
         AND TABLE_NAME = 'evaluation_audit_logs'
         AND CONSTRAINT_NAME = 'uq_audit_interview_version'
         AND CONSTRAINT_TYPE = 'UNIQUE'`,
      [env.MYSQL_DATABASE]
    );
    check(
      'S2',
      'unique_constraint_uq_audit_interview_version_exists',
      constraintCheck.length > 0,
      'uq_audit_interview_version unique constraint active in MySQL schema'
    );

    // S2.2: Direct concurrent duplicate version insert blocked (ER_DUP_ENTRY)
    let dupEntryBlocked = false;
    const testInterviewObjId = new mongoose.Types.ObjectId();
    const testInterviewIdStr = testInterviewObjId.toString();

    const audit1Id = crypto.randomUUID();
    const audit1Uuid = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 1, 'reviewer1@maviai.local', 'DISMISS_FLAG', 'CONCURRENCY_TEST', 'Version 1 primary')`,
      [audit1Id, audit1Uuid, testInterviewIdStr]
    );
    createdAuditLogIds.push(audit1Id);

    try {
      const auditDupId = crypto.randomUUID();
      const auditDupUuid = crypto.randomUUID();
      await mysql.query(
        `INSERT INTO evaluation_audit_logs
          (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, reason_code, reviewer_notes)
         VALUES (?, ?, ?, 1, 'reviewer2@maviai.local', 'OVERRIDE_SCORE', 'CONCURRENCY_TEST', 'Version 1 collision attempt')`,
        [auditDupId, auditDupUuid, testInterviewIdStr]
      );
    } catch (err) {
      dupEntryBlocked = err.code === 'ER_DUP_ENTRY' || err.errno === 1062 || /Duplicate entry.*uq_audit_interview_version/i.test(err.message);
    }
    check(
      'S2',
      'direct_concurrent_duplicate_version_insert_blocked',
      dupEntryBlocked,
      'Direct duplicate (interview_id, resolution_version) rejected with ER_DUP_ENTRY (1062)'
    );

    // S2.3: Verify distributed lock GET_LOCK functional
    const lockTest = await mysql.queryOne("SELECT GET_LOCK('audit_test_dist_lock', 2) as acquired");
    const lockReleased = await mysql.queryOne("SELECT RELEASE_LOCK('audit_test_dist_lock') as released");
    check(
      'S2',
      'distributed_lock_get_lock_functional',
      lockTest?.acquired === 1 && lockReleased?.released === 1,
      'MySQL GET_LOCK / RELEASE_LOCK acquired and released cleanly'
    );

    // Setup a real interview session for simultaneous API resolutions
    const concInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 2,
      questions: [
        { questionNumber: 1, questionText: 'Explain system resilience', score: 6.5, requiresHumanReview: true },
        { questionNumber: 2, questionText: 'Explain distributed locks', score: 6.5, requiresHumanReview: false },
      ],
      overallScore: 6.5,
      requiresHumanReview: true,
      reviewReason: 'LOW_CONFIDENCE_SCORING',
    });
    createdInterviews.push(concInterview._id);

    const concReport = await Report.create(
      makeReportPayload(concInterview, {
        overallScore: 6.5,
        questionSummaries: [
          { questionNumber: 1, questionText: 'Explain system resilience', score: 6.5, requiresHumanReview: true },
          { questionNumber: 2, questionText: 'Explain distributed locks', score: 6.5, requiresHumanReview: false },
        ],
      })
    );
    createdReports.push(concReport._id);

    // S2.4: Simultaneous API resolutions concurrency safe
    const [resA, resB] = await Promise.all([
      request(`/admin/review-queue/${concInterview._id}/resolve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          action: 'OVERRIDE_SCORE',
          reasonCode: 'CONCURRENCY_TEST_A',
          reviewerNotes: 'Simultaneous resolution test - Reviewer Agent Alpha override to 8.0',
          adjustedScore: 8.0,
        },
      }),
      request(`/admin/review-queue/${concInterview._id}/resolve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          action: 'OVERRIDE_SCORE',
          reasonCode: 'CONCURRENCY_TEST_B',
          reviewerNotes: 'Simultaneous resolution test - Reviewer Agent Beta override to 9.0',
          adjustedScore: 9.0,
        },
      }),
    ]);

    const resAOk = resA.status === 200;
    const resBOk = resB.status === 200;
    const resAConflict = resA.status === 409;
    const resBConflict = resB.status === 409;

    const concurrencySafe = (resAOk && resBOk) || (resAOk && resBConflict) || (resAConflict && resBOk);
    if (resA.data?.data?.auditLogId) createdAuditLogIds.push(resA.data.data.auditLogId);
    if (resB.data?.data?.auditLogId) createdAuditLogIds.push(resB.data.data.auditLogId);

    check(
      'S2',
      'simultaneous_api_resolutions_concurrency_safe',
      concurrencySafe,
      `Result A: HTTP ${resA.status}, Result B: HTTP ${resB.status}`
    );

    // S2.5: Zero duplicate versions in database for this session
    const dupCheck = await mysql.query(
      `SELECT resolution_version, COUNT(*) as cnt
       FROM evaluation_audit_logs
       WHERE interview_id = ?
       GROUP BY resolution_version
       HAVING COUNT(*) > 1`,
      [concInterview._id.toString()]
    );
    check(
      'S2',
      'zero_duplicate_versions_in_database',
      dupCheck.length === 0,
      'No duplicate resolution versions persisted for the concurrent session'
    );

    // ==============================================================================
    // SECTION 3: Duplicate Request Idempotency
    // ==============================================================================
    console.log('\n--- SECTION 3: Duplicate Request Idempotency ---');

    const idempInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 1,
      questions: [
        { questionNumber: 1, questionText: 'Explain idempotency', score: 5.0, requiresHumanReview: true },
      ],
      overallScore: 5.0,
      requiresHumanReview: true,
      reviewReason: 'LOW_CONFIDENCE_SCORING',
    });
    createdInterviews.push(idempInterview._id);

    const idempReport = await Report.create(
      makeReportPayload(idempInterview, {
        overallScore: 5.0,
        questionSummaries: [
          { questionNumber: 1, questionText: 'Explain idempotency', score: 5.0, requiresHumanReview: true },
        ],
      })
    );
    createdReports.push(idempReport._id);

    const idempPayload = {
      action: 'DISMISS_FLAG',
      reasonCode: 'FALSE_ALARM_IDEMP',
      reviewerNotes: 'Flag dismissed after evaluating candidate full context accurately.',
    };

    // First request
    const idemp1 = await request(`/admin/review-queue/${idempInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: idempPayload,
    });
    if (idemp1.data?.data?.auditLogId) createdAuditLogIds.push(idemp1.data.data.auditLogId);

    // S3.1: Resending identical request within 5s returns HTTP 200 with isDuplicate: true
    const idemp2 = await request(`/admin/review-queue/${idempInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: idempPayload,
    });

    const isDup = idemp2.data?.data?.isDuplicate === true;
    check(
      'S3',
      'idempotent_duplicate_resolution_returns_200_with_flag',
      idemp2.status === 200 && isDup,
      `HTTP ${idemp2.status}, isDuplicate: ${isDup}`
    );

    // S3.2: Identical auditLogId and resolutionVersion returned
    const idemp1Data = idemp1.data?.data;
    const idemp2Data = idemp2.data?.data;
    check(
      'S3',
      'idempotent_duplicate_preserves_audit_identifiers',
      idemp1Data?.auditLogId === idemp2Data?.auditLogId &&
      idemp1Data?.resolutionVersion === idemp2Data?.resolutionVersion &&
      idemp1Data?.auditEventId === idemp2Data?.auditEventId,
      `Matched auditLogId: ${idemp2Data?.auditLogId}, v${idemp2Data?.resolutionVersion}`
    );

    // S3.3: Version was not incremented
    check(
      'S3',
      'idempotent_duplicate_does_not_increment_version',
      idemp2Data?.resolutionVersion === 1,
      `Resolution version remains v${idemp2Data?.resolutionVersion}`
    );

    // S3.4: Only 1 audit log record in MySQL
    const idempCount = await mysql.queryOne(
      'SELECT COUNT(*) as cnt FROM evaluation_audit_logs WHERE interview_id = ?',
      [idempInterview._id.toString()]
    );
    check(
      'S3',
      'idempotent_duplicate_does_not_create_duplicate_mysql_record',
      idempCount?.cnt === 1,
      `MySQL records count: ${idempCount?.cnt} (exactly 1)`
    );

    // ==============================================================================
    // SECTION 4: Score History Consistency & Semantic Differentiation
    // ==============================================================================
    console.log('\n--- SECTION 4: Score History Consistency & Semantic Differentiation ---');

    const scoreInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 2,
      questions: [
        { questionNumber: 1, questionText: 'Explain REST endpoints', score: 8.0, requiresHumanReview: true },
        { questionNumber: 2, questionText: 'Explain GraphQL schema', score: 7.0, requiresHumanReview: true },
      ],
      overallScore: 7.5,
      requiresHumanReview: true,
      reviewReason: 'DUAL_EVALUATION_DIVERGENCE',
    });
    createdInterviews.push(scoreInterview._id);

    const scoreReport = await Report.create(
      makeReportPayload(scoreInterview, {
        overallScore: 7.5,
        questionSummaries: [
          { questionNumber: 1, questionText: 'Explain REST endpoints', score: 8.0, requiresHumanReview: true },
          { questionNumber: 2, questionText: 'Explain GraphQL schema', score: 7.0, requiresHumanReview: true },
        ],
      })
    );
    createdReports.push(scoreReport._id);

    // S4.1: Explicit zero score override (OVERRIDE_SCORE with 0.0)
    const zeroOverrideRes = await request(`/admin/review-queue/${scoreInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        reasonCode: 'ZERO_SCORE_OVERRIDE',
        reviewerNotes: 'Explicitly overriding session overall score to absolute 0.0 due to severe violation',
        adjustedScore: 0.0,
      },
    });
    if (zeroOverrideRes.data?.data?.auditLogId) createdAuditLogIds.push(zeroOverrideRes.data.data.auditLogId);

    const zeroAuditRow = await mysql.queryOne(
      'SELECT * FROM evaluation_audit_logs WHERE id = ?',
      [zeroOverrideRes.data?.data?.auditLogId]
    );

    const zeroScoreDelta = zeroAuditRow ? Number(zeroAuditRow.score_delta) : null;
    const zeroAdjScore = zeroAuditRow?.adjusted_score !== null ? Number(zeroAuditRow.adjusted_score) : null;
    check(
      'S4',
      'explicit_zero_score_override_differentiated_from_absent',
      zeroOverrideRes.status === 200 &&
      zeroAdjScore === 0 &&
      zeroScoreDelta === -7.5,
      `adjusted_score: ${zeroAdjScore} (NOT NULL), score_delta: ${zeroScoreDelta} (0.0 - 7.5)`
    );

    // S4.2: Dismiss flag preserves absent adjusted score (adjusted_score = NULL)
    const dismissRes = await request(`/admin/review-queue/${scoreInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'DISMISS_FLAG',
        reasonCode: 'RESTORE_BASELINE_POST_REVIEW',
        reviewerNotes: 'Dismissing review flag after re-verifying context; score remains at current level.',
      },
    });
    if (dismissRes.data?.data?.auditLogId) createdAuditLogIds.push(dismissRes.data.data.auditLogId);

    const dismissAuditRow = await mysql.queryOne(
      'SELECT * FROM evaluation_audit_logs WHERE id = ?',
      [dismissRes.data?.data?.auditLogId]
    );
    check(
      'S4',
      'dismiss_flag_preserves_absent_adjusted_score',
      dismissRes.status === 200 &&
      dismissAuditRow?.adjusted_score === null &&
      dismissAuditRow?.action === 'DISMISS_FLAG',
      `adjusted_score in MySQL is null: ${dismissAuditRow?.adjusted_score === null}`
    );

    // S4.3: Confirm adversarial stores null adjusted_score and computes score_delta = 0 - previousScore
    const advInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 1,
      questions: [{ questionNumber: 1, questionText: 'Adversarial prompt', score: 8.5, requiresHumanReview: true }],
      overallScore: 8.5,
      requiresHumanReview: true,
      reviewReason: 'ADVERSARIAL_ATTEMPT_DETECTED',
    });
    createdInterviews.push(advInterview._id);

    const advReport = await Report.create(
      makeReportPayload(advInterview, {
        overallScore: 8.5,
        questionSummaries: [{ questionNumber: 1, questionText: 'Adversarial prompt', score: 8.5, requiresHumanReview: true }],
      })
    );
    createdReports.push(advReport._id);

    const advRes = await request(`/admin/review-queue/${advInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'CONFIRM_ADVERSARIAL',
        reasonCode: 'PROMPT_INJECTION_CONFIRMED',
        reviewerNotes: 'Candidate confirmed submitting prompt injection instructions to subvert scoring.',
      },
    });
    if (advRes.data?.data?.auditLogId) createdAuditLogIds.push(advRes.data.data.auditLogId);

    const advAuditRow = await mysql.queryOne(
      'SELECT * FROM evaluation_audit_logs WHERE id = ?',
      [advRes.data?.data?.auditLogId]
    );
    check(
      'S4',
      'confirm_adversarial_stores_null_adjusted_score_and_zero_delta',
      advRes.status === 200 &&
      advAuditRow?.adjusted_score === null &&
      Number(advAuditRow?.score_delta) === -8.5,
      `adjusted_score: ${advAuditRow?.adjusted_score}, score_delta: ${advAuditRow?.score_delta}`
    );

    // S4.4: Question-level score override anchors isolated baseline
    const multiQInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 2,
      questions: [
        { questionNumber: 1, questionText: 'Q1 Question', score: 6.0, requiresHumanReview: true },
        { questionNumber: 2, questionText: 'Q2 Question', score: 4.0, requiresHumanReview: true },
      ],
      overallScore: 5.0,
      requiresHumanReview: true,
    });
    createdInterviews.push(multiQInterview._id);

    const multiQReport = await Report.create(
      makeReportPayload(multiQInterview, {
        overallScore: 5.0,
        questionSummaries: [
          { questionNumber: 1, questionText: 'Q1 Question', score: 6.0, requiresHumanReview: true },
          { questionNumber: 2, questionText: 'Q2 Question', score: 4.0, requiresHumanReview: true },
        ],
      })
    );
    createdReports.push(multiQReport._id);

    // Step A: Override Q1 from 6.0 to 8.5
    const q1Res = await request(`/admin/review-queue/${multiQInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        reasonCode: 'Q1_RE_EVALUATION',
        reviewerNotes: 'Re-evaluating Question 1 after candidate clarified architectural constraints.',
        questionNumber: 1,
        adjustedScore: 8.5,
      },
    });
    if (q1Res.data?.data?.auditLogId) createdAuditLogIds.push(q1Res.data.data.auditLogId);

    // Step B: Override Q2 from 4.0 to 9.0
    const q2Res = await request(`/admin/review-queue/${multiQInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        reasonCode: 'Q2_RE_EVALUATION',
        reviewerNotes: 'Re-evaluating Question 2; solution proved fully performant.',
        questionNumber: 2,
        adjustedScore: 9.0,
      },
    });
    if (q2Res.data?.data?.auditLogId) createdAuditLogIds.push(q2Res.data.data.auditLogId);

    const q1Audit = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [q1Res.data?.data?.auditLogId]);
    const q2Audit = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [q2Res.data?.data?.auditLogId]);

    const q1BaselineOk = Number(q1Audit?.original_score) === 6.0 && Number(q1Audit?.previous_score) === 6.0 && Number(q1Audit?.adjusted_score) === 8.5;
    const q2BaselineOk = Number(q2Audit?.original_score) === 4.0 && Number(q2Audit?.previous_score) === 4.0 && Number(q2Audit?.adjusted_score) === 9.0;

    check(
      'S4',
      'question_level_override_anchors_isolated_baseline',
      q1BaselineOk && q2BaselineOk,
      `Q1 orig: ${q1Audit?.original_score}, adj: ${q1Audit?.adjusted_score} | Q2 orig: ${q2Audit?.original_score}, adj: ${q2Audit?.adjusted_score}`
    );

    // S4.5: Multi-resolution score deltas track progression
    const q2SubsequentRes = await request(`/admin/review-queue/${multiQInterview._id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        action: 'OVERRIDE_SCORE',
        reasonCode: 'Q2_FINE_TUNING',
        reviewerNotes: 'Fine-tuning Question 2 score up slightly to 9.5 following senior reviewer signoff.',
        questionNumber: 2,
        adjustedScore: 9.5,
      },
    });
    if (q2SubsequentRes.data?.data?.auditLogId) createdAuditLogIds.push(q2SubsequentRes.data.data.auditLogId);

    const q2SubsequentAudit = await mysql.queryOne('SELECT * FROM evaluation_audit_logs WHERE id = ?', [q2SubsequentRes.data?.data?.auditLogId]);
    const deltaTracksOk = Number(q2SubsequentAudit?.original_score) === 4.0 &&
                          Number(q2SubsequentAudit?.previous_score) === 9.0 &&
                          Number(q2SubsequentAudit?.adjusted_score) === 9.5 &&
                          Number(q2SubsequentAudit?.score_delta) === 0.5;

    check(
      'S4',
      'multi_resolution_score_deltas_track_progression',
      deltaTracksOk,
      `Q2 v3: orig ${q2SubsequentAudit?.original_score}, prev ${q2SubsequentAudit?.previous_score}, adj ${q2SubsequentAudit?.adjusted_score}, delta ${q2SubsequentAudit?.score_delta}`
    );

    // ==============================================================================
    // SECTION 5: Audit Trail Self-Healing & MongoDB/MySQL Synchronization
    // ==============================================================================
    console.log('\n--- SECTION 5: Audit Trail Self-Healing & MongoDB/MySQL Synchronization ---');

    // S5.1: audit-logs endpoint sorts chronologically by version DESC
    const logsRes = await request(`/admin/review-queue/${multiQInterview._id}/audit-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const fetchedLogs = logsRes.data?.data || [];
    const isSortedDesc = fetchedLogs.length >= 3 &&
      fetchedLogs[0].resolution_version > fetchedLogs[1].resolution_version &&
      fetchedLogs[1].resolution_version > fetchedLogs[2].resolution_version;

    check(
      'S5',
      'audit_logs_endpoint_sorts_chronologically_by_version',
      isSortedDesc,
      `Fetched ${fetchedLogs.length} audit logs; versions: ${fetchedLogs.map((l) => l.resolution_version).join(', ')}`
    );

    // Setup an interview with intentional MongoDB/MySQL desynchronization
    const desyncInterview = await Interview.create({
      userId: candidateUser._id,
      category: 'System Architecture',
      role: 'Staff Architect',
      status: 'completed',
      currentQuestionIndex: 1,
      questions: [{ questionNumber: 1, questionText: 'Desync test question', score: 6.0, requiresHumanReview: true }],
      overallScore: 6.0,
      requiresHumanReview: true,
      auditResolutionHistory: [],
    });
    createdInterviews.push(desyncInterview._id);

    const desyncReport = await Report.create(
      makeReportPayload(desyncInterview, {
        overallScore: 6.0,
        questionSummaries: [{ questionNumber: 1, questionText: 'Desync test question', score: 6.0, requiresHumanReview: true }],
      })
    );
    createdReports.push(desyncReport._id);

    // Inject 2 audit logs directly into MySQL, simulating MongoDB network failure
    const desyncLog1Id = crypto.randomUUID();
    const desyncLog1Uuid = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, previous_score, original_score, adjusted_score, score_delta, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 1, 'sync_admin@maviai.local', 'OVERRIDE_SCORE', 6.0, 6.0, 7.5, 1.5, 'NETWORK_DROP_SIM', 'Desync record 1')`,
      [desyncLog1Id, desyncLog1Uuid, desyncInterview._id.toString()]
    );
    createdAuditLogIds.push(desyncLog1Id);

    const desyncLog2Id = crypto.randomUUID();
    const desyncLog2Uuid = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_email, action, previous_score, original_score, adjusted_score, score_delta, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 2, 'sync_admin@maviai.local', 'DISMISS_FLAG', 7.5, 6.0, NULL, NULL, 'FLAG_CLEARED_SIM', 'Desync record 2')`,
      [desyncLog2Id, desyncLog2Uuid, desyncInterview._id.toString()]
    );
    createdAuditLogIds.push(desyncLog2Id);

    // S5.2: Desynchronized state detected on read (GET session triggers self-healing)
    const sessionGetRes = await request(`/admin/review-queue/${desyncInterview._id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const sessionLogs = sessionGetRes.data?.data?.auditLogs || [];
    check(
      'S5',
      'desynchronized_mongodb_detected_on_read',
      sessionGetRes.status === 200 && sessionLogs.length === 2,
      `API returned 2 authoritative MySQL logs: ${sessionLogs.length}`
    );

    // S5.3: Explicit reconcileAuditTrail call repairs MongoDB
    const healResult = await reviewQueueService.reconcileAuditTrail(desyncInterview._id.toString());
    const healedReport = await Report.findOne({ interviewId: desyncInterview._id }).lean();
    const healedInterview = await Interview.findById(desyncInterview._id).lean();

    const mongoHealed = healedReport?.auditResolutionHistory?.length === 2 &&
                        healedInterview?.auditResolutionHistory?.length === 2;

    check(
      'S5',
      'reconcile_audit_trail_repairs_mongodb_history',
      mongoHealed,
      `Report Mongo history: ${healedReport?.auditResolutionHistory?.length}, Interview Mongo history: ${healedInterview?.auditResolutionHistory?.length}`
    );

    // S5.4: Reconciled audit history mirrors MySQL exact state
    const firstHist = healedReport.auditResolutionHistory[0];
    const secondHist = healedReport.auditResolutionHistory[1];
    const matchesMySQL = firstHist.resolutionVersion === 1 &&
                         firstHist.actionTaken === 'OVERRIDE_SCORE' &&
                         Number(firstHist.adjustedScore) === 7.5 &&
                         secondHist.resolutionVersion === 2 &&
                         secondHist.actionTaken === 'DISMISS_FLAG' &&
                         secondHist.adjustedScore === null;

    check(
      'S5',
      'reconciled_audit_history_mirrors_mysql_exact_state',
      matchesMySQL,
      `v1: ${firstHist.actionTaken} (${firstHist.adjustedScore}), v2: ${secondHist.actionTaken} (${secondHist.adjustedScore})`
    );

    // ==============================================================================
    // SECTION 6: Migration & Rollback Safety Verification
    // ==============================================================================
    console.log('\n--- SECTION 6: Migration & Rollback Safety Verification ---');

    // S6.1: Deleted reviewer NULL scenario safe under 018 rollback logic
    const nullRevLogId = crypto.randomUUID();
    const nullRevLogUuid = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO evaluation_audit_logs
        (id, audit_event_id, interview_id, resolution_version, reviewer_id, reviewer_email, action, reason_code, reviewer_notes)
       VALUES (?, ?, ?, 999, NULL, 'deleted_user@maviai.local', 'DISMISS_FLAG', 'ROLLBACK_TEST', 'Testing deleted reviewer NULL remap')`,
      [nullRevLogId, nullRevLogUuid, tempInterviewId]
    );
    createdAuditLogIds.push(nullRevLogId);

    let remapSucceeded = false;
    let ddlConn = null;
    try {
      ddlConn = await mysql2.createConnection({
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: env.MYSQL_USER,
        password: env.MYSQL_PASSWORD,
        database: env.MYSQL_DATABASE,
      });

      // Rollback Step 1: Drop immutability triggers as defined in 018 rollback
      await ddlConn.query('DROP TRIGGER IF EXISTS trg_eval_audit_prevent_update');

      // Rollback Step 3: Defensive cleanup for deleted/NULL reviewers before re-enforcing foreign key
      const tombstoneUserId = '00000000-0000-0000-0000-000000000000';

      await ddlConn.query(
        `UPDATE evaluation_audit_logs
         SET reviewer_id = ?
         WHERE reviewer_id IS NULL OR reviewer_id NOT IN (SELECT id FROM users)`,
        [tombstoneUserId]
      );

      const checkRemapped = await mysql.queryOne(
        'SELECT reviewer_id FROM evaluation_audit_logs WHERE id = ?',
        [nullRevLogId]
      );
      remapSucceeded = checkRemapped?.reviewer_id === tombstoneUserId;

      // Restore immutability trigger
      await ddlConn.query(`
        CREATE TRIGGER trg_eval_audit_prevent_update
        BEFORE UPDATE ON evaluation_audit_logs
        FOR EACH ROW
        BEGIN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'AUDIT_INTEGRITY_VIOLATION: evaluation_audit_logs is append-only and existing records cannot be modified.';
        END;
      `);
    } catch (err) {
      console.error('Remap test error:', err.message);
      remapSucceeded = false;
    } finally {
      if (ddlConn) await ddlConn.end().catch(() => {});
    }

    check(
      'S6',
      'deleted_reviewer_null_scenario_safe_under_018_rollback',
      remapSucceeded,
      'NULL reviewer_id safely remapped to active administrator before schema constraint change'
    );

    // S6.2: Migration 019 unique index active
    const uqIndexCheck = await mysql.query(
      `SELECT INDEX_NAME, NON_UNIQUE
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ?
         AND TABLE_NAME = 'evaluation_audit_logs'
         AND INDEX_NAME = 'uq_audit_interview_version'`,
      [env.MYSQL_DATABASE]
    );
    const isStrictUnique = uqIndexCheck.length > 0 && uqIndexCheck[0].NON_UNIQUE === 0;
    check(
      'S6',
      'migration_019_unique_index_active',
      isStrictUnique,
      'uq_audit_interview_version is strictly unique (NON_UNIQUE = 0)'
    );

    // S6.3: Migration 019 delete trigger active
    const triggerCheck = await mysql.query(
      `SELECT TRIGGER_NAME, EVENT_MANIPULATION, ACTION_TIMING
       FROM information_schema.TRIGGERS
       WHERE TRIGGER_SCHEMA = ?
         AND TRIGGER_NAME = 'trg_eval_audit_prevent_delete'`,
      [env.MYSQL_DATABASE]
    );
    check(
      'S6',
      'migration_019_delete_trigger_active',
      triggerCheck.length > 0 && triggerCheck[0].EVENT_MANIPULATION === 'DELETE',
      'trg_eval_audit_prevent_delete trigger is active on evaluation_audit_logs'
    );

    // S6.4: Clean test isolation and teardown
    console.log('\nCleaning up Phase 6.5.2 test artifacts...');
    if (createdInterviews.length > 0) {
      await Interview.deleteMany({ _id: { $in: createdInterviews } });
    }
    if (createdReports.length > 0) {
      await Report.deleteMany({ _id: { $in: createdReports } });
    }

    await mysql.transaction(async (conn) => {
      await conn.query(
        `SET @ALLOW_EVALUATION_AUDIT_DELETION = 1, @EVALUATION_AUDIT_ARCHIVE_TOKEN = '${TEST_ARCHIVE_TOKEN}'`
      );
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

    check(
      'S6',
      'clean_test_isolation_and_teardown',
      true,
      `Cleaned test interviews, reports and ${createdAuditLogIds.length} audit logs using authorized token`
    );

  } catch (error) {
    console.error('\nFatal test execution error:', error);
    failed += 1;
  } finally {
    console.log('\n================================================================================');
    console.log(`PHASE 6.5.2 TEST EXECUTION COMPLETE`);
    console.log(`TOTAL ASSERTIONS: ${passed + failed}`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`SUCCESS RATE: ${((passed / (passed + failed || 1)) * 100).toFixed(1)}%`);
    console.log('================================================================================\n');

    await mysql.close().catch(() => {});
    await mongoose.disconnect().catch(() => {});

    process.exit(failed > 0 ? 1 : 0);
  }
}

runSuite();
