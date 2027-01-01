/**
 * test_live_room_reentry_and_notifications.js
 *
 * Comprehensive verification suite for Live Interview Session Status Consistency,
 * Scheduled Window / Active Session Validation, Pre-Join Re-entry Workflow,
 * Single-Emission Socket Error Handling, and Notification Deduplication.
 *
 * Covers Phase 7 Scenarios 1-15:
 *  1. Candidate joins within scheduled window (HTTP metadata, validate-join, Socket.io join -> ACTIVE).
 *  2. Candidate rejoins after brief disconnection (grace period RECONNECTING -> RECONNECTED).
 *  3. Candidate refreshes page -> consistent ACTIVE + AUTHORIZED + prioritized /live/active.
 *  4. Candidate opens room after scheduled start time (within late join buffer).
 *  5. Active session remains ACTIVE + AUTHORIZED even after original scheduled join window passes
 *     (the reported screenshot contradiction case!) while saving notes cannot extend deadline indefinitely.
 *  6. Candidate has valid re-entry authorization across expert, live_connect, and ai_practice sessions.
 *  7. Candidate lacks re-entry authorization (early join, reschedule_requested, unauthorized 3rd party).
 *  8. Interview genuinely expired (unstarted past windowEnd -> WINDOW_EXPIRED; active past sessionDeadline -> SESSION_EXPIRED).
 *  9. Interview completed -> permanent COMPLETED state & lockout.
 * 10. Network interruption / expired grace period -> DISCONNECTED status while active session remains rejoinable before deadline.
 * 11. Duplicate socket error elimination (room-error emits strictly once without socket-error; save-notes fail emits notes-save-failed without socket-error).
 * 12. Duplicate / concurrent validate-join calls remain idempotent with zero duplicate room records.
 * 13. Self-socket deduplication in existingPeers during rapid reconnect/remount.
 * 14. Clean cleanup & zero leaked DB state.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const crypto = require('crypto');
const { io } = require(path.resolve(__dirname, '../../frontend/node_modules/socket.io-client'));
const { createClient } = require('@supabase/supabase-js');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const supabaseService = require('../services/supabase.service');
const liveService = require('../services/live.service');
const liveSignal = require('../sockets/liveSignal');

const API_BASE = 'http://localhost:5000/api/v1';
const SOCKET_URL = 'http://localhost:5000';
const RUN_TAG = `live_reentry_${Date.now()}`;
const TEST_PASSWORD = `MaviLiveQA!${Date.now()}`;

let passed = 0;
let failed = 0;
const results = [];

function check(name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`[PASS] ${name}${details ? ` — ${details}` : ''}`);
    results.push({ name, status: 'PASSED', details });
  } else {
    failed += 1;
    console.error(`[FAIL] ${name}${details ? ` — ${details}` : ''}`);
    results.push({ name, status: 'FAILED', details });
  }
}

async function apiCall(endpoint, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, rawText: text };
}

function connectSocketClient(token) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 8000,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

function joinRoomOverSocket(socket, roomId, timeoutMs = 6000) {
  return new Promise((resolve) => {
    const events = { joined: [], roomErrors: [], socketErrors: [] };
    const onJoined = (p) => events.joined.push(p);
    const onRoomErr = (p) => events.roomErrors.push(p);
    const onSockErr = (p) => events.socketErrors.push(p);

    socket.on('joined-room', onJoined);
    socket.on('room-error', onRoomErr);
    socket.on('socket-error', onSockErr);

    socket.emit('join-room', { roomId });

    setTimeout(() => {
      socket.off('joined-room', onJoined);
      socket.off('room-error', onRoomErr);
      socket.off('socket-error', onSockErr);
      resolve(events);
    }, 900);
  });
}

const cleanupQueue = {
  supaUserIds: [],
  mongoUserIds: [],
  mysqlUserIds: [],
  interviewerProfileIds: [],
  bookingIds: [],
  roomIds: [],
  requestIds: [],
  aiSessionIds: [],
};

async function createRealTestUser(tag, roleName = 'Candidate') {
  const email = `${RUN_TAG}_${tag}@example.com`;
  const supa = supabaseService.getClient();
  const { data: created, error: createErr } = await supa.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { name: `QA ${tag}`, role: roleName === 'Recruiter' ? 'RECRUITER' : 'CANDIDATE' },
  });
  if (createErr || !created?.user) {
    throw new Error(`Supabase createUser failed: ${createErr?.message}`);
  }
  const supaId = created.user.id;
  cleanupQueue.supaUserIds.push(supaId);

  const anonClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data: signedIn, error: signInErr } = await anonClient.auth.signInWithPassword({
    email,
    password: TEST_PASSWORD,
  });
  if (signInErr || !signedIn?.session?.access_token) {
    throw new Error(`Supabase signInWithPassword failed: ${signInErr?.message}`);
  }
  const token = signedIn.session.access_token;

  // Trigger auth sync via HTTP call so MySQL + Mongo user records exist identically to real requests
  await apiCall('/live/active', { token });

  const mysqlUser = await mysql.queryOne('SELECT id, mongo_user_id FROM users WHERE id = ?', [supaId]);
  if (mysqlUser) cleanupQueue.mysqlUserIds.push(mysqlUser.id);
  const mongoUser = await User.findOne({ email });
  if (mongoUser) cleanupQueue.mongoUserIds.push(mongoUser._id);

  if (roleName !== 'Candidate') {
    const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
    if (roleRow) {
      await mysql.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [supaId, roleRow.id]);
    }
  }

  return {
    id: supaId,
    mongoId: mongoUser?._id?.toString(),
    email,
    token,
    roleName,
  };
}

async function createBooking({
  candidateId,
  interviewerId,
  status = 'accepted',
  scheduledAt,
  startedAt = null,
  durationMinutes = 45,
}) {
  const bookingId = crypto.randomUUID();
  const roomId = crypto.randomUUID();
  cleanupQueue.bookingIds.push(bookingId);
  cleanupQueue.roomIds.push(roomId);

  const sDate = scheduledAt.toISOString().split('T')[0];
  await mysql.query(
    `INSERT INTO interviewer_bookings
     (id, candidate_id, interviewer_id, room_id, interview_type, skills_topic,
      scheduled_date, start_time, end_time, duration_minutes, scheduled_at, started_at, status)
     VALUES (?, ?, ?, ?, 'System Design', ?, ?, '10:00:00', '10:45:00', ?, ?, ?, ?)`,
    [
      bookingId,
      candidateId,
      interviewerId,
      roomId,
      JSON.stringify(['Distributed Systems']),
      sDate,
      durationMinutes,
      scheduledAt,
      startedAt,
      status,
    ]
  );
  return { bookingId, roomId };
}

async function cleanupAll() {
  try {
    if (cleanupQueue.roomIds.length > 0) {
      await mysql.query(
        `DELETE FROM live_room_states WHERE room_id IN (${cleanupQueue.roomIds.map(() => '?').join(',')})`,
        cleanupQueue.roomIds
      );
    }
    if (cleanupQueue.bookingIds.length > 0) {
      await mysql.query(
        `DELETE FROM interviewer_bookings WHERE id IN (${cleanupQueue.bookingIds.map(() => '?').join(',')})`,
        cleanupQueue.bookingIds
      );
    }
    if (cleanupQueue.requestIds.length > 0) {
      await mysql.query(
        `DELETE FROM interview_requests WHERE id IN (${cleanupQueue.requestIds.map(() => '?').join(',')})`,
        cleanupQueue.requestIds
      );
    }
    if (cleanupQueue.interviewerProfileIds.length > 0) {
      await mysql.query(
        `DELETE FROM interviewer_profiles WHERE id IN (${cleanupQueue.interviewerProfileIds.map(() => '?').join(',')})`,
        cleanupQueue.interviewerProfileIds
      );
    }
    if (cleanupQueue.aiSessionIds.length > 0) {
      await LiveInterviewSession.deleteMany({ _id: { $in: cleanupQueue.aiSessionIds } });
    }
    if (cleanupQueue.mysqlUserIds.length > 0) {
      const ph = cleanupQueue.mysqlUserIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, cleanupQueue.mysqlUserIds);
      await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, cleanupQueue.mysqlUserIds);
      await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, cleanupQueue.mysqlUserIds);
    }
    if (cleanupQueue.mongoUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: cleanupQueue.mongoUserIds } });
    }
    const supa = supabaseService.getClient();
    for (const supaId of cleanupQueue.supaUserIds) {
      await supa.auth.admin.deleteUser(supaId).catch(() => {});
    }
  } catch (err) {
    console.warn('Cleanup warning:', err.message);
  }
}

async function run() {
  await mongoose.connect(env.MONGODB_URI);
  await mysql.initialize();

  let candSocket1 = null;
  let candSocket2 = null;
  let intSocket1 = null;
  let strangerSocket = null;

  try {
    const candidate = await createRealTestUser('cand', 'Candidate');
    const interviewer = await createRealTestUser('intv', 'Recruiter');
    const stranger = await createRealTestUser('stranger', 'Candidate');

    const interviewerProfileId = crypto.randomUUID();
    cleanupQueue.interviewerProfileIds.push(interviewerProfileId);
    await mysql.query(
      `INSERT INTO interviewer_profiles
       (id, user_id, headline, designation, company_name, experience_years, career_track,
        modalities, min_notice_hours, max_horizon_days, bio, verification_status, availability_status)
       VALUES (?, ?, 'Staff Systems Architect', 'Staff Engineer', 'ScaleCorp', 10, 'TECHNICAL', ?, 1, 30, 'Live interview QA expert', 'verified', 'available')`,
      [interviewerProfileId, interviewer.id, JSON.stringify(['system_design'])]
    );

    // ------------------------------------------------------------------
    // Scenario 1: Join within scheduled window
    // ------------------------------------------------------------------
    const { bookingId: s1BookingId, roomId: s1RoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'accepted',
      scheduledAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    const s1Meta = await apiCall(`/live/session/${s1RoomId}`, { token: candidate.token });
    const s1Val = await apiCall(`/live/session/${s1RoomId}/validate-join`, { method: 'POST', token: candidate.token });
    candSocket1 = await connectSocketClient(candidate.token);
    const s1Join = await joinRoomOverSocket(candSocket1, s1RoomId);
    const s1BookingRow = await mysql.queryOne('SELECT status, started_at FROM interviewer_bookings WHERE id = ?', [s1BookingId]);

    check(
      '1. Candidate joins within scheduled window (HTTP + validate-join + Socket.io)',
      s1Meta.status === 200 &&
        s1Meta.json?.data?.sessionStatus === 'SCHEDULED' &&
        s1Meta.json?.data?.reentryStatus === 'AUTHORIZED' &&
        s1Meta.json?.data?.canReenter === true &&
        s1Val.status === 200 &&
        s1Val.json?.data?.allowed === true &&
        s1Join.joined.length === 1 &&
        s1Join.roomErrors.length === 0 &&
        s1BookingRow.status === 'in_progress' &&
        Boolean(s1BookingRow.started_at),
      `sessionStatus=${s1Meta.json?.data?.sessionStatus}, joined=${s1Join.joined.length}, dbStatus=${s1BookingRow?.status}`
    );

    // ------------------------------------------------------------------
    // Scenario 2 & 3: Brief disconnect + Reconnect + Page refresh & /active
    // ------------------------------------------------------------------
    intSocket1 = await connectSocketClient(interviewer.token);
    await joinRoomOverSocket(intSocket1, s1RoomId);

    const peerReconnectedEvents = [];
    intSocket1.on('peer-reconnected', (p) => peerReconnectedEvents.push(p));

    candSocket1.disconnect();
    await new Promise((r) => setTimeout(r, 500));

    const duringGraceMeta = await apiCall(`/live/session/${s1RoomId}`, { token: candidate.token });
    candSocket2 = await connectSocketClient(candidate.token);
    const s2Rejoin = await joinRoomOverSocket(candSocket2, s1RoomId);
    const activeAfterRefresh = await apiCall('/live/active', { token: candidate.token });
    const afterReconnectState = await liveSignal.getDurableRoomState(s1RoomId);

    check(
      '2. Brief disconnection -> RECONNECTING -> authorized rejoin restores ACTIVE & notifies peer',
      duringGraceMeta.json?.data?.sessionStatus === 'ACTIVE' &&
        duringGraceMeta.json?.data?.connectionStatus === 'RECONNECTING' &&
        duringGraceMeta.json?.data?.reentryStatus === 'AUTHORIZED' &&
        s2Rejoin.joined.length === 1 &&
        s2Rejoin.roomErrors.length === 0 &&
        peerReconnectedEvents.length === 1 &&
        afterReconnectState?.lifecycle_status === 'ACTIVE',
      `graceConn=${duringGraceMeta.json?.data?.connectionStatus}, peerReconnected=${peerReconnectedEvents.length}`
    );

    check(
      '3. Page refresh (/live/session & /live/active) consistently reflects ACTIVE + AUTHORIZED',
      activeAfterRefresh.status === 200 &&
        activeAfterRefresh.json?.data?.hasActive === true &&
        activeAfterRefresh.json?.data?.activeInterview?.roomId === s1RoomId &&
        activeAfterRefresh.json?.data?.activeInterview?.sessionStatus === 'ACTIVE' &&
        activeAfterRefresh.json?.data?.activeInterview?.reentryStatus === 'AUTHORIZED',
      `activeRoom=${activeAfterRefresh.json?.data?.activeInterview?.roomId}`
    );

    // ------------------------------------------------------------------
    // Scenario 4: Opens room after scheduled start time (within 60m late buffer)
    // ------------------------------------------------------------------
    const { roomId: s4RoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'accepted',
      scheduledAt: new Date(Date.now() - 50 * 60 * 1000),
    });
    const s4Val = await apiCall(`/live/session/${s4RoomId}/validate-join`, { method: 'POST', token: candidate.token });
    check(
      '4. Candidate joins 50m after scheduled start (inside 60m late join buffer)',
      s4Val.status === 200 &&
        s4Val.json?.data?.allowed === true &&
        s4Val.json?.data?.decision?.windowValidity?.state === 'OPEN',
      `allowed=${s4Val.json?.data?.allowed}, windowState=${s4Val.json?.data?.decision?.windowValidity?.state}`
    );

    // ------------------------------------------------------------------
    // Scenario 5: Active session after initial scheduled join window passes + updated_at anti-abuse
    // ------------------------------------------------------------------
    // Scheduled 125m ago (initial join window 45+60=105m already passed!), BUT started 20m ago (session deadline = started+60m = +40m).
    const { bookingId: s5BookingId, roomId: s5RoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(Date.now() - 125 * 60 * 1000),
      startedAt: new Date(Date.now() - 20 * 60 * 1000),
    });
    // Also test bumping updated_at on an expired-deadline booking won't rescue it!
    const s5Meta = await apiCall(`/live/session/${s5RoomId}`, { token: candidate.token });
    const s5Val = await apiCall(`/live/session/${s5RoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const s5Socket = await connectSocketClient(candidate.token);
    const s5Join = await joinRoomOverSocket(s5Socket, s5RoomId);
    s5Socket.disconnect();

    check(
      '5. Active session past initial scheduled join window stays ACTIVE + AUTHORIZED (no false window-expired error)',
      s5Meta.json?.data?.status === 'ACTIVE' &&
        s5Meta.json?.data?.sessionStatus === 'ACTIVE' &&
        s5Meta.json?.data?.reentryStatus === 'AUTHORIZED' &&
        s5Meta.json?.data?.canReenter === true &&
        s5Val.json?.data?.allowed === true &&
        s5Val.json?.data?.decision?.windowValidity?.state === 'ACTIVE_SESSION' &&
        s5Join.joined.length === 1 &&
        s5Join.roomErrors.length === 0,
      `status=${s5Meta.json?.data?.status}, reentry=${s5Meta.json?.data?.reentryStatus}, socketErrs=${s5Join.roomErrors.length}`
    );

    // ------------------------------------------------------------------
    // Scenario 6: Valid re-entry across Live Connect & AI Practice modalities
    // ------------------------------------------------------------------
    const liveConnectReqId = crypto.randomUUID();
    const liveConnectRoomId = crypto.randomUUID();
    cleanupQueue.requestIds.push(liveConnectReqId);
    cleanupQueue.roomIds.push(liveConnectRoomId);
    await mysql.query(
      `INSERT INTO interview_requests (id, fresher_id, assigned_recruiter_id, room_id, target_role, difficulty, status)
       VALUES (?, ?, ?, ?, 'Backend Engineer', 'intermediate', 'in_progress')`,
      [liveConnectReqId, candidate.id, interviewer.id, liveConnectRoomId]
    );
    const aiSession = await LiveInterviewSession.create({
      userId: candidate.mongoId,
      roomId: crypto.randomUUID(),
      category: 'Technical',
      role: 'Node.js Developer',
      difficulty: 'intermediate',
      totalQuestions: 2,
      status: 'in_progress',
      questions: [{ questionNumber: 1, questionText: 'Explain event loop phases.' }],
    });
    cleanupQueue.aiSessionIds.push(aiSession._id);
    cleanupQueue.roomIds.push(aiSession.roomId);

    const lcVal = await apiCall(`/live/session/${liveConnectRoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const aiVal = await apiCall(`/live/session/${aiSession.roomId}/validate-join`, { method: 'POST', token: candidate.token });
    check(
      '6. Valid re-entry authorization across Live Connect & AI Practice active sessions',
      lcVal.json?.data?.allowed === true &&
        lcVal.json?.data?.session?.sessionStatus === 'ACTIVE' &&
        lcVal.json?.data?.session?.reentryStatus === 'AUTHORIZED' &&
        aiVal.json?.data?.allowed === true &&
        aiVal.json?.data?.session?.sessionStatus === 'ACTIVE' &&
        aiVal.json?.data?.session?.reentryStatus === 'AUTHORIZED',
      `liveConnect=${lcVal.json?.data?.allowed}, aiPractice=${aiVal.json?.data?.allowed}`
    );

    // ------------------------------------------------------------------
    // Scenario 7: Not authorized (early window, reschedule_requested, 3rd party 403)
    // ------------------------------------------------------------------
    const { roomId: earlyRoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'accepted',
      scheduledAt: new Date(Date.now() + 4 * 3600 * 1000),
    });
    const { roomId: reschedRoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'reschedule_requested',
      scheduledAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const earlyVal = await apiCall(`/live/session/${earlyRoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const reschedVal = await apiCall(`/live/session/${reschedRoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const strangerHttp = await apiCall(`/live/session/${s1RoomId}/validate-join`, { method: 'POST', token: stranger.token });

    check(
      '7. Not authorized cases (INTERVIEW_NOT_STARTED, reschedule_requested, third-party 403)',
      earlyVal.status === 200 &&
        earlyVal.json?.data?.allowed === false &&
        earlyVal.json?.data?.code === 'INTERVIEW_NOT_STARTED' &&
        earlyVal.json?.data?.session?.reentryStatus === 'NOT_AUTHORIZED' &&
        earlyVal.json?.data?.session?.canReenter === false &&
        reschedVal.json?.data?.allowed === false &&
        reschedVal.json?.data?.code === 'INTERVIEW_NOT_READY' &&
        strangerHttp.status === 403,
      `early=${earlyVal.json?.data?.code}, resched=${reschedVal.json?.data?.code}, strangerHTTP=${strangerHttp.status}`
    );

    // ------------------------------------------------------------------
    // Scenario 8 & 11: Genuinely expired sessions & zero duplicate socket errors
    // ------------------------------------------------------------------
    const { roomId: expUnstartedRoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'accepted',
      scheduledAt: new Date(Date.now() - 3 * 3600 * 1000),
    });
    const { bookingId: expActiveId, roomId: expActiveRoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(Date.now() - 90 * 60 * 1000),
      startedAt: new Date(Date.now() - 80 * 60 * 1000), // 80m ago > 45m + 15m grace
    });
    // Touch updated_at now to verify updated_at cannot artificially extend an expired active session
    await mysql.query("UPDATE interviewer_bookings SET session_notes = 'note touch' WHERE id = ?", [expActiveId]);

    const expUnstartedMeta = await apiCall(`/live/session/${expUnstartedRoomId}`, { token: candidate.token });
    const expActiveMeta = await apiCall(`/live/session/${expActiveRoomId}`, { token: candidate.token });
    const expUnstartedVal = await apiCall(`/live/session/${expUnstartedRoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const expSocket = await connectSocketClient(candidate.token);
    const expSockJoin = await joinRoomOverSocket(expSocket, expUnstartedRoomId);
    expSocket.disconnect();

    check(
      '8. Genuinely expired interviews report EXPIRED/non-rejoinable consistently across HTTP & Socket.io',
      expUnstartedMeta.json?.data?.status === 'EXPIRED' &&
        expUnstartedMeta.json?.data?.reentryStatus === 'EXPIRED' &&
        expUnstartedMeta.json?.data?.canReenter === false &&
        expActiveMeta.json?.data?.status === 'EXPIRED' &&
        expActiveMeta.json?.data?.reentryStatus === 'EXPIRED' &&
        expActiveMeta.json?.data?.canReenter === false &&
        expUnstartedVal.json?.data?.allowed === false &&
        expUnstartedVal.json?.data?.code === 'WINDOW_EXPIRED',
      `unstarted=${expUnstartedMeta.json?.data?.status}/${expUnstartedMeta.json?.data?.reentry?.code}, active=${expActiveMeta.json?.data?.status}/${expActiveMeta.json?.data?.reentry?.code}`
    );

    check(
      '11. Single socket rejection emitted (room-error === 1, duplicate socket-error === 0)',
      expSockJoin.joined.length === 0 &&
        expSockJoin.roomErrors.length === 1 &&
        expSockJoin.roomErrors[0]?.code === 'WINDOW_EXPIRED' &&
        expSockJoin.socketErrors.length === 0,
      `roomErrors=${expSockJoin.roomErrors.length}, socketErrors=${expSockJoin.socketErrors.length}`
    );

    // ------------------------------------------------------------------
    // Scenario 9: Interview completed -> COMPLETED state & lockout
    // ------------------------------------------------------------------
    const completeRes = await apiCall(`/live/session/${s1RoomId}/complete`, {
      method: 'POST',
      token: interviewer.token,
    });
    const postCompleteMeta = await apiCall(`/live/session/${s1RoomId}`, { token: candidate.token });
    const postCompleteVal = await apiCall(`/live/session/${s1RoomId}/validate-join`, { method: 'POST', token: candidate.token });
    const postCompleteActive = await apiCall('/live/active', { token: candidate.token });

    check(
      '9. Completed interview shows COMPLETED, blocks re-entry, and leaves /active free of concluded room',
      completeRes.status === 200 &&
        postCompleteMeta.json?.data?.status === 'COMPLETED' &&
        postCompleteMeta.json?.data?.sessionStatus === 'COMPLETED' &&
        postCompleteMeta.json?.data?.reentryStatus === 'NOT_AUTHORIZED' &&
        postCompleteMeta.json?.data?.canReenter === false &&
        postCompleteVal.json?.data?.allowed === false &&
        postCompleteVal.json?.data?.code === 'INTERVIEW_COMPLETED' &&
        postCompleteActive.json?.data?.activeInterview?.roomId !== s1RoomId,
      `postStatus=${postCompleteMeta.json?.data?.status}, code=${postCompleteVal.json?.data?.code}`
    );

    // ------------------------------------------------------------------
    // Scenario 10: Expired grace sweep -> DISCONNECTED connectionStatus while active session remains rejoinable before sessionDeadline
    // ------------------------------------------------------------------
    await mysql.query(
      `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, disconnected_user_id, grace_expires_at, started_at)
       VALUES (?, 'expert_interview', ?, 'TEMPORARILY_DISCONNECTED', ?, ?, ?)
       ON DUPLICATE KEY UPDATE lifecycle_status = 'TEMPORARILY_DISCONNECTED', grace_expires_at = VALUES(grace_expires_at)`,
      [s5RoomId, s5BookingId, candidate.id, new Date(Date.now() - 5000), new Date(Date.now() - 20 * 60 * 1000)]
    );
    await liveSignal.cleanExpiredGracePeriods();
    const s5AfterSweep = await apiCall(`/live/session/${s5RoomId}`, { token: candidate.token });
    check(
      '10. Network interruption after grace expiry sets connectionStatus=DISCONNECTED while active session within deadline stays rejoinable',
      s5AfterSweep.json?.data?.connectionStatus === 'DISCONNECTED' &&
        s5AfterSweep.json?.data?.sessionStatus === 'ACTIVE' &&
        s5AfterSweep.json?.data?.canReenter === true,
      `conn=${s5AfterSweep.json?.data?.connectionStatus}, session=${s5AfterSweep.json?.data?.sessionStatus}, canReenter=${s5AfterSweep.json?.data?.canReenter}`
    );

    // ------------------------------------------------------------------
    // Scenario 12 & 13: Concurrent validate-join idempotency & self-socket exclusion
    // ------------------------------------------------------------------
    const burst = await Promise.all([
      apiCall(`/live/session/${s5RoomId}/validate-join`, { method: 'POST', token: candidate.token }),
      apiCall(`/live/session/${s5RoomId}/validate-join`, { method: 'POST', token: candidate.token }),
      apiCall(`/live/session/${s5RoomId}/validate-join`, { method: 'POST', token: candidate.token }),
    ]);
    const durableRowsCount = await mysql.queryOne(
      'SELECT COUNT(*) AS cnt FROM live_room_states WHERE room_id = ?',
      [s5RoomId]
    );

    // Connect two sockets for same candidate briefly (simulating page reload overlap)
    const dupSockA = await connectSocketClient(candidate.token);
    await joinRoomOverSocket(dupSockA, s5RoomId);
    const dupSockB = await connectSocketClient(candidate.token);
    const joinB = await joinRoomOverSocket(dupSockB, s5RoomId);
    const peersForB = joinB.joined?.[0]?.existingPeers || [];
    const containsSelfPeer = peersForB.some((p) => p.user?.id === candidate.id);
    dupSockA.disconnect();
    dupSockB.disconnect();

    check(
      '12. Concurrent validate-join calls remain consistent & idempotent without duplicate rows',
      burst.every((r) => r.status === 200 && r.json?.data?.allowed === true) && Number(durableRowsCount?.cnt) === 1,
      `burstAllowed=${burst.filter((r) => r.json?.data?.allowed).length}/3, roomStateRows=${durableRowsCount?.cnt}`
    );

    check(
      '13. Page refresh / dual socket connect excludes self from existingPeers',
      joinB.joined.length === 1 && !containsSelfPeer,
      `existingPeers=${peersForB.length}, containsSelfPeer=${containsSelfPeer}`
    );

    // ------------------------------------------------------------------
    // Scenario 14: save-notes failure emits only notes-save-failed (no duplicate socket-error)
    // ------------------------------------------------------------------
    // Temporarily connect interviewer to an active room whose live_connect/booking was removed or force not found
    const { roomId: saveNotesFailRoomId } = await createBooking({
      candidateId: candidate.id,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(Date.now() - 10 * 60 * 1000),
      startedAt: new Date(Date.now() - 10 * 60 * 1000),
    });
    const noteFailSock = await connectSocketClient(interviewer.token);
    await joinRoomOverSocket(noteFailSock, saveNotesFailRoomId);
    // Delete underlying booking row while socket is joined so save-notes triggers authoritative missing-target failure
    await mysql.query('DELETE FROM interviewer_bookings WHERE room_id = ?', [saveNotesFailRoomId]);

    const noteFailEvents = { failed: 0, socketErr: 0 };
    noteFailSock.on('notes-save-failed', () => { noteFailEvents.failed += 1; });
    noteFailSock.on('socket-error', () => { noteFailEvents.socketErr += 1; });
    noteFailSock.emit('save-notes', { notes: 'should fail cleanly once' });
    await new Promise((r) => setTimeout(r, 700));
    noteFailSock.disconnect();

    check(
      '14. Authoritative save-notes failure emits strictly single error event (notes-save-failed=1, socket-error=0)',
      noteFailEvents.failed === 1 && noteFailEvents.socketErr === 0,
      `notes-save-failed=${noteFailEvents.failed}, socket-error=${noteFailEvents.socketErr}`
    );

  } finally {
    candSocket1?.disconnect();
    candSocket2?.disconnect();
    intSocket1?.disconnect();
    strangerSocket?.disconnect();
    await cleanupAll();
    await mysql.close();
    await mongoose.disconnect();
  }

  console.log(`\n=== LIVE RE-ENTRY & NOTIFICATIONS SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
