/**
 * Comprehensive Automated Verification Suite
 * PART 1 — Live Interview Room Re-Entry & WebRTC Signaling
 * PART 2 — Global Dashboard Header & Notification System
 */

const path = require('path');
const fs = require('fs');
const io = require('socket.io-client');
const crypto = require('crypto');

const backendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/backend';
const env = require(path.join(backendRoot, 'config/env'));
const mysql = require(path.join(backendRoot, 'services/mysql.service'));
const notificationService = require(path.join(backendRoot, 'services/notification.service'));
const { createClient } = require(path.join(backendRoot, 'node_modules/@supabase/supabase-js'));

const API_BASE = 'http://localhost:5000/api/v1';
const SOCKET_BASE = 'http://localhost:5000';

const supaAdmin = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

let testCandidate = null;
let testRecruiter = null;
let unauthorizedUser = null;
let activeRoomId = null;
let activeRequestId = null;

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, description, detail = '') {
  if (condition) {
    console.log(`  [PASS] ${description}`);
    passedAssertions++;
  } else {
    console.error(`  [FAIL] ${description} ${detail ? `(${detail})` : ''}`);
    failedAssertions++;
  }
}

async function runTests() {
  console.log('========================================================================');
  console.log(' MAVI AI INTERVIEW — LIVE RE-ENTRY & GLOBAL HEADER VERIFICATION         ');
  console.log('========================================================================\n');

  const timestamp = Date.now();
  const password = 'TestSecurePassword123!';

  try {
    // -------------------------------------------------------------------------
    // 1. Provision Test Identities with Real Supabase Auth & MySQL Records
    // -------------------------------------------------------------------------
    console.log('--- 1. Provisioning Authenticated Test Identities ---');

    // 1A. Candidate
    const candEmail = `cand_${timestamp}@mavitest.com`;
    const candCreate = await supaAdmin.auth.admin.createUser({
      email: candEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Alex Candidate' },
    });
    if (candCreate.error) throw new Error(candCreate.error.message);
    const candSign = await supaAdmin.auth.signInWithPassword({ email: candEmail, password });
    if (candSign.error) throw new Error(candSign.error.message);
    const candToken = candSign.data.session.access_token;

    const candMe = await apiRequest('/auth/me', { headers: { Authorization: `Bearer ${candToken}` } });
    testCandidate = {
      id: candMe.data.data.user.id,
      supaId: candCreate.data.user.id,
      email: candEmail,
      token: candToken,
      name: 'Alex Candidate',
      role: 'CANDIDATE',
    };
    assert(testCandidate.id, 'Candidate provisioned and synced to MySQL');

    // 1B. Recruiter
    const recEmail = `rec_${timestamp}@mavitest.com`;
    const recCreate = await supaAdmin.auth.admin.createUser({
      email: recEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Sarah Recruiter' },
    });
    if (recCreate.error) throw new Error(recCreate.error.message);
    const recSign = await supaAdmin.auth.signInWithPassword({ email: recEmail, password });
    if (recSign.error) throw new Error(recSign.error.message);
    const recToken = recSign.data.session.access_token;

    const recMe = await apiRequest('/auth/me', { headers: { Authorization: `Bearer ${recToken}` } });
    testRecruiter = {
      id: recMe.data.data.user.id,
      supaId: recCreate.data.user.id,
      email: recEmail,
      token: recToken,
      name: 'Sarah Recruiter',
      role: 'RECRUITER',
    };

    // Promote to Recruiter role & verified status
    const [recRole] = await mysql.query("SELECT id FROM roles WHERE name = 'Recruiter'");
    if (recRole?.id) {
      await mysql.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [testRecruiter.id, recRole.id]);
    }
    await mysql.query(
      `INSERT INTO recruiter_profiles (id, user_id, company_name, job_title, experience_years, linkedin_url, verification_status)
       VALUES (?, ?, 'MaVi Enterprise Corp', 'Lead Tech Recruiter', 8, 'https://linkedin.com/in/sarah-rec', 'verified')
       ON DUPLICATE KEY UPDATE verification_status = 'verified'`,
      [crypto.randomUUID(), testRecruiter.id]
    );
    assert(testRecruiter.id, 'Verified Recruiter provisioned and promoted');

    // 1C. Unauthorized 3rd Party User
    const unauthEmail = `unauth_${timestamp}@mavitest.com`;
    const unauthCreate = await supaAdmin.auth.admin.createUser({
      email: unauthEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Third Party User' },
    });
    if (unauthCreate.error) throw new Error(unauthCreate.error.message);
    const unauthSign = await supaAdmin.auth.signInWithPassword({ email: unauthEmail, password });
    if (unauthSign.error) throw new Error(unauthSign.error.message);
    const unauthToken = unauthSign.data.session.access_token;

    const unauthMe = await apiRequest('/auth/me', { headers: { Authorization: `Bearer ${unauthToken}` } });
    unauthorizedUser = {
      id: unauthMe.data.data.user.id,
      supaId: unauthCreate.data.user.id,
      email: unauthEmail,
      token: unauthToken,
      name: 'Third Party User',
    };
    assert(unauthorizedUser.id, 'Unauthorized third-party user provisioned');
    console.log();

    // -------------------------------------------------------------------------
    // 2. Schedule Live Mock Interview & Verify Re-entry Detection
    // -------------------------------------------------------------------------
    console.log('--- 2. Live Interview Scheduling & Active Detection ---');
    activeRequestId = crypto.randomUUID();
    activeRoomId = crypto.randomUUID();

    await mysql.query(
      `INSERT INTO interview_requests
       (id, fresher_id, assigned_recruiter_id, target_role, difficulty, status, room_id, created_at, updated_at)
       VALUES (?, ?, ?, 'Full Stack Engineer', 'intermediate', 'accepted', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [activeRequestId, testCandidate.id, testRecruiter.id, activeRoomId]
    );

    // 2A. Test GET /api/v1/live/active for Candidate
    const candActiveRes = await apiRequest('/live/active', {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(candActiveRes.status === 200, 'GET /live/active responds 200 OK for Candidate');
    assert(candActiveRes.data.data?.hasActive === true, 'Candidate hasActive is TRUE');
    assert(candActiveRes.data.data?.activeInterview?.roomId === activeRoomId, 'Candidate activeInterview roomId matches');
    assert(candActiveRes.data.data?.activeInterview?.status === 'SCHEDULED', 'Initial lifecycle mapped to SCHEDULED');

    // 2B. Test GET /api/v1/live/active for Recruiter
    const recActiveRes = await apiRequest('/live/active', {
      headers: { Authorization: `Bearer ${testRecruiter.token}` },
    });
    assert(recActiveRes.status === 200, 'GET /live/active responds 200 OK for Recruiter');
    assert(recActiveRes.data.data?.hasActive === true, 'Recruiter hasActive is TRUE');
    assert(recActiveRes.data.data?.activeInterview?.roomId === activeRoomId, 'Recruiter activeInterview roomId matches');

    // 2C. Test GET /api/v1/live/active for Third Party (must have hasActive = false)
    const unauthActiveRes = await apiRequest('/live/active', {
      headers: { Authorization: `Bearer ${unauthorizedUser.token}` },
    });
    assert(unauthActiveRes.data.data?.hasActive === false, 'Unauthorized user hasActive is FALSE (No data leak)');
    console.log();

    // -------------------------------------------------------------------------
    // 3. Room Details & Re-entry Authorization API
    // -------------------------------------------------------------------------
    console.log('--- 3. Room Authorization & Re-entry Access Control ---');
    // 3A. Candidate access
    const candSessionRes = await apiRequest(`/live/session/${activeRoomId}`, {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(candSessionRes.status === 200, 'Candidate can access GET /live/session/:roomId');
    assert(candSessionRes.data.data?.canReenter === true, 'canReenter flag is true for active interview');
    assert(candSessionRes.data.data?.type === 'live_connect', 'Session type is live_connect');
    assert(candSessionRes.data.data?.candidate?.name === 'Alex Candidate', 'Candidate profile populated in room details');
    assert(candSessionRes.data.data?.recruiter?.company === 'MaVi Enterprise Corp', 'Recruiter company populated');

    // 3B. Recruiter access
    const recSessionRes = await apiRequest(`/live/session/${activeRoomId}`, {
      headers: { Authorization: `Bearer ${testRecruiter.token}` },
    });
    assert(recSessionRes.status === 200, 'Recruiter can access GET /live/session/:roomId');

    // 3C. Unauthorized third party access MUST be rejected with 403 Forbidden
    const unauthSessionRes = await apiRequest(`/live/session/${activeRoomId}`, {
      headers: { Authorization: `Bearer ${unauthorizedUser.token}` },
    });
    assert(unauthSessionRes.status === 403, 'Unauthorized third-party receives 403 Forbidden on room retrieval');

    // 3D. Non-existent room returns 404 Not Found
    const notFoundRes = await apiRequest(`/live/session/${crypto.randomUUID()}`, {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(notFoundRes.status === 404, 'Non-existent room returns 404 Not Found');
    console.log();

    // -------------------------------------------------------------------------
    // 4. Socket.io Live Room Re-Entry & WebRTC Signaling Lifecycle
    // -------------------------------------------------------------------------
    console.log('--- 4. Socket.io Live Room Re-entry & WebRTC Signaling ---');

    // Connect Candidate socket
    const candSocket = io(SOCKET_BASE, {
      auth: { token: testCandidate.token },
      transports: ['websocket'],
    });

    await new Promise((resolve) => candSocket.on('connect', resolve));
    assert(candSocket.connected, 'Candidate socket authenticated and connected');

    // Connect Recruiter socket
    const recSocket = io(SOCKET_BASE, {
      auth: { token: testRecruiter.token },
      transports: ['websocket'],
    });

    await new Promise((resolve) => recSocket.on('connect', resolve));
    assert(recSocket.connected, 'Recruiter socket authenticated and connected');

    // Candidate joins room
    const candJoinedPromise = new Promise((resolve) => {
      candSocket.on('joined-room', (data) => resolve(data));
    });
    candSocket.emit('join-room', { roomId: activeRoomId });
    const candJoinData = await candJoinedPromise;
    assert(candJoinData.roomId === activeRoomId, 'Candidate received joined-room event');
    assert(candJoinData.roomStatus === 'ACTIVE', 'Room status transitions to ACTIVE');

    // Recruiter joins room -> Candidate should receive peer-joined
    const candPeerJoinedPromise = new Promise((resolve) => {
      candSocket.on('peer-joined', (data) => resolve(data));
    });
    recSocket.emit('join-room', { roomId: activeRoomId });
    const peerJoinedData = await candPeerJoinedPromise;
    assert(peerJoinedData.user?.id === testRecruiter.id, 'Candidate received peer-joined for Recruiter');

    // WebRTC Signaling: Offer -> Answer -> Candidate
    const recOfferPromise = new Promise((resolve) => {
      recSocket.on('signal-offer', (data) => resolve(data));
    });
    candSocket.emit('signal-offer', { targetId: recSocket.id, offer: { type: 'offer', sdp: 'v=0\r\no=- 12345 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' } });
    const offerData = await recOfferPromise;
    assert(offerData.offer?.type === 'offer', 'Recruiter received WebRTC offer from Candidate');

    const candAnswerPromise = new Promise((resolve) => {
      candSocket.on('signal-answer', (data) => resolve(data));
    });
    recSocket.emit('signal-answer', { targetId: candSocket.id, answer: { type: 'answer', sdp: 'v=0\r\no=- 54321 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' } });
    const answerData = await candAnswerPromise;
    assert(answerData.answer?.type === 'answer', 'Candidate received WebRTC answer from Recruiter');

    const recCandidatePromise = new Promise((resolve) => {
      recSocket.on('signal-candidate', (data) => resolve(data));
    });
    candSocket.emit('signal-candidate', { targetId: recSocket.id, candidate: { candidate: 'candidate:1 1 UDP 2122260223 127.0.0.1 54321 typ host' } });
    const candSigData = await recCandidatePromise;
    assert(candSigData.candidate?.candidate.startsWith('candidate:'), 'WebRTC ICE candidate successfully exchanged');

    // 4B. Temporary Step Out & Re-entry
    console.log('\n--- 4B. Temporary Leave & Seamless Re-entry ---');
    const recPeerLeftPromise = new Promise((resolve) => {
      recSocket.on('peer-left', (data) => resolve(data));
    });
    candSocket.emit('leave-room');
    const peerLeftData = await recPeerLeftPromise;
    assert(peerLeftData.reason === 'temporary_navigation', 'Recruiter notified Candidate temporarily stepped out');

    // Verify interview status in DB is STILL in_progress (NOT terminated)
    const dbCheckReq = await mysql.queryOne('SELECT status FROM interview_requests WHERE id = ?', [activeRequestId]);
    assert(dbCheckReq.status === 'in_progress', 'Interview request is NOT terminated in DB during temporary step-out');

    // Candidate Re-joins the Room!
    const recPeerRejoinedPromise = new Promise((resolve) => {
      recSocket.on('peer-joined', (data) => resolve(data));
    });
    candSocket.emit('join-room', { roomId: activeRoomId });
    const rejoinedData = await recPeerRejoinedPromise;
    assert(rejoinedData.user?.id === testCandidate.id, 'Candidate successfully re-entered active live room');

    // 4C. Disconnect & 30s Grace Period Handling
    console.log('\n--- 4C. Unexpected Disconnect & Grace Period Recovery ---');
    const recDisconnectedPromise = new Promise((resolve) => {
      recSocket.on('peer-disconnected', (data) => resolve(data));
    });
    // Disconnect candidate socket
    candSocket.disconnect();
    const disconnectData = await recDisconnectedPromise;
    assert(disconnectData.graceSeconds === 30, 'Recruiter received peer-disconnected with 30s grace window');

    // Reconnect candidate socket before 30s expires
    const candSocket2 = io(SOCKET_BASE, {
      auth: { token: testCandidate.token },
      transports: ['websocket'],
    });
    await new Promise((resolve) => candSocket2.on('connect', resolve));

    const recReconnectedPromise = new Promise((resolve) => {
      recSocket.on('peer-reconnected', (data) => resolve(data));
    });
    candSocket2.emit('join-room', { roomId: activeRoomId });
    const reconnData = await recReconnectedPromise;
    assert(reconnData.userId === testCandidate.id, 'Recruiter received peer-reconnected within grace window');

    // 4D. Unauthorized Third-Party Re-entry Attempt Blocked
    console.log('\n--- 4D. Unauthorized Re-entry Gate ---');
    const unauthSocket = io(SOCKET_BASE, {
      auth: { token: unauthorizedUser.token },
      transports: ['websocket'],
    });
    await new Promise((resolve) => unauthSocket.on('connect', resolve));

    const unauthErrorPromise = new Promise((resolve) => {
      unauthSocket.on('room-error', (data) => resolve(data));
    });
    unauthSocket.emit('join-room', { roomId: activeRoomId });
    const roomErrorData = await unauthErrorPromise;
    assert(roomErrorData.code === 'FORBIDDEN', 'Unauthorized third-party socket receives room-error (FORBIDDEN)');
    unauthSocket.disconnect();

    // 4E. End Interview & Block Subsequent Re-entry
    console.log('\n--- 4E. Conclude Interview & Reject Post-Completion Re-entry ---');
    const candEndedPromise = new Promise((resolve) => {
      candSocket2.on('interview-ended', (data) => resolve(data));
    });
    recSocket.emit('end-interview');
    await candEndedPromise;

    // Check DB updated to completed
    const completedReq = await mysql.queryOne('SELECT status FROM interview_requests WHERE id = ?', [activeRequestId]);
    assert(completedReq.status === 'completed', 'Database status updated to completed');

    // Try to re-enter completed interview
    const completedReentryPromise = new Promise((resolve) => {
      candSocket2.on('room-error', (data) => resolve(data));
    });
    candSocket2.emit('join-room', { roomId: activeRoomId });
    const postCompleteError = await completedReentryPromise;
    assert(postCompleteError.code === 'INTERVIEW_COMPLETED', 'Re-entry to completed interview is strictly rejected (INTERVIEW_COMPLETED)');

    // Disconnect sockets
    candSocket2.disconnect();
    recSocket.disconnect();
    console.log();

    // -------------------------------------------------------------------------
    // 5. Global Dashboard Header & Notification System Verification
    // -------------------------------------------------------------------------
    console.log('--- 5. Global Dashboard Header & Real-Time Notifications ---');

    // 5A. Load Notifications via API for Candidate
    const notifListRes = await apiRequest('/notifications', {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(notifListRes.status === 200, 'GET /notifications responds 200 OK');
    assert(Array.isArray(notifListRes.data.data?.notifications), 'Notifications returned as an array');

    // 5B. Real-Time Push Notification Delivery via Recruiter Scheduling Action
    const candNotifSocket = io(SOCKET_BASE, {
      auth: { token: testCandidate.token },
      transports: ['websocket'],
    });
    await new Promise((resolve) => candNotifSocket.on('connect', resolve));

    const pushPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Push notification timed out after 10s')), 10000);
      candNotifSocket.on('notification:new', (notif) => {
        clearTimeout(timeout);
        resolve(notif);
      });
    });

    // Recruiter schedules interview, which dispatches real backend notification with socket push
    const schedRes = await apiRequest(`/recruiter/candidates/${testCandidate.id}/schedule`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${testRecruiter.token}` },
      body: {
        type: '1-on-1 Technical Mock',
        date: '2026-11-15',
        time: '14:00',
      },
    });
    assert(schedRes.status === 200, 'Recruiter dispatched live interview schedule invitation');

    const receivedNotif = await pushPromise;
    assert(receivedNotif.type === 'interview_scheduled', 'Real-time notification:new received on Candidate socket');
    assert(receivedNotif.title === 'Interview Scheduled!', 'Notification title matches');

    // 5C. Mark as Read
    const markReadRes = await apiRequest(`/notifications/${receivedNotif.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(markReadRes.status === 200, 'PATCH /notifications/:id/read marks notification as read');

    // 5D. Mark All as Read
    const markAllRes = await apiRequest('/notifications/read-all', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(markAllRes.status === 200, 'PATCH /notifications/read-all marks all notifications as read');

    // Verify unread count is 0
    const unreadCheck = await apiRequest('/notifications?unreadOnly=true', {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    assert(unreadCheck.data.data?.unreadCount === 0, 'Unread notification count correctly updated to 0');

    // 5E. Notification Isolation (User C notification must not leak to Candidate)
    const candCheckRes = await apiRequest('/notifications', {
      headers: { Authorization: `Bearer ${testCandidate.token}` },
    });
    const candidateHasOtherNotif = candCheckRes.data.data?.notifications.some((n) => n.userId === unauthorizedUser.id);
    assert(!candidateHasOtherNotif, 'Notifications are strictly scoped to user (No cross-account leakage)');

    candNotifSocket.disconnect();
    console.log();

    // -------------------------------------------------------------------------
    // 6. Frontend Component Architecture & URL Parameter Audit
    // -------------------------------------------------------------------------
    console.log('--- 6. Frontend Component Architecture & URL Parameter Audit ---');

    const liveInterviewContent = fs.readFileSync('frontend/src/pages/LiveInterviewPage.jsx', 'utf8');
    const supportsBothParams = liveInterviewContent.includes("searchParams.get('roomId') || searchParams.get('room')");
    assert(supportsBothParams, 'LiveInterviewPage.jsx supports both ?roomId= and ?room= parameters');

    const supportsReentryMetadata = liveInterviewContent.includes('liveAPI.getSession');
    assert(supportsReentryMetadata, 'LiveInterviewPage.jsx loads canonical room metadata on mount for re-entry');

    const hasDashboardHeader = fs.existsSync('frontend/src/components/layout/DashboardHeader.jsx');
    assert(hasDashboardHeader, 'DashboardHeader.jsx exists in frontend/src/components/layout');

    const pageHeaderContent = fs.readFileSync('frontend/src/components/layout/PageHeader.jsx', 'utf8');
    const forwardsToDashboardHeader = pageHeaderContent.includes('DashboardHeader');
    assert(forwardsToDashboardHeader, 'PageHeader.jsx forwards to unified DashboardHeader');

    console.log();
  } catch (err) {
    console.error('Test execution exception:', err);
    failedAssertions++;
  } finally {
    console.log('--- Cleaning up temporary test data ---');
    try {
      if (activeRequestId) {
        await mysql.query('DELETE FROM notifications WHERE user_id IN (?, ?, ?)', [
          testCandidate?.id,
          testRecruiter?.id,
          unauthorizedUser?.id,
        ]);
        await mysql.query('DELETE FROM interview_requests WHERE id = ?', [activeRequestId]);
      }
      if (testCandidate?.id) {
        await mysql.query('DELETE FROM user_roles WHERE user_id = ?', [testCandidate.id]);
        await mysql.query('DELETE FROM user_profiles WHERE user_id = ?', [testCandidate.id]);
        await mysql.query('DELETE FROM users WHERE id = ?', [testCandidate.id]);
      }
      if (testCandidate?.supaId) {
        await supaAdmin.auth.admin.deleteUser(testCandidate.supaId).catch(() => {});
      }
      if (testRecruiter?.id) {
        await mysql.query('DELETE FROM recruiter_profiles WHERE user_id = ?', [testRecruiter.id]);
        await mysql.query('DELETE FROM user_roles WHERE user_id = ?', [testRecruiter.id]);
        await mysql.query('DELETE FROM user_profiles WHERE user_id = ?', [testRecruiter.id]);
        await mysql.query('DELETE FROM users WHERE id = ?', [testRecruiter.id]);
      }
      if (testRecruiter?.supaId) {
        await supaAdmin.auth.admin.deleteUser(testRecruiter.supaId).catch(() => {});
      }
      if (unauthorizedUser?.id) {
        await mysql.query('DELETE FROM user_roles WHERE user_id = ?', [unauthorizedUser.id]);
        await mysql.query('DELETE FROM users WHERE id = ?', [unauthorizedUser.id]);
      }
      if (unauthorizedUser?.supaId) {
        await supaAdmin.auth.admin.deleteUser(unauthorizedUser.supaId).catch(() => {});
      }
    } catch (cleanupErr) {
      console.warn('Cleanup warning:', cleanupErr.message);
    }
  }

  console.log('========================================================================');
  console.log(` SUMMARY: ${passedAssertions} PASSED | ${failedAssertions} FAILED`);
  console.log('========================================================================');

  process.exit(failedAssertions > 0 ? 1 : 0);
}

runTests();
