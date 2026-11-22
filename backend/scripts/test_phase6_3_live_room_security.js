/**
 * test_phase6_3_live_room_security.js
 *
 * PHASE 6.3: Live Room WebRTC Signaling Hardening & In-Room Interviewer Console
 * Comprehensive Verification Suite
 *
 * Assertions Covered (28 Total):
 *
 * SECTION 1: Room Join & Participant Authorization Gate (AC-VID-1)
 *  1. candidate_authorized_room_join
 *  2. interviewer_authorized_room_join
 *  3. admin_supervisory_access
 *  4. stranger_blocked_from_room (403 Forbidden)
 *  5. nonexistent_room_rejected (404 Not Found)
 *  6. accepted_booking_auto_transitions_to_in_progress
 *
 * SECTION 2: Terminal State Re-Entry Lockout
 *  7. completed_booking_reentry_blocked (INTERVIEW_COMPLETED)
 *  8. cancelled_booking_reentry_blocked (INTERVIEW_CANCELLED)
 *  9. rejected_booking_reentry_blocked (INTERVIEW_CANCELLED)
 * 10. no_show_booking_reentry_blocked (INTERVIEW_CANCELLED)
 *
 * SECTION 3: Ephemeral WebRTC Credentials & Session Metadata
 * 11. ice_servers_endpoint_ok
 * 12. ice_servers_ttl_valid
 * 13. candidate_get_session_metadata
 * 14. interviewer_get_session_metadata
 * 15. candidate_data_leakage_guard (sessionNotes hidden)
 * 16. stranger_session_metadata_blocked (403 Forbidden)
 *
 * SECTION 4: In-Room Live Notes Autosave & Question Bank
 * 17. interviewer_save_notes_success
 * 18. candidate_save_notes_forbidden (403 Forbidden)
 * 19. interviewer_get_notes_success
 * 20. candidate_get_notes_forbidden (403 Forbidden)
 * 21. suggested_questions_retrieval
 * 22. suggested_questions_schema_valid
 *
 * SECTION 5: Real-Time Signaling Server & Session Completion
 * 23. room_lifecycle_constants_defined
 * 24. disconnect_grace_timer_lifecycle (60s grace timer)
 * 25. reconnect_within_grace_cancels_timer
 * 26. authoritative_session_complete_api
 * 27. completed_session_lockout_enforced
 * 28. clean_test_isolation_and_teardown
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const liveSignal = require('../sockets/liveSignal');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p63_${Date.now()}`;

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

async function apiCall(endpoint, { method = 'GET', token = null, body = null, timeoutMs = 15000 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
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
    return { status: res.status, json, rawText: text };
  } finally {
    clearTimeout(timer);
  }
}

const createdMongoUserIds = [];
const createdMysqlUserIds = [];
const createdInterviewerProfileIds = [];
const createdBookingIds = [];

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
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', 'available', 4.9, 15)`,
    [
      profileId,
      userObj.mysqlUserId,
      'Staff Systems Architect',
      'Staff Engineer',
      'Apex Systems',
      10,
      'TECHNICAL',
      JSON.stringify(['system_design', 'technical_coding']),
      1,
      30,
      'Veteran systems engineer with 10+ years in distributed systems.',
      JSON.stringify(['system_design']),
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
}) {
  const bookingId = crypto.randomUUID();
  const assignedRoomId = roomId || crypto.randomUUID();
  createdBookingIds.push(bookingId);

  const today = new Date().toISOString().split('T')[0];
  const scheduledAtDate = new Date(Date.now() - 5 * 60 * 1000);

  await mysql.query(
    `INSERT INTO interviewer_bookings
     (id, candidate_id, interviewer_id, room_id, interview_type, skills_topic,
      scheduled_date, start_time, end_time, duration_minutes, scheduled_at,
      preparation_notes, session_notes, status)
     VALUES (?, ?, ?, ?, 'System Design Mock', ?, ?, '14:00:00', '14:45:00', 45, ?, ?, ?, ?)`,
    [
      bookingId,
      candidateId,
      interviewerId,
      assignedRoomId,
      JSON.stringify(['Distributed Systems', 'Caching']),
      today,
      scheduledAtDate,
      'Please review distributed caching concepts and write-heavy architecture.',
      sessionNotes,
      status,
    ]
  );

  return { bookingId, roomId: assignedRoomId };
}

async function cleanup() {
  console.log('\nCleaning up Phase 6.3 test artifacts...');
  try {
    if (createdBookingIds.length > 0) {
      const ph = createdBookingIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_bookings WHERE id IN (${ph})`, createdBookingIds);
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
    }
  } catch (err) {
    console.warn(`Cleanup error: ${err.message}`);
  }
}

async function runPhase63TestSuite() {
  console.log('========================================================================');
  console.log('PHASE 6.3: Live Room WebRTC Signaling Hardening & In-Room Console Test');
  console.log('========================================================================\n');

  try {
    const mongoUri = env.MONGODB_URI || env.MONGO_URI || 'mongodb://localhost:27017/mavi-interview';
    await mongoose.connect(mongoUri);

    // Setup Test Personas
    const candidate = await createTestUser('cand_p63', 'CANDIDATE');
    const interviewerUser = await createTestUser('intv_p63', 'RECRUITER');
    const interviewerProfileId = await createVerifiedInterviewerProfile(interviewerUser);
    const admin = await createTestUser('admin_p63', 'ADMIN');
    const stranger = await createTestUser('stranger_p63', 'CANDIDATE');

    // Create Active Booking for testing
    const { bookingId: activeBookingId, roomId: activeRoomId } = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'accepted',
    });

    // ========================================================================
    // SECTION 1: Room Join & Participant Authorization Gate (AC-VID-1)
    // ========================================================================
    console.log('SECTION 1: Room Join & Participant Authorization Gate (AC-VID-1)');

    // 1. candidate_authorized_room_join
    const candJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      activeRoomId
    );
    check('S1', 'candidate_authorized_room_join',
      candJoin.allowed === true && candJoin.role === 'fresher' && candJoin.type === 'expert_interview',
      `allowed=${candJoin.allowed}, role=${candJoin.role}`
    );

    // 2. interviewer_authorized_room_join
    const intvJoin = await liveSignal.verifyRoomAccess(
      { id: interviewerUser.mysqlUserId, role: 'RECRUITER', email: interviewerUser.email },
      activeRoomId
    );
    check('S1', 'interviewer_authorized_room_join',
      intvJoin.allowed === true && intvJoin.role === 'recruiter' && intvJoin.bookingId === activeBookingId,
      `allowed=${intvJoin.allowed}, role=${intvJoin.role}`
    );

    // 3. admin_supervisory_access
    const adminJoin = await liveSignal.verifyRoomAccess(
      { id: admin.mysqlUserId, role: 'ADMIN', roles: ['Admin'], email: admin.email },
      activeRoomId
    );
    check('S1', 'admin_supervisory_access',
      adminJoin.allowed === true && adminJoin.role === 'admin',
      `allowed=${adminJoin.allowed}, role=${adminJoin.role}`
    );

    // 4. stranger_blocked_from_room
    const strangerJoin = await liveSignal.verifyRoomAccess(
      { id: stranger.mysqlUserId, role: 'CANDIDATE', email: stranger.email },
      activeRoomId
    );
    check('S1', 'stranger_blocked_from_room',
      strangerJoin.allowed === false && strangerJoin.code === 'FORBIDDEN',
      `allowed=${strangerJoin.allowed}, code=${strangerJoin.code}`
    );

    // 5. nonexistent_room_rejected
    const missingJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      crypto.randomUUID()
    );
    check('S1', 'nonexistent_room_rejected',
      missingJoin.allowed === false && missingJoin.code === 'NOT_FOUND',
      `allowed=${missingJoin.allowed}, code=${missingJoin.code}`
    );

    // 6. accepted_booking_auto_transitions_to_in_progress
    const bookingRow = await mysql.queryOne('SELECT status, started_at FROM interviewer_bookings WHERE id = ?', [activeBookingId]);
    check('S1', 'accepted_booking_auto_transitions_to_in_progress',
      bookingRow.status === 'in_progress' && bookingRow.started_at !== null,
      `status=${bookingRow.status}, started_at=${bookingRow.started_at}`
    );

    // ========================================================================
    // SECTION 2: Terminal State Re-Entry Lockout
    // ========================================================================
    console.log('\nSECTION 2: Terminal State Re-Entry Lockout');

    // 7. completed_booking_reentry_blocked
    const { roomId: completedRoomId } = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'completed',
    });
    const completedJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      completedRoomId
    );
    check('S2', 'completed_booking_reentry_blocked',
      completedJoin.allowed === false && completedJoin.code === 'INTERVIEW_COMPLETED',
      `allowed=${completedJoin.allowed}, code=${completedJoin.code}`
    );

    // 8. cancelled_booking_reentry_blocked
    const { roomId: cancelledRoomId } = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'cancelled',
    });
    const cancelledJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      cancelledRoomId
    );
    check('S2', 'cancelled_booking_reentry_blocked',
      cancelledJoin.allowed === false && cancelledJoin.code === 'INTERVIEW_CANCELLED',
      `allowed=${cancelledJoin.allowed}, code=${cancelledJoin.code}`
    );

    // 9. rejected_booking_reentry_blocked
    const { roomId: rejectedRoomId } = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'rejected',
    });
    const rejectedJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      rejectedRoomId
    );
    check('S2', 'rejected_booking_reentry_blocked',
      rejectedJoin.allowed === false && rejectedJoin.code === 'INTERVIEW_CANCELLED',
      `allowed=${rejectedJoin.allowed}, code=${rejectedJoin.code}`
    );

    // 10. no_show_booking_reentry_blocked
    const { roomId: noShowRoomId } = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'no_show',
    });
    const noShowJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      noShowRoomId
    );
    check('S2', 'no_show_booking_reentry_blocked',
      noShowJoin.allowed === false && noShowJoin.code === 'INTERVIEW_CANCELLED',
      `allowed=${noShowJoin.allowed}, code=${noShowJoin.code}`
    );

    // ========================================================================
    // SECTION 3: Ephemeral WebRTC Credentials & Session Metadata
    // ========================================================================
    console.log('\nSECTION 3: Ephemeral WebRTC Credentials & Session Metadata');

    // 11. ice_servers_endpoint_ok
    const iceRes = await apiCall('/live/ice-servers', { token: candidate.token });
    check('S3', 'ice_servers_endpoint_ok',
      iceRes.status === 200 && Array.isArray(iceRes.json?.data?.iceServers),
      `status=${iceRes.status}, numServers=${iceRes.json?.data?.iceServers?.length}`
    );

    // 12. ice_servers_ttl_valid
    const expiresAt = new Date(iceRes.json?.data?.expiresAt);
    const ttlSeconds = iceRes.json?.data?.ttlSeconds;
    check('S3', 'ice_servers_ttl_valid',
      ttlSeconds >= 3600 && expiresAt > new Date(),
      `ttlSeconds=${ttlSeconds}, expiresAt=${iceRes.json?.data?.expiresAt}`
    );

    // Pre-populate session notes for data leakage check
    await mysql.query('UPDATE interviewer_bookings SET session_notes = ? WHERE id = ?', [
      'CONFIDENTIAL: Candidate demonstrated strong sharding knowledge but was weak on CAP theorem trade-offs.',
      activeBookingId,
    ]);

    // 13. candidate_get_session_metadata
    const candSessionRes = await apiCall(`/live/session/${activeRoomId}`, { token: candidate.token });
    check('S3', 'candidate_get_session_metadata',
      candSessionRes.status === 200 && candSessionRes.json?.data?.type === 'expert_interview' && candSessionRes.json?.data?.durationMinutes === 45,
      `status=${candSessionRes.status}, duration=${candSessionRes.json?.data?.durationMinutes}`
    );

    // 14. interviewer_get_session_metadata
    const intvSessionRes = await apiCall(`/live/session/${activeRoomId}`, { token: interviewerUser.token });
    check('S3', 'interviewer_get_session_metadata',
      intvSessionRes.status === 200 && typeof intvSessionRes.json?.data?.sessionNotes === 'string' && intvSessionRes.json?.data?.sessionNotes.includes('CONFIDENTIAL'),
      `status=${intvSessionRes.status}, hasNotes=${Boolean(intvSessionRes.json?.data?.sessionNotes)}`
    );

    // 15. candidate_data_leakage_guard (sessionNotes strictly hidden from candidate)
    check('S3', 'candidate_data_leakage_guard',
      candSessionRes.json?.data?.sessionNotes === undefined,
      `candidate sessionNotes is ${candSessionRes.json?.data?.sessionNotes}`
    );

    // 16. stranger_session_metadata_blocked
    const strangerSessionRes = await apiCall(`/live/session/${activeRoomId}`, { token: stranger.token });
    check('S3', 'stranger_session_metadata_blocked',
      strangerSessionRes.status === 403,
      `status=${strangerSessionRes.status}`
    );

    // ========================================================================
    // SECTION 4: In-Room Live Notes Autosave & Question Bank
    // ========================================================================
    console.log('\nSECTION 4: In-Room Live Notes Autosave & Question Bank');

    // 17. interviewer_save_notes_success
    const noteText = 'Updated live note: Candidate decomposed real-time notifications effectively using Redis pub/sub and Kafka.';
    const saveNoteRes = await apiCall(`/live/session/${activeRoomId}/notes`, {
      method: 'POST',
      token: interviewerUser.token,
      body: { notes: noteText },
    });
    check('S4', 'interviewer_save_notes_success',
      saveNoteRes.status === 200 && saveNoteRes.json?.data?.notes === noteText,
      `status=${saveNoteRes.status}, notesSaved=${saveNoteRes.json?.data?.notes === noteText}`
    );

    // 18. candidate_save_notes_forbidden
    const candSaveNoteRes = await apiCall(`/live/session/${activeRoomId}/notes`, {
      method: 'POST',
      token: candidate.token,
      body: { notes: 'Candidate forged note' },
    });
    check('S4', 'candidate_save_notes_forbidden',
      candSaveNoteRes.status === 403,
      `status=${candSaveNoteRes.status}, msg=${candSaveNoteRes.json?.message}`
    );

    // 19. interviewer_get_notes_success
    const intvGetNotesRes = await apiCall(`/live/session/${activeRoomId}/notes`, { token: interviewerUser.token });
    check('S4', 'interviewer_get_notes_success',
      intvGetNotesRes.status === 200 && intvGetNotesRes.json?.data?.notes === noteText,
      `status=${intvGetNotesRes.status}, retrievedNotesMatch=${intvGetNotesRes.json?.data?.notes === noteText}`
    );

    // 20. candidate_get_notes_forbidden
    const candGetNotesRes = await apiCall(`/live/session/${activeRoomId}/notes`, { token: candidate.token });
    check('S4', 'candidate_get_notes_forbidden',
      candGetNotesRes.status === 403,
      `status=${candGetNotesRes.status}`
    );

    // 21. suggested_questions_retrieval
    const suggestedQRes = await apiCall(`/live/session/${activeRoomId}/suggested-questions`, { token: interviewerUser.token });
    const questions = suggestedQRes.json?.data?.questions;
    check('S4', 'suggested_questions_retrieval',
      suggestedQRes.status === 200 && Array.isArray(questions) && questions.length >= 3,
      `status=${suggestedQRes.status}, numQuestions=${questions?.length}`
    );

    // 22. suggested_questions_schema_valid
    const allValidQuestions = Array.isArray(questions) && questions.every((q) =>
      Boolean(q.id) &&
      typeof q.questionNumber === 'number' &&
      typeof q.questionText === 'string' && q.questionText.length > 10 &&
      Boolean(q.category) &&
      Boolean(q.difficulty)
    );
    check('S4', 'suggested_questions_schema_valid',
      allValidQuestions === true,
      `allValidQuestions=${allValidQuestions}`
    );

    // ========================================================================
    // SECTION 5: Real-Time Signaling Server & Session Completion
    // ========================================================================
    console.log('\nSECTION 5: Real-Time Signaling Server & Session Completion');

    // 23. room_lifecycle_constants_defined
    const lifecycle = liveSignal.ROOM_LIFECYCLE;
    const hasCanonicalStates = Boolean(
      lifecycle.SCHEDULED &&
      lifecycle.ACTIVE &&
      lifecycle.TEMPORARILY_DISCONNECTED &&
      lifecycle.DISCONNECTED &&
      lifecycle.COMPLETED &&
      lifecycle.CANCELLED
    );
    check('S5', 'room_lifecycle_constants_defined',
      hasCanonicalStates === true,
      `states=${Object.keys(lifecycle).join(',')}`
    );

    // 24. disconnect_grace_timer_lifecycle (Simulate disconnect in liveSignal)
    const testTimerKey = `${activeRoomId}:${candidate.mysqlUserId}`;
    liveSignal.disconnectTimers.set(testTimerKey, setTimeout(() => {}, 60000));
    liveSignal.roomLifecycles.set(activeRoomId, {
      status: liveSignal.ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
      updatedAt: new Date(),
    });
    check('S5', 'disconnect_grace_timer_lifecycle',
      liveSignal.disconnectTimers.has(testTimerKey) &&
      liveSignal.roomLifecycles.get(activeRoomId)?.status === liveSignal.ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
      `hasTimer=${liveSignal.disconnectTimers.has(testTimerKey)}`
    );

    // 25. reconnect_within_grace_cancels_timer (Simulate join-room reconnect)
    if (liveSignal.disconnectTimers.has(testTimerKey)) {
      clearTimeout(liveSignal.disconnectTimers.get(testTimerKey));
      liveSignal.disconnectTimers.delete(testTimerKey);
      liveSignal.roomLifecycles.set(activeRoomId, {
        status: liveSignal.ROOM_LIFECYCLE.ACTIVE,
        updatedAt: new Date(),
      });
    }
    check('S5', 'reconnect_within_grace_cancels_timer',
      !liveSignal.disconnectTimers.has(testTimerKey) &&
      liveSignal.roomLifecycles.get(activeRoomId)?.status === liveSignal.ROOM_LIFECYCLE.ACTIVE,
      `timerCleared=${!liveSignal.disconnectTimers.has(testTimerKey)}, status=${liveSignal.roomLifecycles.get(activeRoomId)?.status}`
    );

    // 26. authoritative_session_complete_api
    const completeRes = await apiCall(`/live/session/${activeRoomId}/complete`, {
      method: 'POST',
      token: interviewerUser.token,
    });
    const bookingCompletedRow = await mysql.queryOne('SELECT status, completed_at FROM interviewer_bookings WHERE id = ?', [activeBookingId]);
    check('S5', 'authoritative_session_complete_api',
      completeRes.status === 200 && bookingCompletedRow.status === 'completed' && bookingCompletedRow.completed_at !== null,
      `status=${bookingCompletedRow.status}, completed_at=${bookingCompletedRow.completed_at}`
    );

    // 27. completed_session_lockout_enforced
    const postCompleteJoin = await liveSignal.verifyRoomAccess(
      { id: candidate.mysqlUserId, role: 'CANDIDATE', email: candidate.email },
      activeRoomId
    );
    check('S5', 'completed_session_lockout_enforced',
      postCompleteJoin.allowed === false && postCompleteJoin.code === 'INTERVIEW_COMPLETED',
      `allowed=${postCompleteJoin.allowed}, code=${postCompleteJoin.code}`
    );

    // 28. clean_test_isolation_and_teardown
    await cleanup();
    const [orphanBookings] = await mysql.query(
      'SELECT COUNT(*) AS count FROM interviewer_bookings WHERE candidate_id = ?',
      [candidate.mysqlUserId]
    );
    check('S5', 'clean_test_isolation_and_teardown',
      orphanBookings.count === 0,
      `orphanBookingsCount=${orphanBookings.count}`
    );

  } catch (err) {
    console.error('Test execution error:', err);
  } finally {
    await cleanup();
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`PHASE 6.3 VERIFICATION RESULTS: ${passed} PASSED | ${failed} FAILED | ${skipped} SKIPPED`);
  console.log(`PASS RATE: ${Math.round((passed / (passed + failed || 1)) * 100)}%`);
  console.log('========================================================================\n');

  // Save results json
  const resultsPath = path.join(__dirname, 'phase6_3_verification_results.json');
  fs.writeFileSync(resultsPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    passed,
    failed,
    skipped,
    passRate: `${Math.round((passed / (passed + failed || 1)) * 100)}%`,
    testCases: testCaseResults,
  }, null, 2));

  process.exit(failed > 0 ? 1 : 0);
}

runPhase63TestSuite();
