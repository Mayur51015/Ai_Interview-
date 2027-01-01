/**
 * test_live_reentry_fix.js
 *
 * Focused regression suite for the active-session re-entry policy and duplicate
 * notification source:
 *   1. An in_progress session beyond its original join window is still authorized
 *      until its hard session deadline (started_at + duration + extension + grace).
 *   2. A session past that hard deadline is rejected as SESSION_EXPIRED.
 *   3. An accepted booking past its join window is rejected as WINDOW_EXPIRED.
 *   4. In-progress sessions within the window remain authorized.
 *   5. Admin retains the supervisory override.
 *   6. GET /live/session/:roomId and POST /live/session/:roomId/validate-join
 *      return consistent, authoritative status/re-entry decisions.
 *   7. GET /live/active never surfaces an expired-only booking as active.
 *   8. A rejected socket join emits exactly one room-error and zero socket-error.
 *
 * Run: node backend/scripts/test_live_reentry_fix.js
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const { Server } = require('socket.io');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const liveSignal = require('../sockets/liveSignal');
const { evaluateLiveAccess } = require('../services/liveAccess.service');
const supabaseService = require('../services/supabase.service');
const userSyncService = require('../services/userSync.service');

const ioClient = require(path.join(__dirname, '..', '..', 'frontend', 'node_modules', 'socket.io-client'));

const PORT = 5055;
const API_BASE = `http://localhost:${PORT}/api/v1`;
const RUN_TAG = `reentryfix_${Date.now()}`;
const SOCKET_TEST_PORT = 0;

let passed = 0;
let failed = 0;
const results = [];

function check(name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS ${name}${details ? ` — ${details}` : ''}`);
    results.push({ name, status: 'PASSED', details });
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${details ? ` — ${details}` : ''}`);
    results.push({ name, status: 'FAILED', details });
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
  return { status: res.status, json };
}

async function waitForServer(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${API_BASE}/live/ice-servers`);
      if (res.status) return;
    } catch {
      // Not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Timed out waiting for test backend');
}

const createdBookingIds = [];
const createdProfileIds = [];
const createdUserIds = [];

async function createTestUser(tag, role = 'CANDIDATE') {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `Test ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });

  const mysqlUserId = mongoUser._id.toString();
  createdUserIds.push(mysqlUserId);
  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [mysqlUserId, email, mysqlUserId]
  );
  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
    [crypto.randomUUID(), mysqlUserId, 'Test', tag]
  );

  const roleName = role === 'ADMIN' ? 'Admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
  const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
  if (roleRow) {
    await mysql.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [mysqlUserId, roleRow.id]);
  }

  return { mongoUser, mysqlUserId, email, token: makeToken(mongoUser, role), role };
}

async function createVerifiedInterviewerProfile(userObj) {
  const profileId = crypto.randomUUID();
  createdProfileIds.push(profileId);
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
  scheduledAt,
  durationMinutes = 45,
  startedAt = null,
}) {
  const bookingId = crypto.randomUUID();
  const roomId = crypto.randomUUID();
  const sDate = new Date(scheduledAt).toISOString().split('T')[0];
  createdBookingIds.push(bookingId);

  await mysql.query(
    `INSERT INTO interviewer_bookings
     (id, candidate_id, interviewer_id, room_id, interview_type, skills_topic,
      scheduled_date, start_time, end_time, duration_minutes, scheduled_at,
      preparation_notes, session_notes, status, started_at, updated_at)
     VALUES (?, ?, ?, ?, 'System Design Mock', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      bookingId,
      candidateId,
      interviewerId,
      roomId,
      JSON.stringify(['Microservices', 'Distributed Data']),
      sDate,
      '14:00:00',
      '14:45:00',
      durationMinutes,
      scheduledAt,
      'Candidate requested focus on multi-datacenter data replication.',
      null,
      status,
      startedAt,
    ]
  );

  return { bookingId, roomId };
}

async function startTestBackend() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (d) => {
    const text = d.toString();
    if (text.includes('Server running')) process.stdout.write(text);
  });
  child.stderr.on('data', (d) => process.stderr.write(d));

  await waitForServer();
  return child;
}

async function waitForSocketEvent(emitter, event, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      emitter.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);

    const handler = (payload) => {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      emitter.off(event, handler);
      resolve(payload);
    };

    emitter.on(event, handler);
  });
}

async function runSocketServerTests(activeRoomId, expiredRoomId, candidate) {
  // The full backend's socket middleware expects Supabase tokens. For this focused
  // test, stub the token resolution and attach the real live signal handlers to a
  // minimal HTTP server so we can assert the exact event emitted on rejection.
  const originalGetUser = supabaseService.getUser;
  const originalSyncUser = userSyncService.syncUser;

  supabaseService.getUser = async () => ({
    id: candidate.mysqlUserId,
    email: candidate.email,
    user_metadata: {},
    app_metadata: {},
  });
  userSyncService.syncUser = async () => ({
    id: candidate.mysqlUserId,
    _id: candidate.mongoUser._id,
    email: candidate.email,
    name: 'Test Candidate',
    role: 'user',
    roles: ['candidate'],
    status: 'active',
  });

  const httpServer = http.createServer();
  liveSignal.attachLiveSignal(httpServer);

  await new Promise((resolve) => httpServer.listen(SOCKET_TEST_PORT, resolve));
  const port = httpServer.address().port;

  try {
    const expiredSocket = ioClient(`http://localhost:${port}`, {
      auth: { token: 'test-token' },
      transports: ['websocket'],
    });

    const roomErrors = [];
    const socketErrors = [];
    expiredSocket.on('room-error', (payload) => roomErrors.push(payload));
    expiredSocket.on('socket-error', (payload) => socketErrors.push(payload));

    await new Promise((resolve) => expiredSocket.on('connect', resolve));
    expiredSocket.emit('join-room', { roomId: expiredRoomId });

    const rejection = await waitForSocketEvent(
      expiredSocket,
      'room-error',
      () => roomErrors.length > 0,
      3000
    );

    check(
      'socket rejection emits exactly one room-error',
      roomErrors.length === 1 && /expired/i.test(rejection.message),
      `room-error=${roomErrors.length}, socket-error=${socketErrors.length}`
    );
    check(
      'socket rejection emits no duplicate socket-error',
      socketErrors.length === 0,
      `socket-error=${socketErrors.length}`
    );

    expiredSocket.disconnect();

    const activeSocket = ioClient(`http://localhost:${port}`, {
      auth: { token: 'test-token' },
      transports: ['websocket'],
    });
    const activeErrors = [];
    let joinedCount = 0;
    activeSocket.on('room-error', (payload) => activeErrors.push(payload));
    activeSocket.on('socket-error', (payload) => activeErrors.push(payload));
    activeSocket.on('joined-room', (payload) => {
      if (payload && payload.roomId === activeRoomId) joinedCount += 1;
    });

    await new Promise((resolve) => activeSocket.on('connect', resolve));
    activeSocket.emit('join-room', { roomId: activeRoomId });

    const joined = await waitForSocketEvent(
      activeSocket,
      'joined-room',
      (payload) => payload && payload.roomId === activeRoomId,
      3000
    );

    check(
      'active session beyond join window is accepted over socket',
      Boolean(joined) && activeErrors.length === 0,
      `joined=${Boolean(joined)}, errors=${activeErrors.length}`
    );

    // Repeated rejoin must be idempotent: no duplicate session records and no errors.
    activeSocket.emit('join-room', { roomId: activeRoomId });
    await new Promise((resolve) => setTimeout(resolve, 700));
    check(
      'repeated rejoin is idempotent without socket errors',
      joinedCount === 2 && activeErrors.length === 0,
      `joined-events=${joinedCount}, errors=${activeErrors.length}`
    );

    activeSocket.disconnect();
  } finally {
    await new Promise((resolve) => httpServer.close(resolve));
    supabaseService.getUser = originalGetUser;
    userSyncService.syncUser = originalSyncUser;
  }
}

async function main() {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(env.MONGODB_URI);
  }

  let backendChild = null;

  try {
    backendChild = await startTestBackend();

    const candidate = await createTestUser('cand_active_beyond_window', 'CANDIDATE');
    const interviewer = await createTestUser('int_active_beyond_window', 'RECRUITER');
    const admin = await createTestUser('adm_expired', 'ADMIN');
    const expiredOnlyCandidate = await createTestUser('cand_expired_only', 'CANDIDATE');
    const interviewerProfileId = await createVerifiedInterviewerProfile(interviewer);

    const now = Date.now();

    // Active in_progress session: join window ended 15 minutes ago, but the
    // session started 10 minutes ago and has 45m + 15m grace remaining.
    const activeBeyond = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(now - 120 * 60 * 1000),
      durationMinutes: 45,
      startedAt: new Date(now - 10 * 60 * 1000),
    });

    // Genuinely expired active session: started 2h50m ago, deadline was 2h10m ago.
    const expiredSession = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(now - 3 * 60 * 60 * 1000),
      durationMinutes: 45,
      startedAt: new Date(now - 170 * 60 * 1000),
    });

    // Accepted booking long past the join window (never started).
    const expiredAccepted = await createTestBooking({
      candidateId: expiredOnlyCandidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'accepted',
      scheduledAt: new Date(now - 3 * 60 * 60 * 1000),
      durationMinutes: 45,
    });

    // Active in_progress within the original window.
    const activeWithinWindow = await createTestBooking({
      candidateId: candidate.mysqlUserId,
      interviewerId: interviewerProfileId,
      status: 'in_progress',
      scheduledAt: new Date(now - 5 * 60 * 1000),
      durationMinutes: 45,
      startedAt: new Date(now - 1 * 60 * 1000),
    });

    const decisionActiveBeyond = await evaluateLiveAccess({
      userId: candidate.mysqlUserId,
      userContext: candidate,
      roomId: activeBeyond.roomId,
    });
    check(
      'active in_progress beyond join window is authorized',
      decisionActiveBeyond.allowed === true &&
        decisionActiveBeyond.status === 'ACTIVE' &&
        decisionActiveBeyond.reentry?.authorized === true,
      `code=${decisionActiveBeyond.code}, status=${decisionActiveBeyond.status}`
    );
    check(
      'active session exposes a future hard session deadline',
      Boolean(decisionActiveBeyond.window?.sessionDeadline) &&
        new Date(decisionActiveBeyond.window.sessionDeadline).getTime() > now,
      `deadline=${decisionActiveBeyond.window?.sessionDeadline}`
    );

    const decisionExpiredSession = await evaluateLiveAccess({
      userId: candidate.mysqlUserId,
      userContext: candidate,
      roomId: expiredSession.roomId,
    });
    check(
      'active session past hard deadline is rejected as SESSION_EXPIRED',
      decisionExpiredSession.allowed === false &&
        decisionExpiredSession.code === 'SESSION_EXPIRED' &&
        decisionExpiredSession.status === 'EXPIRED',
      `code=${decisionExpiredSession.code}, status=${decisionExpiredSession.status}`
    );

    const decisionExpiredAccepted = await evaluateLiveAccess({
      userId: expiredOnlyCandidate.mysqlUserId,
      userContext: expiredOnlyCandidate,
      roomId: expiredAccepted.roomId,
    });
    check(
      'accepted booking past join window is rejected as WINDOW_EXPIRED',
      decisionExpiredAccepted.allowed === false &&
        decisionExpiredAccepted.code === 'WINDOW_EXPIRED' &&
        decisionExpiredAccepted.status === 'EXPIRED',
      `code=${decisionExpiredAccepted.code}, status=${decisionExpiredAccepted.status}`
    );

    const decisionActiveWithin = await evaluateLiveAccess({
      userId: candidate.mysqlUserId,
      userContext: candidate,
      roomId: activeWithinWindow.roomId,
    });
    check(
      'active in_progress within window remains authorized',
      decisionActiveWithin.allowed === true && decisionActiveWithin.status === 'ACTIVE',
      `code=${decisionActiveWithin.code}, status=${decisionActiveWithin.status}`
    );

    const decisionAdminOverride = await evaluateLiveAccess({
      userId: admin.mysqlUserId,
      userContext: admin,
      roomId: expiredAccepted.roomId,
    });
    check(
      'admin retains supervisory override outside window',
      decisionAdminOverride.allowed === true && decisionAdminOverride.role === 'admin',
      `code=${decisionAdminOverride.code}`
    );

    // HTTP: authoritative session and join decision
    const sessionResponse = await apiCall(`/live/session/${activeBeyond.roomId}`, { token: candidate.token });
    const sessionData = sessionResponse.json?.data;
    check(
      'GET /live/session returns ACTIVE and authorized for active beyond window',
      sessionResponse.status === 200 &&
        sessionData?.status === 'ACTIVE' &&
        sessionData?.canReenter === true &&
        sessionData?.reentry?.authorized === true,
      `status=${sessionData?.status}, canReenter=${sessionData?.canReenter}`
    );

    const expiredSessionResponse = await apiCall(`/live/session/${expiredSession.roomId}`, { token: candidate.token });
    const expiredSessionData = expiredSessionResponse.json?.data;
    check(
      'GET /live/session returns EXPIRED and not authorized for expired session',
      expiredSessionResponse.status === 200 &&
        expiredSessionData?.status === 'EXPIRED' &&
        expiredSessionData?.canReenter === false &&
        expiredSessionData?.reentry?.code === 'SESSION_EXPIRED',
      `status=${expiredSessionData?.status}, code=${expiredSessionData?.reentry?.code}`
    );

    const validateResponse = await apiCall(`/live/session/${activeBeyond.roomId}/validate-join`, {
      method: 'POST',
      token: candidate.token,
    });
    const validateData = validateResponse.json?.data;
    check(
      'POST validate-join returns explicit authorized decision for active beyond window',
      validateResponse.status === 200 &&
        validateData?.allowed === true &&
        validateData?.decision?.status === 'ACTIVE',
      `allowed=${validateData?.allowed}, code=${validateData?.code}`
    );

    const expiredValidateResponse = await apiCall(`/live/session/${expiredSession.roomId}/validate-join`, {
      method: 'POST',
      token: candidate.token,
    });
    const expiredValidateData = expiredValidateResponse.json?.data;
    check(
      'POST validate-join returns explicit denial for expired session',
      expiredValidateResponse.status === 200 &&
        expiredValidateData?.allowed === false &&
        expiredValidateData?.code === 'SESSION_EXPIRED',
      `allowed=${expiredValidateData?.allowed}, code=${expiredValidateData?.code}`
    );

    const activeOnlyResponse = await apiCall('/live/active', { token: expiredOnlyCandidate.token });
    const activeOnlyData = activeOnlyResponse.json?.data;
    check(
      'GET /live/active does not surface an expired-only booking',
      activeOnlyResponse.status === 200 &&
        activeOnlyData?.hasActive === false &&
        activeOnlyData?.activeInterview === null,
      `hasActive=${activeOnlyData?.hasActive}`
    );

    // Socket-level duplicate notification test
    await runSocketServerTests(activeBeyond.roomId, expiredSession.roomId, candidate);

    const bookingRows = await mysql.query(
      'SELECT COUNT(*) AS c FROM interviewer_bookings WHERE id = ?',
      [activeBeyond.bookingId]
    );
    const stateRows = await mysql.query(
      'SELECT COUNT(*) AS c FROM live_room_states WHERE room_id = ?',
      [activeBeyond.roomId]
    );
    check(
      'repeated rejoin creates no duplicate booking or room-state records',
      Number(bookingRows[0]?.c) === 1 && Number(stateRows[0]?.c) === 1,
      `bookings=${bookingRows[0]?.c}, roomStates=${stateRows[0]?.c}`
    );

    console.log('\n-----------------------------------------------------------------------');
    console.log(`RESULTS: ${passed} passed, ${failed} failed, ${results.length} total`);
    console.log('-----------------------------------------------------------------------');

    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Test run failed:', err);
    process.exitCode = 1;
  } finally {
    if (backendChild) backendChild.kill('SIGKILL');
    if (mongoose.connection.readyState === 1) {
      try {
        if (createdBookingIds.length > 0) {
          const bookingPh = createdBookingIds.map(() => '?').join(',');
          await mysql.query(
            `DELETE lr FROM live_room_states lr
             JOIN interviewer_bookings b ON b.room_id = lr.room_id
             WHERE b.id IN (${bookingPh})`,
            createdBookingIds
          );
          await mysql.query(`DELETE FROM interviewer_bookings WHERE id IN (${bookingPh})`, createdBookingIds);
        }
        if (createdProfileIds.length > 0) {
          const profilePh = createdProfileIds.map(() => '?').join(',');
          await mysql.query(`DELETE FROM interviewer_profiles WHERE id IN (${profilePh})`, createdProfileIds);
        }
        if (createdUserIds.length > 0) {
          const userPh = createdUserIds.map(() => '?').join(',');
          await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${userPh})`, createdUserIds);
          await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${userPh})`, createdUserIds);
          await mysql.query(`DELETE FROM users WHERE id IN (${userPh})`, createdUserIds);
        }
        await mongoose.disconnect();
      } catch (cleanupErr) {
        console.error('Cleanup warning:', cleanupErr.message);
      }
    }
    process.exit(process.exitCode || 0);
  }
}

main();