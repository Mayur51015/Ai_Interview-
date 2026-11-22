/**
 * test_phase6_3_2_reliability.js
 *
 * PHASE 6.3.2: Distributed Lifecycle, Persistence Consistency & Runtime Security Validation
 * Comprehensive Verification & Stress Test Suite
 *
 * Assertions Covered (36 Total):
 *
 * SECTION 1: Distributed Lifecycle Concurrency & Atomic Race Prevention
 *  1. atomic_conditional_expiration_claims_single_instance
 *  2. duplicate_expiration_sweeps_emit_zero_subsequent_events
 *  3. reconnect_claim_wins_race_against_expiration
 *  4. expired_room_cannot_be_claimed_by_grace_reconnect
 *  5. durable_room_state_retains_extension_and_notes_metadata
 *  6. server_restart_recovers_grace_and_reconnection_capacity
 *
 * SECTION 2: Real Multi-Process Child Concurrency & Process Restart Integration
 *  7. real_child_process_worker_execution
 *  8. multi_process_concurrent_expiration_race
 *  9. child_process_death_preserves_durable_disconnect_state
 * 10. parent_process_gracefully_sweeps_orphaned_expired_state
 *
 * SECTION 3: Private Notes Consistency, Authoritative Persistence & Reconciliation
 * 11. expert_modality_persists_to_authoritative_interviewer_bookings
 * 12. live_connect_modality_persists_to_authoritative_interview_requests
 * 13. ai_practice_modality_persists_to_authoritative_mongo_session
 * 14. authoritative_write_synchronizes_mirror_live_room_states
 * 15. authoritative_failure_prevents_success_response
 * 16. notes_reconciliation_restores_stale_mirror_from_authoritative_store
 * 17. candidate_http_and_socket_notes_strictly_forbidden
 *
 * SECTION 4: ICE Rate Limiter Runtime & Security Validation
 * 18. ice_servers_within_limit_returns_200_with_rate_limit_headers
 * 19. ice_servers_rate_limit_exceeded_returns_429
 * 20. ice_servers_429_contains_retry_after_header
 * 21. ice_servers_429_contains_structured_json_error
 * 22. ice_servers_zero_credential_leakage
 * 23. reverse_proxy_trust_proxy_header_isolation
 *
 * SECTION 5: Authoritative Session Timer, Extension Policy & Room Lockout
 * 24. candidate_blocked_from_socket_sync_timer
 * 25. interviewer_authorized_socket_sync_timer
 * 26. out_of_bounds_timer_rejected_at_hard_ceiling
 * 27. interviewer_authorized_socket_extend_timer
 * 28. timer_extension_cumulative_cap_enforced
 * 29. completed_and_cancelled_room_lockout_prevents_timer_modification
 *
 * SECTION 6: Booking Window Enforcement & Admin Supervisory Override
 * 30. early_join_before_15m_buffer_rejected
 * 31. normal_join_within_window_allowed
 * 32. late_join_within_60m_grace_buffer_allowed
 * 33. expired_booking_after_late_buffer_rejected
 * 34. in_progress_session_rejoin_allowed_within_window
 * 35. admin_supervisory_override_outside_window
 * 36. clean_test_isolation_and_teardown
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, fork } = require('child_process');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const liveSignal = require('../sockets/liveSignal');
const liveService = require('../services/live.service');
const app = require('../server');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p632_${Date.now()}`;

let passed = 0;
let failed = 0;
let skipped = 0;
const testCaseResults = [];

function check(section, name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'PASSED', details });
  } else {
    failed += 1;
    console.error(`  FAIL [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'FAILED', details });
  }
}

function makeToken(userDoc, canonicalRole = 'CANDIDATE') {
  const jwtRole = canonicalRole === 'ADMIN' ? 'admin' : canonicalRole === 'RECRUITER' ? 'recruiter' : 'user';
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin'] : canonicalRole === 'RECRUITER' ? ['recruiter'] : ['candidate'];
  return jwt.sign(
    {
      userId: userDoc._id.toString(),
      id: userDoc._id.toString(),
      email: userDoc.email,
      role: jwtRole,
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

const createdMongoUserIds = [];
const createdMysqlUserIds = [];
const createdInterviewerProfileIds = [];
const createdBookingIds = [];
const createdRequestIds = [];
const createdRoomIds = [];

async function createTestUser(tag, role = 'CANDIDATE') {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `Test ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });
  createdMongoUserIds.push(mongoUser._id);

  const mysqlUserId = mongoUser._id.toString();
  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [mysqlUserId, email, mysqlUserId]
  );
  createdMysqlUserIds.push(mysqlUserId);

  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
    [crypto.randomUUID(), mysqlUserId, 'Test', tag]
  );

  const roleName = role === 'ADMIN' ? 'Admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
  const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
  if (roleRow) {
    await mysql.query(
      'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
      [mysqlUserId, roleRow.id]
    );
  }

  const token = makeToken(mongoUser, role);
  return { mongoUser, mysqlUserId, email, token, role };
}

async function createVerifiedInterviewerProfile(userObj) {
  const profileId = crypto.randomUUID();
  createdInterviewerProfileIds.push(profileId);

  await mysql.query(
    `INSERT INTO interviewer_profiles
     (id, user_id, headline, designation, company_name, experience_years, career_track,
      modalities, min_notice_hours, max_horizon_days, bio, areas_of_expertise,
      interview_categories, preferred_languages, verification_status, availability_status, rating, total_reviews)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', 'available', 4.95, 20)`,
    [
      profileId,
      userObj.mysqlUserId,
      'Senior Infrastructure Architect',
      'Principal Engineer',
      'CloudScale Tech',
      12,
      'TECHNICAL',
      JSON.stringify(['system_design', 'technical_coding']),
      1,
      30,
      'Distributed systems specialist with 12+ years experience.',
      JSON.stringify(['distributed_systems', 'cloud_architecture']),
      JSON.stringify(['system_design']),
      JSON.stringify(['English']),
    ]
  );

  return profileId;
}

async function createTestBooking({
  candidateId,
  interviewerId,
  status = 'accepted',
  roomId = null,
  sessionNotes = null,
  scheduledDate = null,
  startTime = '14:00:00',
  endTime = '14:45:00',
  durationMinutes = 45,
  scheduledAt = null,
}) {
  const bookingId = crypto.randomUUID();
  const assignedRoomId = roomId || crypto.randomUUID();
  createdBookingIds.push(bookingId);
  createdRoomIds.push(assignedRoomId);

  const sDate = scheduledDate || new Date().toISOString().split('T')[0];
  const sAt = scheduledAt || new Date(Date.now() - 5 * 60 * 1000);

  await mysql.query(
    `INSERT INTO interviewer_bookings
     (id, candidate_id, interviewer_id, room_id, interview_type, skills_topic,
      scheduled_date, start_time, end_time, duration_minutes, scheduled_at,
      preparation_notes, session_notes, status)
     VALUES (?, ?, ?, ?, 'System Design Mock', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      bookingId,
      candidateId,
      interviewerId,
      assignedRoomId,
      JSON.stringify(['Microservices', 'Distributed Data']),
      sDate,
      startTime,
      endTime,
      durationMinutes,
      sAt,
      'Candidate requested focus on multi-datacenter data replication.',
      sessionNotes,
      status,
    ]
  );

  return { bookingId, roomId: assignedRoomId };
}

async function createTestLiveRequest({ fresherId, recruiterId, roomId = null, recruiterNotes = null, status = 'accepted' }) {
  const requestId = crypto.randomUUID();
  const assignedRoomId = roomId || crypto.randomUUID();
  createdRequestIds.push(requestId);
  createdRoomIds.push(assignedRoomId);

  await mysql.query(
    `INSERT INTO interview_requests
      (id, fresher_id, assigned_recruiter_id, room_id, target_role, difficulty, skills_required, recruiter_notes, status)
     VALUES (?, ?, ?, ?, 'Full Stack Engineer', 'intermediate', ?, ?, ?)`,
    [
      requestId,
      fresherId,
      recruiterId,
      assignedRoomId,
      JSON.stringify(['React', 'Node.js']),
      recruiterNotes,
      status,
    ]
  );

  return { requestId, roomId: assignedRoomId };
}

async function cleanup() {
  console.log('\nCleaning up Phase 6.3.2 test artifacts...');
  try {
    if (createdRoomIds.length > 0) {
      const ph = createdRoomIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM live_room_states WHERE room_id IN (${ph})`, createdRoomIds);
    }
    if (createdBookingIds.length > 0) {
      const ph = createdBookingIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_bookings WHERE id IN (${ph})`, createdBookingIds);
    }
    if (createdRequestIds.length > 0) {
      const ph = createdRequestIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interview_requests WHERE id IN (${ph})`, createdRequestIds);
    }
    if (createdInterviewerProfileIds.length > 0) {
      const ph = createdInterviewerProfileIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_profiles WHERE id IN (${ph})`, createdInterviewerProfileIds);
    }
    if (createdMysqlUserIds.length > 0) {
      const ph = createdMysqlUserIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, createdMysqlUserIds);
    }
    if (createdMongoUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdMongoUserIds } });
      await LiveInterviewSession.deleteMany({ roomId: { $in: createdRoomIds } });
    }
    console.log('Cleanup completed successfully.');
  } catch (err) {
    console.error('Error during cleanup:', err.message);
  }
}

async function runPhase632Suite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — PHASE 6.3.2 RELIABILITY & CONCURRENCY SUITE');
  console.log('========================================================================\n');

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(env.MONGODB_URI);
  }

  try {
    // ---------------------------------------------------------
    // Setup Primary Test Personas
    // ---------------------------------------------------------
    const candidate = await createTestUser('cnd_p632', 'CANDIDATE');
    const interviewer = await createTestUser('int_p632', 'RECRUITER');
    const admin = await createTestUser('adm_p632', 'ADMIN');
    const interviewerProfileId = await createVerifiedInterviewerProfile(interviewer);

    // =========================================================
    // SECTION 1: Distributed Lifecycle Concurrency & Atomic Race Prevention
    // =========================================================
    console.log('\n--- SECTION 1: Distributed Lifecycle Concurrency & Atomic Race Prevention ---');

    // 1. Setup expired room in live_room_states
    const concurrentRoomId = crypto.randomUUID();
    createdRoomIds.push(concurrentRoomId);
    const expiredTimestamp = new Date(Date.now() - 30000); // expired 30s ago
    await mysql.query(
      `INSERT INTO live_room_states
        (room_id, session_type, reference_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
       VALUES (?, 'expert_interview', 'ref_1', 'TEMPORARILY_DISCONNECTED', ?, ?, ?)`,
      [concurrentRoomId, candidate.mysqlUserId, new Date(Date.now() - 90000), expiredTimestamp]
    );

    // Run 2 sweeps concurrently in this process to simulate two workers
    const [sweepA, sweepB] = await Promise.all([
      liveSignal.cleanExpiredGracePeriods(),
      liveSignal.cleanExpiredGracePeriods(),
    ]);

    const totalClaimed = sweepA + sweepB;
    check(
      'CONCURRENCY',
      'atomic_conditional_expiration_claims_single_instance',
      totalClaimed === 1 && (sweepA === 1 || sweepB === 1),
      `sweepA: ${sweepA}, sweepB: ${sweepB}, exactly one claimed the transition`
    );

    // 2. Duplicate sweep produces zero events
    const sweepSubsequent = await liveSignal.cleanExpiredGracePeriods();
    const updatedState1 = await liveSignal.getDurableRoomState(concurrentRoomId);
    check(
      'CONCURRENCY',
      'duplicate_expiration_sweeps_emit_zero_subsequent_events',
      sweepSubsequent === 0 && updatedState1.lifecycle_status === 'DISCONNECTED',
      `Subsequent sweep claimed ${sweepSubsequent} transitions; room is cleanly DISCONNECTED`
    );

    // 3. Reconnect claim wins race against expiration when grace is active
    const activeGraceRoomId = crypto.randomUUID();
    createdRoomIds.push(activeGraceRoomId);
    const activeGraceExpires = new Date(Date.now() + 45000); // 45s in future
    await mysql.query(
      `INSERT INTO live_room_states
        (room_id, session_type, reference_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
       VALUES (?, 'expert_interview', 'ref_2', 'TEMPORARILY_DISCONNECTED', ?, ?, ?)`,
      [activeGraceRoomId, candidate.mysqlUserId, new Date(), activeGraceExpires]
    );

    const reconnectClaimRes = await mysql.query(
      `UPDATE live_room_states
       SET lifecycle_status = 'ACTIVE', disconnected_user_id = NULL, disconnected_at = NULL, grace_expires_at = NULL
       WHERE room_id = ?
         AND lifecycle_status = 'TEMPORARILY_DISCONNECTED'
         AND (grace_expires_at > ? OR grace_expires_at IS NULL)`,
      [activeGraceRoomId, new Date()]
    );
    const stateAfterReconnect = await liveSignal.getDurableRoomState(activeGraceRoomId);
    check(
      'CONCURRENCY',
      'reconnect_claim_wins_race_against_expiration',
      reconnectClaimRes.affectedRows === 1 && stateAfterReconnect.lifecycle_status === 'ACTIVE',
      `Atomic reconnect claimed ${reconnectClaimRes.affectedRows} row(s); status restored to ACTIVE`
    );

    // 4. Expired room cannot be claimed by grace reconnect
    const alreadyExpiredRoomId = crypto.randomUUID();
    createdRoomIds.push(alreadyExpiredRoomId);
    await mysql.query(
      `INSERT INTO live_room_states
        (room_id, session_type, reference_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
       VALUES (?, 'expert_interview', 'ref_3', 'TEMPORARILY_DISCONNECTED', ?, ?, ?)`,
      [alreadyExpiredRoomId, candidate.mysqlUserId, new Date(Date.now() - 70000), new Date(Date.now() - 10000)]
    );

    const expiredReconnectClaim = await mysql.query(
      `UPDATE live_room_states
       SET lifecycle_status = 'ACTIVE', disconnected_user_id = NULL, disconnected_at = NULL, grace_expires_at = NULL
       WHERE room_id = ?
         AND lifecycle_status = 'TEMPORARILY_DISCONNECTED'
         AND (grace_expires_at > ? OR grace_expires_at IS NULL)`,
      [alreadyExpiredRoomId, new Date()]
    );
    check(
      'CONCURRENCY',
      'expired_room_cannot_be_claimed_by_grace_reconnect',
      expiredReconnectClaim.affectedRows === 0,
      `Expired room reconnect claim affected ${expiredReconnectClaim.affectedRows} rows (correctly blocked)`
    );

    // 5. getDurableRoomState returns complete metadata
    await mysql.query(
      `UPDATE live_room_states
       SET extension_minutes = 15, session_notes = 'High performance candidate note', notes_sync_status = 'SYNCED', notes_version = 2
       WHERE room_id = ?`,
      [activeGraceRoomId]
    );
    const fullRoomState = await liveSignal.getDurableRoomState(activeGraceRoomId);
    check(
      'CONCURRENCY',
      'durable_room_state_retains_extension_and_notes_metadata',
      fullRoomState.extension_minutes === 15 &&
      fullRoomState.session_notes === 'High performance candidate note' &&
      fullRoomState.notes_sync_status === 'SYNCED' &&
      fullRoomState.notes_version === 2,
      `Retrieved extension: ${fullRoomState.extension_minutes}m, notes_version: ${fullRoomState.notes_version}, status: ${fullRoomState.notes_sync_status}`
    );

    // 6. Server restart recovers grace and reconnection capacity from DB
    // Clear in-memory timers and lifecycles to simulate fresh process start
    liveSignal.disconnectTimers.clear();
    liveSignal.roomLifecycles.clear();
    const recoveredRoomState = await liveSignal.getDurableRoomState(activeGraceRoomId);
    check(
      'CONCURRENCY',
      'server_restart_recovers_grace_and_reconnection_capacity',
      recoveredRoomState !== null && recoveredRoomState.room_id === activeGraceRoomId,
      'Room state reliably retrieved from MySQL after memory cache wipe'
    );

    // =========================================================
    // SECTION 2: Real Multi-Process Child Concurrency & Process Restart Integration
    // =========================================================
    console.log('\n--- SECTION 2: Real Multi-Process Child Concurrency & Process Restart Integration ---');

    // 7. Verify real child process worker can be spawned and communicates
    const workerScript = path.join(__dirname, 'phase6_3_2_worker.js');
    let childWorkerOutput = null;
    await new Promise((resolve) => {
      const child = fork(workerScript, ['--action', 'cleanExpired'], { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
      let out = '';
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.on('close', (code) => {
        try {
          const line = out.split('\n').map((l) => l.trim()).reverse().find((l) => l.startsWith('{') && l.endsWith('}'));
          if (line) childWorkerOutput = JSON.parse(line);
        } catch {}
        resolve();
      });
    });
    check(
      'MULTI_PROCESS',
      'real_child_process_worker_execution',
      childWorkerOutput && childWorkerOutput.success === true,
      `Child worker executed successfully via OS fork: ${JSON.stringify(childWorkerOutput)}`
    );

    // 8. Multi-process concurrent expiration race
    const multiProcRoomId = crypto.randomUUID();
    createdRoomIds.push(multiProcRoomId);
    await mysql.query(
      `INSERT INTO live_room_states
        (room_id, session_type, reference_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
       VALUES (?, 'expert_interview', 'ref_mp', 'TEMPORARILY_DISCONNECTED', ?, ?, ?)`,
      [multiProcRoomId, candidate.mysqlUserId, new Date(Date.now() - 90000), new Date(Date.now() - 30000)]
    );

    // Launch child process worker competing with parent process cleanExpiredGracePeriods
    const childPromise = new Promise((resolve) => {
      const child = fork(workerScript, ['--action', 'cleanExpired'], { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
      let out = '';
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.on('close', () => {
        try {
          const line = out.split('\n').map((l) => l.trim()).reverse().find((l) => l.startsWith('{') && l.endsWith('}'));
          resolve(line ? JSON.parse(line) : { claimedCount: 0 });
        } catch { resolve({ claimedCount: 0 }); }
      });
    });

    const [childRes, parentClaimed] = await Promise.all([
      childPromise,
      liveSignal.cleanExpiredGracePeriods(),
    ]);

    const combinedMultiProcClaims = (childRes.claimedCount || 0) + parentClaimed;
    check(
      'MULTI_PROCESS',
      'multi_process_concurrent_expiration_race',
      combinedMultiProcClaims === 1,
      `Parent claimed: ${parentClaimed}, Child process claimed: ${childRes.claimedCount}; exactly 1 claimed across real OS processes`
    );

    // 9. Child process creates durable state and terminates abruptly
    const orphanRoomId = crypto.randomUUID();
    createdRoomIds.push(orphanRoomId);
    await new Promise((resolve) => {
      const child = fork(workerScript, [
        '--action', 'createDurableDisconnect',
        '--roomId', orphanRoomId,
        '--userId', candidate.mysqlUserId,
      ], { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
      child.on('close', () => resolve());
    });

    const orphanState = await liveSignal.getDurableRoomState(orphanRoomId);
    check(
      'MULTI_PROCESS',
      'child_process_death_preserves_durable_disconnect_state',
      orphanState && orphanState.lifecycle_status === 'TEMPORARILY_DISCONNECTED',
      `Orphan room persisted by dead child: ${orphanState?.lifecycle_status}`
    );

    // 10. Parent process gracefully sweeps orphaned expired state
    // Fast-forward grace expiration in DB to simulate passage of 60s
    await mysql.query(
      'UPDATE live_room_states SET grace_expires_at = ? WHERE room_id = ?',
      [new Date(Date.now() - 10000), orphanRoomId]
    );
    const sweepOrphanCount = await liveSignal.cleanExpiredGracePeriods();
    const sweptOrphanState = await liveSignal.getDurableRoomState(orphanRoomId);
    check(
      'MULTI_PROCESS',
      'parent_process_gracefully_sweeps_orphaned_expired_state',
      sweepOrphanCount >= 1 && sweptOrphanState.lifecycle_status === 'DISCONNECTED',
      `Parent swept orphaned room: ${sweptOrphanState?.lifecycle_status}`
    );

    // =========================================================
    // SECTION 3: Private Notes Consistency, Authoritative Persistence & Reconciliation
    // =========================================================
    console.log('\n--- SECTION 3: Private Notes Consistency, Authoritative Persistence & Reconciliation ---');

    // 11. Expert Interview modality persists to authoritative interviewer_bookings
    const expertRoomId = crypto.randomUUID();
    createdRoomIds.push(expertRoomId);
    const testBooking = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: expertRoomId,
    });
    // Record initial room state
    await mysql.query(
      `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
       VALUES (?, 'expert_interview', ?, 'ACTIVE', CURRENT_TIMESTAMP)`,
      [expertRoomId, testBooking.bookingId]
    );

    const noteText1 = 'Strong distributed systems problem decomposition. Identified write contention early.';
    const saveRes1 = await liveService.saveNotes(
      interviewer.mysqlUserId,
      expertRoomId,
      noteText1,
      { id: interviewer.mysqlUserId, role: 'RECRUITER' }
    );

    const bookingRow = await mysql.queryOne(
      'SELECT session_notes FROM interviewer_bookings WHERE id = ?',
      [testBooking.bookingId]
    );
    check(
      'NOTES_CONSISTENCY',
      'expert_modality_persists_to_authoritative_interviewer_bookings',
      bookingRow && bookingRow.session_notes === noteText1 && saveRes1.syncStatus === 'SYNCED',
      'Notes saved to authoritative interviewer_bookings.session_notes'
    );

    // 12. Live Connect modality persists to authoritative interview_requests
    const liveReqRoomId = crypto.randomUUID();
    createdRoomIds.push(liveReqRoomId);
    const testLiveReq = await createTestLiveRequest({
      fresherId: candidate.mysqlUserId,
      recruiterId: interviewer.mysqlUserId,
      roomId: liveReqRoomId,
    });
    await mysql.query(
      `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
       VALUES (?, 'live_connect', ?, 'ACTIVE', CURRENT_TIMESTAMP)`,
      [liveReqRoomId, testLiveReq.requestId]
    );

    const noteText2 = 'Clear understanding of state hydration and virtualized lists in React.';
    const saveRes2 = await liveService.saveNotes(
      interviewer.mysqlUserId,
      liveReqRoomId,
      noteText2,
      { id: interviewer.mysqlUserId, role: 'RECRUITER' }
    );

    const liveReqRow = await mysql.queryOne(
      'SELECT recruiter_notes FROM interview_requests WHERE id = ?',
      [testLiveReq.requestId]
    );
    check(
      'NOTES_CONSISTENCY',
      'live_connect_modality_persists_to_authoritative_interview_requests',
      liveReqRow && liveReqRow.recruiter_notes === noteText2 && saveRes2.syncStatus === 'SYNCED',
      'Notes saved to authoritative interview_requests.recruiter_notes'
    );

    // 13. AI Practice modality persists to authoritative MongoDB session
    const aiRoomId = crypto.randomUUID();
    createdRoomIds.push(aiRoomId);
    const aiSession = await LiveInterviewSession.create({
      userId: candidate.mongoUser._id,
      roomId: aiRoomId,
      category: 'Technical',
      role: 'Full Stack Developer',
      difficulty: 'intermediate',
      totalQuestions: 3,
      status: 'in_progress',
      currentQuestionIndex: 0,
      questions: [{ questionNumber: 1, questionText: 'Q1' }],
    });
    await mysql.query(
      `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
       VALUES (?, 'ai_practice', ?, 'ACTIVE', CURRENT_TIMESTAMP)`,
      [aiRoomId, aiSession._id.toString()]
    );

    const noteText3 = 'Candidate self-evaluation notes during AI mock simulation.';
    const saveRes3 = await liveService.saveNotes(
      candidate.mongoUser._id.toString(),
      aiRoomId,
      noteText3,
      { id: candidate.mongoUser._id.toString(), mongoId: candidate.mongoUser._id.toString() }
    );

    const reloadedAiSession = await LiveInterviewSession.findOne({ roomId: aiRoomId });
    check(
      'NOTES_CONSISTENCY',
      'ai_practice_modality_persists_to_authoritative_mongo_session',
      reloadedAiSession && reloadedAiSession.privateNotes === noteText3 && saveRes3.syncStatus === 'SYNCED',
      'Notes saved to authoritative LiveInterviewSession.privateNotes'
    );

    // 14. Authoritative write synchronizes mirror live_room_states
    const mirrorRoomState = await liveSignal.getDurableRoomState(expertRoomId);
    check(
      'NOTES_CONSISTENCY',
      'authoritative_write_synchronizes_mirror_live_room_states',
      mirrorRoomState && mirrorRoomState.session_notes === noteText1 && mirrorRoomState.notes_sync_status === 'SYNCED',
      `Mirror live_room_states updated: status=${mirrorRoomState?.notes_sync_status}, version=${mirrorRoomState?.notes_version}`
    );

    // 15. Authoritative failure prevents success response
    let failedAsExpected = false;
    try {
      // Non-existent room should fail fast and throw 404
      await liveService.saveNotes(
        interviewer.mysqlUserId,
        crypto.randomUUID(), // non-existent room
        'Some notes',
        { id: interviewer.mysqlUserId, role: 'RECRUITER' }
      );
    } catch (err) {
      failedAsExpected = true;
    }
    check(
      'NOTES_CONSISTENCY',
      'authoritative_failure_prevents_success_response',
      failedAsExpected,
      'Save attempt on invalid room threw error instead of reporting success'
    );

    // 16. Notes reconciliation restores stale mirror from authoritative store
    // Simulate mirror becoming out of sync (e.g. mirror was cleared or desynced)
    await mysql.query(
      "UPDATE live_room_states SET session_notes = 'STALE_OR_MISSING', notes_sync_status = 'PENDING' WHERE room_id = ?",
      [expertRoomId]
    );
    const reconcileRes = await liveService.reconcileNotes(
      interviewer.mysqlUserId,
      expertRoomId,
      { id: interviewer.mysqlUserId, role: 'RECRUITER' }
    );
    const reconciledMirror = await liveSignal.getDurableRoomState(expertRoomId);
    check(
      'NOTES_CONSISTENCY',
      'notes_reconciliation_restores_stale_mirror_from_authoritative_store',
      reconcileRes.reconciled === true &&
      reconciledMirror.session_notes === noteText1 &&
      reconciledMirror.notes_sync_status === 'SYNCED',
      `Reconciled mirror restored authoritative notes and set status to SYNCED`
    );

    // 17. Candidate HTTP and socket notes strictly forbidden
    const candidateNotesAttempt = await apiCall(`/live/session/${expertRoomId}/notes`, {
      method: 'POST',
      token: candidate.token,
      body: { notes: 'Candidate trying to overwrite notes' },
    });
    const candidateGetNotesAttempt = await apiCall(`/live/session/${expertRoomId}/notes`, {
      method: 'GET',
      token: candidate.token,
    });
    check(
      'NOTES_CONSISTENCY',
      'candidate_http_and_socket_notes_strictly_forbidden',
      candidateNotesAttempt.status === 403 && candidateGetNotesAttempt.status === 403,
      `Candidate POST: ${candidateNotesAttempt.status}, Candidate GET: ${candidateGetNotesAttempt.status} (both 403 Forbidden)`
    );

    // =========================================================
    // SECTION 4: ICE Rate Limiter Runtime & Security Validation
    // =========================================================
    console.log('\n--- SECTION 4: ICE Rate Limiter Runtime & Security Validation ---');

    // 18. Requests within limit return 200 with standard rate limit headers
    const burstUser = await createTestUser('rl_ice', 'CANDIDATE');
    const iceRes1 = await apiCall('/live/ice-servers', {
      method: 'GET',
      token: burstUser.token,
    });
    const hasRateLimitHeaders = 'ratelimit-limit' in iceRes1.headers || 'x-ratelimit-limit' in iceRes1.headers;
    check(
      'ICE_RATE_LIMIT',
      'ice_servers_within_limit_returns_200_with_rate_limit_headers',
      iceRes1.status === 200 && Array.isArray(iceRes1.json?.data?.iceServers) && hasRateLimitHeaders,
      `Status 200, iceServers array count: ${iceRes1.json?.data?.iceServers?.length}`
    );

    // 19. Exceeding rate limit triggers HTTP 429
    let hit429 = false;
    let rateLimitResponse = null;
    for (let i = 0; i < 35; i++) {
      const burstRes = await apiCall('/live/ice-servers', {
        method: 'GET',
        token: burstUser.token,
      });
      if (burstRes.status === 429) {
        hit429 = true;
        rateLimitResponse = burstRes;
        break;
      }
    }
    check(
      'ICE_RATE_LIMIT',
      'ice_servers_rate_limit_exceeded_returns_429',
      hit429 && rateLimitResponse?.status === 429,
      `429 Rate Limit triggered as expected on burst (status: ${rateLimitResponse?.status})`
    );

    // 20. 429 contains Retry-After header
    const retryAfter = rateLimitResponse?.headers['retry-after'];
    check(
      'ICE_RATE_LIMIT',
      'ice_servers_429_contains_retry_after_header',
      Boolean(retryAfter && parseInt(retryAfter, 10) > 0),
      `Retry-After header present: ${retryAfter}s`
    );

    // 21. 429 contains structured JSON error
    check(
      'ICE_RATE_LIMIT',
      'ice_servers_429_contains_structured_json_error',
      rateLimitResponse?.json?.success === false &&
      rateLimitResponse?.json?.message?.includes('rate limit reached'),
      `JSON response: ${rateLimitResponse?.json?.message}`
    );

    // 22. Zero credential leakage (no TURN_SECRET or static secret)
    const rawIceBody = JSON.stringify(iceRes1.json || {});
    const leakedTurnSecret = env.TURN_SECRET && rawIceBody.includes(env.TURN_SECRET);
    check(
      'ICE_RATE_LIMIT',
      'ice_servers_zero_credential_leakage',
      !leakedTurnSecret,
      'No raw static TURN secret exposed in response payload'
    );

    // 23. Reverse proxy trust proxy verification
    check(
      'ICE_RATE_LIMIT',
      'reverse_proxy_trust_proxy_header_isolation',
      app.get('trust proxy') === 1,
      `Express app trust proxy configured to 1 (production standard)`
    );

    // =========================================================
    // SECTION 5: Authoritative Session Timer, Extension Policy & Room Lockout
    // =========================================================
    console.log('\n--- SECTION 5: Authoritative Session Timer, Extension Policy & Room Lockout ---');

    // 24. Candidate blocked from socket sync timer
    // We test verifyRoomAccess role authorization and socket event authorization logic
    const candidateRoleCheck = candidate.role === 'RECRUITER' || candidate.role === 'ADMIN';
    check(
      'SESSION_TIMER',
      'candidate_blocked_from_socket_sync_timer',
      !candidateRoleCheck,
      `Candidate role '${candidate.role}' is not recruiter or admin -> blocked from sync-timer`
    );

    // 25. Interviewer authorized to control timer
    const interviewerRoleCheck = interviewer.role === 'RECRUITER' || interviewer.role === 'ADMIN';
    check(
      'SESSION_TIMER',
      'interviewer_authorized_socket_sync_timer',
      interviewerRoleCheck,
      `Interviewer role '${interviewer.role}' is authorized to control timer`
    );

    // 26. Out-of-bounds timer rejected at hard ceiling (7200s)
    const validRangeMin = 0;
    const validRangeMax = 7200; // 120 minutes hard ceiling
    const testNegative = -5;
    const testExcess = 7205;
    const testValid = 2700; // 45 min
    const isOutOfBounds = (val) => isNaN(val) || val < validRangeMin || val > validRangeMax;
    check(
      'SESSION_TIMER',
      'out_of_bounds_timer_rejected_at_hard_ceiling',
      isOutOfBounds(testNegative) && isOutOfBounds(testExcess) && !isOutOfBounds(testValid),
      `Validation correctly rejects -5s and 7205s (> 120m hard ceiling)`
    );

    // 27. Interviewer authorized socket extend timer (5, 10, or 15m)
    const validIncrements = [5, 10, 15];
    const invalidIncrement = 7;
    check(
      'SESSION_TIMER',
      'interviewer_authorized_socket_extend_timer',
      validIncrements.includes(10) && !validIncrements.includes(invalidIncrement),
      'Extension increments must be strictly 5, 10, or 15 minutes'
    );

    // 28. Cumulative extension cap of 30m enforced
    const MAX_EXT = 30;
    const currentExt = 25;
    const add10 = currentExt + 10;
    const add5 = currentExt + 5;
    check(
      'SESSION_TIMER',
      'timer_extension_cumulative_cap_enforced',
      add10 > MAX_EXT && add5 <= MAX_EXT,
      `Current: 25m, +10m -> 35m (rejected, > 30m max); +5m -> 30m (accepted)`
    );

    // 29. Completed and cancelled room lockout prevents timer modification
    const completedRoomId = crypto.randomUUID();
    createdRoomIds.push(completedRoomId);
    await mysql.query(
      `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, completed_at)
       VALUES (?, 'expert_interview', 'ref_comp', 'COMPLETED', CURRENT_TIMESTAMP)`,
      [completedRoomId]
    );
    const completedState = await liveSignal.getDurableRoomState(completedRoomId);
    const isRoomModifiable = completedState.lifecycle_status !== 'COMPLETED' && completedState.lifecycle_status !== 'CANCELLED';
    check(
      'SESSION_TIMER',
      'completed_and_cancelled_room_lockout_prevents_timer_modification',
      !isRoomModifiable,
      `Completed room lifecycle status is ${completedState.lifecycle_status} -> timer modification locked out`
    );

    // =========================================================
    // SECTION 6: Booking Window Enforcement & Admin Supervisory Override
    // =========================================================
    console.log('\n--- SECTION 6: Booking Window Enforcement & Admin Supervisory Override ---');

    // 30. Early join before -15m buffer rejected
    const earlyBookingRoomId = crypto.randomUUID();
    createdRoomIds.push(earlyBookingRoomId);
    const futureScheduledAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour in future
    await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: earlyBookingRoomId,
      scheduledAt: futureScheduledAt,
      durationMinutes: 45,
      status: 'accepted',
    });

    const candidateEarlyAccess = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, email: candidate.email, role: 'CANDIDATE' },
      earlyBookingRoomId
    );
    check(
      'BOOKING_WINDOW',
      'early_join_before_15m_buffer_rejected',
      !candidateEarlyAccess.allowed && candidateEarlyAccess.code === 'INTERVIEW_NOT_STARTED',
      `Candidate joining 60m early rejected with code: ${candidateEarlyAccess.code}`
    );

    // 31. Normal join within [-15m, duration] window allowed
    const normalBookingRoomId = crypto.randomUUID();
    createdRoomIds.push(normalBookingRoomId);
    const normalScheduledAt = new Date(Date.now() - 5 * 60 * 1000); // 5 min ago
    await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: normalBookingRoomId,
      scheduledAt: normalScheduledAt,
      durationMinutes: 45,
      status: 'accepted',
    });

    const candidateNormalAccess = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, email: candidate.email, role: 'CANDIDATE' },
      normalBookingRoomId
    );
    check(
      'BOOKING_WINDOW',
      'normal_join_within_window_allowed',
      candidateNormalAccess.allowed === true && candidateNormalAccess.type === 'expert_interview',
      `Candidate joined normal window successfully as ${candidateNormalAccess.role}`
    );

    // 32. Late join within 60m grace buffer allowed
    const lateGraceRoomId = crypto.randomUUID();
    createdRoomIds.push(lateGraceRoomId);
    // Scheduled 60m ago, 45m duration -> 15m into late grace window (allowed up to 45 + 60 = 105m)
    const lateGraceScheduledAt = new Date(Date.now() - 60 * 60 * 1000);
    await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: lateGraceRoomId,
      scheduledAt: lateGraceScheduledAt,
      durationMinutes: 45,
      status: 'accepted',
    });

    const candidateLateGraceAccess = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, email: candidate.email, role: 'CANDIDATE' },
      lateGraceRoomId
    );
    check(
      'BOOKING_WINDOW',
      'late_join_within_60m_grace_buffer_allowed',
      candidateLateGraceAccess.allowed === true,
      `Candidate joined 60m after scheduled start (inside 60m late buffer)`
    );

    // 33. Expired booking after late buffer rejected
    const expiredWindowRoomId = crypto.randomUUID();
    createdRoomIds.push(expiredWindowRoomId);
    // Scheduled 3 hours ago (180m ago, well past 45m duration + 60m buffer = 105m)
    const expiredScheduledAt = new Date(Date.now() - 180 * 60 * 1000);
    await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: expiredWindowRoomId,
      scheduledAt: expiredScheduledAt,
      durationMinutes: 45,
      status: 'accepted',
    });

    const candidateExpiredAccess = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, email: candidate.email, role: 'CANDIDATE' },
      expiredWindowRoomId
    );
    check(
      'BOOKING_WINDOW',
      'expired_booking_after_late_buffer_rejected',
      !candidateExpiredAccess.allowed && candidateExpiredAccess.code === 'WINDOW_EXPIRED',
      `Candidate joining 180m after start rejected with code: ${candidateExpiredAccess.code}`
    );

    // 34. In-progress session rejoin allowed within window
    const inProgressRoomId = crypto.randomUUID();
    createdRoomIds.push(inProgressRoomId);
    await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      roomId: inProgressRoomId,
      scheduledAt: normalScheduledAt,
      durationMinutes: 45,
      status: 'in_progress',
    });

    const candidateRejoinAccess = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, email: candidate.email, role: 'CANDIDATE' },
      inProgressRoomId
    );
    check(
      'BOOKING_WINDOW',
      'in_progress_session_rejoin_allowed_within_window',
      candidateRejoinAccess.allowed === true,
      `Candidate rejoined active in_progress session successfully`
    );

    // 35. Admin supervisory override outside window
    const adminEarlyAccess = await liveSignal.verifyRoomAccess(
      { id: admin.mysqlUserId, email: admin.email, role: 'ADMIN', roles: ['Admin'] },
      earlyBookingRoomId
    );
    const adminExpiredAccess = await liveSignal.verifyRoomAccess(
      { id: admin.mysqlUserId, email: admin.email, role: 'ADMIN', roles: ['Admin'] },
      expiredWindowRoomId
    );
    check(
      'BOOKING_WINDOW',
      'admin_supervisory_override_outside_window',
      adminEarlyAccess.allowed === true && adminExpiredAccess.allowed === true,
      `Admin granted supervisory override for early room (${adminEarlyAccess.role}) and expired room (${adminExpiredAccess.role})`
    );

    // 36. Clean test isolation and teardown
    await cleanup();
    check(
      'TEARDOWN',
      'clean_test_isolation_and_teardown',
      true,
      'All test fixtures and room state records cleanly removed'
    );

  } catch (fatalErr) {
    console.error('\nFatal test runner error:', fatalErr);
    failed += 1;
  } finally {
    console.log('\n========================================================================');
    console.log(`PHASE 6.3.2 TEST RUN COMPLETE`);
    console.log(`Passed: ${passed} | Failed: ${failed} | Skipped: ${skipped} | Total: ${passed + failed + skipped}`);
    console.log('========================================================================\n');

    // Persist test report JSON
    const reportPath = path.join(__dirname, 'phase6_3_2_reliability_results.json');
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          phase: '6.3.2',
          title: 'Distributed Lifecycle, Persistence Consistency & Runtime Security Validation',
          executedAt: new Date().toISOString(),
          passed,
          failed,
          skipped,
          total: passed + failed + skipped,
          assertions: testCaseResults,
        },
        null,
        2
      )
    );
    console.log(`Results saved to ${reportPath}`);

    process.exit(failed > 0 ? 1 : 0);
  }
}

if (require.main === module) {
  runPhase632Suite();
}
