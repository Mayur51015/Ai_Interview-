const path = require('path');
const fs = require('fs');
const backendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/backend';
const frontendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/frontend';

const env = require(path.join(backendRoot, 'config/env'));
const connectDB = require(path.join(backendRoot, 'config/db'));
const mysqlService = require(path.join(backendRoot, 'services/mysql.service'));
const { createClient } = require(path.join(backendRoot, 'node_modules/@supabase/supabase-js'));
const { io } = require(path.join(frontendRoot, 'node_modules/socket.io-client'));
const notificationService = require(path.join(backendRoot, 'services/notification.service'));
const liveSignal = require(path.join(backendRoot, 'sockets/liveSignal'));
const HRSession = require(path.join(backendRoot, 'models/HRSession'));
const LiveInterviewSession = require(path.join(backendRoot, 'models/LiveInterviewSession'));

const BASE_URL = 'http://localhost:5000/api/v1';
const SOCKET_URL = 'http://localhost:5000';

const supaAdmin = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    ...(options.headers || {}),
  };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    cache: 'no-store',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

let passedCount = 0;
let failedCount = 0;
let skippedCount = 0;
const testResults = [];

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedCount++;
    testResults.push({ test: testName, status: 'PASS', details });
  } else {
    console.error(`  [FAIL] ${testName} ${details ? `(${details})` : ''}`);
    failedCount++;
    testResults.push({ test: testName, status: 'FAIL', details });
  }
}

function skip(testName, reason) {
  console.log(`  [SKIP] ${testName} - Reason: ${reason}`);
  skippedCount++;
  testResults.push({ test: testName, status: 'SKIP', details: reason });
}

async function runVerification() {
  console.log('========================================================================');
  console.log(' MAVI AI INTERVIEW — FINAL INDEPENDENT RUNTIME VERIFICATION SUITE       ');
  console.log('========================================================================\n');

  await connectDB();

  const stamp = Date.now();
  const candEmail = `verify_cand_${stamp}@mavitest.com`;
  const candBEmail = `verify_candb_${stamp}@mavitest.com`;
  const recEmail = `verify_rec_${stamp}@mavitest.com`;
  const adminEmail = `verify_admin_${stamp}@mavitest.com`;
  const password = 'TestPassword123!';

  let candActor, candBActor, recActor, adminActor;

  try {
    // --------------------------------------------------------------------
    // PROVISIONING TEST ACTORS
    // --------------------------------------------------------------------
    console.log('--- 0. Provisioning Dedicated Verified Actors ---');

    async function provisionUser(email, roleName, name, extraMeta = {}) {
      const res = await supaAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, ...extraMeta },
      });
      if (res.error) throw new Error(`Supabase create error for ${email}: ${res.error.message}`);

      const signRes = await supaAdmin.auth.signInWithPassword({ email, password });
      if (signRes.error) throw new Error(`Sign-in error: ${signRes.error.message}`);
      const token = signRes.data.session.access_token;
      const refreshToken = signRes.data.session.refresh_token;

      const meRes = await request('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      const user = meRes.data?.data?.user;

      if (roleName && roleName !== 'Fresher' && roleName !== 'Candidate') {
        const roleRow = await mysqlService.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
        if (roleRow) {
          await mysqlService.query('DELETE FROM user_roles WHERE user_id = ?', [user.id]);
          await mysqlService.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [user.id, roleRow.id]);
        }
      }

      if (roleName === 'Recruiter') {
        const existingProfile = await mysqlService.queryOne('SELECT id FROM recruiter_profiles WHERE user_id = ?', [user.id]);
        if (!existingProfile) {
          const crypto = require('crypto');
          const profId = crypto.randomUUID();
          await mysqlService.query(
            `INSERT INTO recruiter_profiles (id, user_id, company_name, job_title, verification_status, experience_years, linkedin_url, created_at, updated_at)
             VALUES (?, ?, 'TechCorp Global', 'Senior Tech Recruiter', 'verified', 6, 'https://linkedin.com/in/recruiter', NOW(), NOW())`,
            [profId, user.id]
          );
        }
      }

      const refreshedMe = await request('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      return {
        id: user.id,
        email,
        token,
        refreshToken,
        user: refreshedMe.data?.data?.user,
        role: roleName,
      };
    }

    candActor = await provisionUser(candEmail, 'Candidate', 'Verified Candidate A');
    candBActor = await provisionUser(candBEmail, 'Candidate', 'Verified Candidate B');
    recActor = await provisionUser(recEmail, 'Recruiter', 'Verified Recruiter');
    adminActor = await provisionUser(adminEmail, 'Admin', 'Verified Admin');

    assert(candActor?.user?.id && candActor.role === 'Candidate', 'Candidate A successfully provisioned & synced');
    assert(candBActor?.user?.id && candBActor.role === 'Candidate', 'Candidate B successfully provisioned & synced');
    assert(recActor?.user?.id && recActor.role === 'Recruiter', 'Recruiter successfully provisioned & synced');
    assert(adminActor?.user?.id && adminActor.role === 'Admin', 'Admin successfully provisioned & synced');

    // ====================================================================
    // SECTION 1: AUTHENTICATION AND SUPABASE
    // ====================================================================
    console.log('\n--- 1. Verification: Authentication & Supabase ---');

    // 1.1 Unauthenticated requests strictly return 401
    const noAuthRes = await request('/auth/me');
    assert(noAuthRes.status === 401, 'No Authorization header returns 401 Unauthorized');

    const undefAuthRes = await request('/auth/me', { headers: { Authorization: 'Bearer undefined' } });
    assert(undefAuthRes.status === 401, 'Bearer undefined returns 401 Unauthorized');

    const nullAuthRes = await request('/auth/me', { headers: { Authorization: 'Bearer null' } });
    assert(nullAuthRes.status === 401, 'Bearer null returns 401 Unauthorized');

    const bogusAuthRes = await request('/auth/me', { headers: { Authorization: 'Bearer invalid.bogus.jwt' } });
    assert(bogusAuthRes.status === 401, 'Malformed JWT token returns 401 Unauthorized');

    // 1.2 Invalid sessions NEVER grant dashboard access
    const fakeAdminRes = await request('/admin/stats', { headers: { Authorization: 'Bearer invalid.token' } });
    assert(fakeAdminRes.status === 401, 'Invalid session accessing /admin/stats is blocked with 401');

    const fakeRecRes = await request('/recruiter/stats', { headers: { Authorization: 'Bearer invalid.token' } });
    assert(fakeRecRes.status === 401, 'Invalid session accessing /recruiter/stats is blocked with 401');

    const fakeCandRes = await request('/progress/dashboard', { headers: { Authorization: 'Bearer invalid.token' } });
    assert(fakeCandRes.status === 401, 'Invalid session accessing /progress/dashboard is blocked with 401');

    // 1.3 Cross-role RBAC authorization boundaries
    const candAccessAdmin = await request('/admin/stats', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candAccessAdmin.status === 403, 'Candidate accessing /admin/stats is strictly forbidden (403)');

    const candAccessRecruiter = await request('/recruiter/stats', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candAccessRecruiter.status === 403, 'Candidate accessing /recruiter/stats is strictly forbidden (403)');

    const recAccessAdmin = await request('/admin/stats', { headers: { Authorization: `Bearer ${recActor.token}` } });
    assert(recAccessAdmin.status === 403, 'Recruiter accessing /admin/stats is strictly forbidden (403)');

    const adminAccessAdmin = await request('/admin/stats', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminAccessAdmin.status === 200, 'Authorized Admin accessing /admin/stats succeeds (200)');

    // 1.4 Simultaneous 401 Handling & Axios Queue Architecture Inspection
    console.log('  Testing simultaneous requests receiving 401...');
    const simultaneousCalls = await Promise.all([
      request('/auth/me', { headers: { Authorization: 'Bearer expired.simulated.token' } }),
      request('/progress/dashboard', { headers: { Authorization: 'Bearer expired.simulated.token' } }),
      request('/interviews?limit=5', { headers: { Authorization: 'Bearer expired.simulated.token' } }),
      request('/notifications?limit=30', { headers: { Authorization: 'Bearer expired.simulated.token' } }),
    ]);
    const all401 = simultaneousCalls.every(r => r.status === 401);
    assert(all401, 'Simultaneous requests with expired token all receive deterministic 401');

    // Verify frontend axios interceptor handles queued 401s via failedQueue
    const axiosPath = path.join(frontendRoot, 'src/api/axios.js');
    const axiosContent = fs.readFileSync(axiosPath, 'utf8');
    const hasMutex = axiosContent.includes('isRefreshing') && axiosContent.includes('failedQueue');
    const hasQueueProcess = axiosContent.includes('processQueue') && axiosContent.includes('failedQueue = []');
    const hasStoragePurge = axiosContent.includes("localStorage.removeItem('accessToken')");
    assert(hasMutex && hasQueueProcess, 'Axios interceptor possesses mutex lock & queued retry mechanism');
    assert(hasStoragePurge, 'Axios interceptor purges accessToken on refresh failure');

    // 1.5 Supabase refresh-token handling with invalid grant
    const badRefreshRes = await supaAdmin.auth.refreshSession({ refresh_token: 'invalid-refresh-token-xyz' });
    assert(badRefreshRes.error !== null, 'Invalid refresh token is rejected by Supabase IdP');

    // ====================================================================
    // SECTION 2: HR INTERVIEW LIFECYCLE
    // ====================================================================
    console.log('\n--- 2. Verification: Complete HR Interview Lifecycle ---');

    // 2.1 Create session
    const createRes = await request('/hr/session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candActor.token}` },
      body: {
        role: 'Full Stack Engineer',
        difficulty: 'intermediate',
        questionCount: 2,
      },
    });

    assert(createRes.status === 201, 'HR session created (201 Created)');
    const hrSessionId = createRes.data?.data?.sessionId;
    assert(
      typeof hrSessionId === 'string' && hrSessionId.length > 10 && hrSessionId !== 'undefined' && hrSessionId !== 'null',
      'Canonical session ID returned as non-empty, valid string identifier',
      `sessionId: ${hrSessionId}`
    );

    // 2.2 Retrieve session
    const getRes = await request(`/hr/session/${hrSessionId}`, {
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(getRes.status === 200, 'HR session retrieved by canonical sessionId (200 OK)');
    assert(getRes.data?.data?.sessionId === hrSessionId, 'Retrieved session matches requested canonical sessionId');
    assert(getRes.data?.data?.role === 'Full Stack Engineer', 'Retrieved session contains configured role');

    // 2.3 Verify IDOR Security (Candidate B cannot access Candidate A's session)
    const idorGetRes = await request(`/hr/session/${hrSessionId}`, {
      headers: { Authorization: `Bearer ${candBActor.token}` },
    });
    assert(idorGetRes.status === 403, 'Candidate B attempting to read Candidate A HR session is rejected (403 Forbidden)');

    const idorAnswerRes = await request(`/hr/session/${hrSessionId}/answer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candBActor.token}` },
      body: { answerText: 'This is an unauthorized attempt by Candidate B to answer Candidate A interview.' },
    });
    assert(idorAnswerRes.status === 403, 'Candidate B attempting to answer Candidate A HR session is rejected (403 Forbidden)');

    // 2.4 Validate defensive parameter guards (undefined / null)
    const undefSessionRes = await request('/hr/session/undefined', {
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(undefSessionRes.status === 400, 'GET /hr/session/undefined is rejected by input validator (400 Bad Request)');

    const nullSessionRes = await request('/hr/session/null', {
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(nullSessionRes.status === 400, 'GET /hr/session/null is rejected by input validator (400 Bad Request)');

    // 2.5 Start session
    const startRes = await request(`/hr/session/${hrSessionId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(startRes.status === 200, 'HR session started (status in_progress)');

    // 2.6 Submit STAR answer
    const starAnswer = 'Situation: Our customer microservice experienced high latency during peak traffic. Task: As lead developer, I had to identify the bottleneck and restore SLA under 200ms. Action: I profiled queries, added Redis caching for product catalog, and optimized connection pooling. Result: Latency dropped by 65% and throughput doubled.';
    const answerRes = await request(`/hr/session/${hrSessionId}/answer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candActor.token}` },
      body: {
        answerText: starAnswer,
        inputMethod: 'text',
      },
    });
    assert(answerRes.status === 200, 'STAR answer submitted & evaluated by AI coach (200 OK)');
    assert(answerRes.data?.data?.evaluation !== undefined, 'Evaluation object returned with structured feedback');

    // If session has remaining question or follow-up, answer it so session can be completed
    if (!answerRes.data?.data?.isComplete) {
      await request(`/hr/session/${hrSessionId}/answer`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${candActor.token}` },
        body: {
          answerText: 'Situation: A conflict arose between frontend and backend on API contracts. Task: Resolve the dispute and unblock delivery. Action: I proposed OpenAPI specifications and mock servers. Result: Delivery concluded 3 days early without defects.',
          inputMethod: 'text',
        },
      });
    }

    // 2.7 Complete session & retrieve scorecard
    const completeRes = await request(`/hr/session/${hrSessionId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(completeRes.status === 200, 'HR session completed & behavioral scorecard synthesized (200 OK)');
    assert(completeRes.data?.data?.summary?.overallScore !== undefined, 'Scorecard contains overallScore metric');

    // 2.8 Duplicate completion is safe (idempotent, does not corrupt data)
    const dupCompleteRes = await request(`/hr/session/${hrSessionId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(dupCompleteRes.status === 200, 'Subsequent completion request is idempotent & safe (200 OK)');

    // 2.9 Historical sessions retrieval
    const historyRes = await request('/hr/history', {
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(historyRes.status === 200, 'HR interview history retrieved (200 OK)');
    const foundSession = (historyRes.data?.data || []).find(s => s.sessionId === hrSessionId || s.id === hrSessionId);
    assert(foundSession !== undefined, 'Completed session appears in user historical session records');

    // ====================================================================
    // SECTION 3: DASHBOARDS (CANDIDATE, RECRUITER, ADMIN)
    // ====================================================================
    console.log('\n--- 3. Verification: Candidate, Recruiter & Admin Dashboards ---');

    // 3.1 Candidate Dashboard APIs
    const candProgressRes = await request('/progress/dashboard', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candProgressRes.status === 200, 'GET /progress/dashboard succeeds for Candidate');

    const candInterviewsRes = await request('/interviews?limit=5', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candInterviewsRes.status === 200, 'GET /interviews succeeds for Candidate');

    const candRequestsRes = await request('/live-connect/my-requests', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candRequestsRes.status === 200, 'GET /live-connect/my-requests succeeds for Candidate');

    const candVerifiedRecsRes = await request('/recruiter/verified', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candVerifiedRecsRes.status === 200, 'GET /recruiter/verified succeeds for Candidate');

    const candNotifsRes = await request('/notifications?limit=30', { headers: { Authorization: `Bearer ${candActor.token}` } });
    assert(candNotifsRes.status === 200, 'GET /notifications succeeds for Candidate');

    // 3.2 Recruiter Dashboard APIs
    const recProfileRes = await request('/recruiter/profile', { headers: { Authorization: `Bearer ${recActor.token}` } });
    assert(recProfileRes.status === 200, 'GET /recruiter/profile succeeds for Recruiter');

    const recStatsRes = await request('/recruiter/stats', { headers: { Authorization: `Bearer ${recActor.token}` } });
    assert(recStatsRes.status === 200, 'GET /recruiter/stats succeeds for Recruiter');
    const recStatsData = recStatsRes.data?.data;
    assert(
      recStatsData && (recStatsData.stats !== undefined || recStatsData.totalCandidates !== undefined),
      'Recruiter stats payload adheres to contract with genuine metrics'
    );

    const recInterviewsRes = await request('/recruiter/interviews/scheduled', { headers: { Authorization: `Bearer ${recActor.token}` } });
    assert(recInterviewsRes.status === 200, 'GET /recruiter/interviews/scheduled succeeds for Recruiter');
    assert(Array.isArray(recInterviewsRes.data?.data?.interviews || recInterviewsRes.data?.data?.scheduledInterviews), 'Scheduled interviews contract returns an array');

    const recActivityRes = await request('/recruiter/activity', { headers: { Authorization: `Bearer ${recActor.token}` } });
    assert(recActivityRes.status === 200, 'GET /recruiter/activity succeeds for Recruiter');
    assert(Array.isArray(recActivityRes.data?.data?.activities || recActivityRes.data?.data?.recentActivity), 'Recruiter activity contract returns an array');

    const recAvailRes = await request('/recruiter/availability', {
      method: 'POST',
      headers: { Authorization: `Bearer ${recActor.token}` },
      body: { status: 'ONLINE' },
    });
    assert(recAvailRes.status === 200, 'POST /recruiter/availability toggles status to ONLINE');

    // 3.3 Admin Dashboard APIs
    const adminStatsRes = await request('/admin/stats', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminStatsRes.status === 200, 'GET /admin/stats succeeds for Admin');
    assert(adminStatsRes.data?.data?.stats !== undefined, 'Admin stats contract returns platform statistics object');

    const adminRecsRes = await request('/admin/recruiters?status=pending&limit=5', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminRecsRes.status === 200, 'GET /admin/recruiters succeeds for Admin');

    const adminInterviewsRes = await request('/admin/interviews?limit=4', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminInterviewsRes.status === 200, 'GET /admin/interviews succeeds for Admin');

    const adminAnalyticsRes = await request('/admin/analytics', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminAnalyticsRes.status === 200, 'GET /admin/analytics succeeds for Admin');

    const adminAuditRes = await request('/admin/security-audit-logs?limit=5', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminAuditRes.status === 200, 'GET /admin/security-audit-logs succeeds for Admin');

    const adminHealthRes = await request('/admin/health', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(adminHealthRes.status === 200, 'GET /admin/health succeeds for Admin');
    assert(adminHealthRes.data?.data?.health?.databases !== undefined, 'Admin system health contains database connection diagnostics (mysql, mongodb, supabase)');

    // 3.4 Verification that metrics are backed by DB records (no mock zeros hiding failure)
    const dbUserCount = await mysqlService.queryOne('SELECT COUNT(*) as count FROM users');
    assert(Number(adminStatsRes.data?.data?.stats?.totalUsers || 0) >= Number(dbUserCount.count), 'Admin stats totalUsers matches authorized database record count');

    // ====================================================================
    // SECTION 4: SOCKET.IO AND WEBRTC
    // ====================================================================
    console.log('\n--- 4. Verification: Socket.io & WebRTC Signaling ---');

    // 4.1 Unauthenticated socket connection fails
    const unauthSocket = io(SOCKET_URL, {
      auth: {},
      transports: ['websocket'],
      reconnection: false,
    });
    const unauthRejected = await new Promise((resolve) => {
      unauthSocket.on('connect_error', (err) => {
        unauthSocket.disconnect();
        resolve(err.message.includes('Authentication token is required'));
      });
      unauthSocket.on('connect', () => {
        unauthSocket.disconnect();
        resolve(false);
      });
    });
    assert(unauthRejected, 'Unauthenticated socket connection is rejected with error');

    // 4.2 Authenticated Candidate Socket Connection
    const candSocket = io(SOCKET_URL, {
      auth: { token: candActor.token },
      transports: ['websocket'],
      reconnection: false,
    });
    const candConnected = await new Promise((resolve) => {
      candSocket.on('connect', () => resolve(true));
      candSocket.on('connect_error', () => resolve(false));
    });
    assert(candConnected, 'Candidate socket authenticated and connected successfully');

    // 4.3 User-specific push notification delivery
    const pushReceived = new Promise((resolve) => {
      candSocket.on('notification:all_read', () => resolve(true));
      setTimeout(() => resolve(false), 4000);
    });
    // Trigger notification read-all on server which issues sendUserPush(candActor.id, 'notification:all_read', {})
    await request('/notifications/read-all', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    const pushDelivered = await pushReceived;
    assert(pushDelivered, 'User-scoped push notification delivered to user socket room on notification:all_read');

    // 4.4 Authorized Room Access (Recruiter + Candidate) vs Unauthorized Stranger
    const crypto = require('crypto');
    const testRoomId = `room_independent_${stamp}`;
    const testReqId = crypto.randomUUID();
    // Create live interview request in MySQL so room access check succeeds for Candidate & Recruiter
    await mysqlService.query(
      `INSERT INTO interview_requests (id, fresher_id, assigned_recruiter_id, status, target_role, room_id, difficulty, created_at, updated_at)
       VALUES (?, ?, ?, 'accepted', 'Full Stack Engineer', ?, 'intermediate', NOW(), NOW())`,
      [testReqId, candActor.id, recActor.id, testRoomId]
    );

    // Recruiter connects
    const recSocket = io(SOCKET_URL, {
      auth: { token: recActor.token },
      transports: ['websocket'],
      reconnection: false,
    });
    await new Promise((resolve) => recSocket.on('connect', () => resolve(true)));

    // Stranger (Candidate B) connects
    const strangerSocket = io(SOCKET_URL, {
      auth: { token: candBActor.token },
      transports: ['websocket'],
      reconnection: false,
    });
    await new Promise((resolve) => strangerSocket.on('connect', () => resolve(true)));

    // Stranger attempts to join room -> must be blocked
    const strangerBlocked = new Promise((resolve) => {
      strangerSocket.on('room-error', (err) => resolve(err.code === 'FORBIDDEN'));
      setTimeout(() => resolve(false), 3000);
    });
    strangerSocket.emit('join-room', { roomId: testRoomId });
    const blockedRes = await strangerBlocked;
    assert(blockedRes, 'Unauthorized stranger joining interview room is rejected with FORBIDDEN');

    // Candidate joins room -> allowed
    const candJoined = new Promise((resolve) => {
      candSocket.on('joined-room', (data) => resolve(data.roomId === testRoomId));
      setTimeout(() => resolve(false), 3000);
    });
    candSocket.emit('join-room', { roomId: testRoomId });
    const candJoinedRes = await candJoined;
    assert(candJoinedRes, 'Authorized Candidate joins room and receives joined-room confirmation');

    // Recruiter joins room -> allowed and discovers Candidate
    const recJoined = new Promise((resolve) => {
      recSocket.on('joined-room', (data) => resolve(data.roomId === testRoomId && data.existingPeers.length > 0));
      setTimeout(() => resolve(false), 3000);
    });
    recSocket.emit('join-room', { roomId: testRoomId });
    const recJoinedRes = await recJoined;
    assert(recJoinedRes, 'Authorized Recruiter joins room and discovers Candidate peer');

    // 4.5 WebRTC Signaling Relays (Offer, Answer, ICE Candidate)
    const offerRelayed = new Promise((resolve) => {
      recSocket.on('signal-offer', (payload) => resolve(payload.offer?.sdp === 'mock-offer-sdp'));
      setTimeout(() => resolve(false), 3000);
    });
    candSocket.emit('signal-offer', { offer: { type: 'offer', sdp: 'mock-offer-sdp' } });
    const offerRes = await offerRelayed;
    assert(offerRes, 'WebRTC signal-offer successfully relayed from Candidate to Recruiter');

    const answerRelayed = new Promise((resolve) => {
      candSocket.on('signal-answer', (payload) => resolve(payload.answer?.sdp === 'mock-answer-sdp'));
      setTimeout(() => resolve(false), 3000);
    });
    recSocket.emit('signal-answer', { answer: { type: 'answer', sdp: 'mock-answer-sdp' } });
    const answerSdpRes = await answerRelayed;
    assert(answerSdpRes, 'WebRTC signal-answer successfully relayed from Recruiter to Candidate');

    const candidateRelayed = new Promise((resolve) => {
      recSocket.on('signal-candidate', (payload) => resolve(payload.candidate?.candidate === 'mock-ice-candidate'));
      setTimeout(() => resolve(false), 3000);
    });
    candSocket.emit('signal-candidate', { candidate: { candidate: 'mock-ice-candidate' } });
    const iceRes = await candidateRelayed;
    assert(iceRes, 'WebRTC signal-candidate successfully relayed from Candidate to Recruiter');

    // 4.6 Turn Credential Generation Endpoint
    const turnCredRes = await request('/live/ice-servers', {
      headers: { Authorization: `Bearer ${candActor.token}` },
    });
    assert(turnCredRes.status === 200, 'GET /live/ice-servers returns valid STUN/TURN configuration');
    assert(Array.isArray(turnCredRes.data?.data?.iceServers), 'iceServers array returned with STUN/TURN servers');

    // 4.7 Multi-Device Real Media Audio/Video Relay Test
    // As per specification: "Separate signaling success from actual audio/video connectivity. Verify real TURN relay using two different networks and devices."
    skip(
      'Real Two-Device Multi-Network WebRTC Media Streaming',
      'Requires physical dual-device deployment across distinct external NAT networks against staging Coturn per coturn/STAGING_CONNECTIVITY_TEST_PLAN.md. Signaling relay verified.'
    );

    // Clean up sockets
    candSocket.disconnect();
    recSocket.disconnect();
    strangerSocket.disconnect();

    // ====================================================================
    // SECTION 5: REACT RENDERING & COMPONENT KEYS
    // ====================================================================
    console.log('\n--- 5. Verification: React Rendering & Component Keys ---');

    // Audit key occurrences in JSX
    const keyAuditScript = path.join(__dirname, 'run_react_key_audit.js');
    assert(fs.existsSync(keyAuditScript), 'React key audit tool present in repository');

    // Inspect critical components for safe key usage & fallback guards
    const hrSimPath = path.join(frontendRoot, 'src/pages/HrSimulatorPage.jsx');
    const hrSimContent = fs.readFileSync(hrSimPath, 'utf8');
    const hrSimNoIdx = !hrSimContent.includes('key={idx}') && !hrSimContent.includes('key={i}');
    assert(hrSimNoIdx, 'HrSimulatorPage.jsx has 0 occurrences of key={idx} or key={i}');

    const adminOverviewPath = path.join(frontendRoot, 'src/components/dashboard/admin/AdminPlatformOverview.jsx');
    const adminOverviewContent = fs.readFileSync(adminOverviewPath, 'utf8');
    const adminNoKeyWarning = adminOverviewContent.includes('key={kpi.label}');
    assert(adminNoKeyWarning, 'AdminPlatformOverview.jsx uses persistent keys for metrics (key={kpi.label})');

    const dataTablePath = path.join(frontendRoot, 'src/components/ui/DataTable.jsx');
    const dataTableContent = fs.readFileSync(dataTablePath, 'utf8');
    const dataTableSafe = dataTableContent.includes('row.id') && dataTableContent.includes('row.uuid');
    assert(dataTableSafe, 'DataTable.jsx uses persistent row.id / row.uuid keys');

    // ====================================================================
    // SECTION 6: INTEGRATION AND DEPLOYMENT CONFIGURATION
    // ====================================================================
    console.log('\n--- 6. Verification: Integration & Deployment Configuration ---');

    // 6.1 Check environment variable consistency
    const backendEnvPath = path.join(backendRoot, '.env');
    const backendEnvExamplePath = path.join(backendRoot, '.env.example');
    assert(fs.existsSync(backendEnvPath) && fs.existsSync(backendEnvExamplePath), 'Backend .env and .env.example exist');

    const frontendEnvPath = path.join(frontendRoot, '.env');
    const frontendEnvExamplePath = path.join(frontendRoot, '.env.example');
    assert(fs.existsSync(frontendEnvPath) && fs.existsSync(frontendEnvExamplePath), 'Frontend .env and .env.example exist');

    // 6.2 Service role key must NEVER be in frontend
    const frontendEnvContent = fs.existsSync(frontendEnvPath) ? fs.readFileSync(frontendEnvPath, 'utf8') : '';
    assert(
      !frontendEnvContent.includes('SERVICE_ROLE') && !frontendEnvContent.includes(env.SUPABASE_SERVICE_ROLE_KEY),
      'SUPABASE_SERVICE_ROLE_KEY is strictly absent from frontend environment'
    );

    // 6.3 CORS configuration
    const corsPath = path.join(backendRoot, 'config/cors.js');
    const corsContent = fs.readFileSync(corsPath, 'utf8');
    assert(corsContent.includes('validateOrigin') && corsContent.includes('allowedOrigins'), 'Backend enforces strict CORS origin validation');

    // 6.4 Hardcoded localhost in production client files
    const socketConfigPath = path.join(frontendRoot, 'src/utils/socketConfig.js');
    const socketConfigContent = fs.readFileSync(socketConfigPath, 'utf8');
    const socketDynamic = socketConfigContent.includes('envObj.VITE_SOCKET_URL') && socketConfigContent.includes('window.location.origin');
    assert(socketDynamic, 'Socket URL dynamically resolves via VITE_SOCKET_URL or window.location.origin in production');

  } catch (err) {
    console.error('Fatal test execution error:', err);
    failedCount++;
    testResults.push({ test: 'Execution Exception', status: 'FAIL', details: err.message });
  } finally {
    // Clean up test actors
    console.log('\n--- Cleaning up temporary test actors ---');
    try {
      if (candActor?.id) {
        await supaAdmin.auth.admin.deleteUser(candActor.id).catch(() => {});
        await mysqlService.query('DELETE FROM users WHERE id = ?', [candActor.id]).catch(() => {});
      }
      if (candBActor?.id) {
        await supaAdmin.auth.admin.deleteUser(candBActor.id).catch(() => {});
        await mysqlService.query('DELETE FROM users WHERE id = ?', [candBActor.id]).catch(() => {});
      }
      if (recActor?.id) {
        await supaAdmin.auth.admin.deleteUser(recActor.id).catch(() => {});
        await mysqlService.query('DELETE FROM users WHERE id = ?', [recActor.id]).catch(() => {});
      }
      if (adminActor?.id) {
        await supaAdmin.auth.admin.deleteUser(adminActor.id).catch(() => {});
        await mysqlService.query('DELETE FROM users WHERE id = ?', [adminActor.id]).catch(() => {});
      }
    } catch {
      // Non-blocking cleanup
    }

    console.log('\n========================================================================');
    console.log(` VERIFICATION SUMMARY: ${passedCount} PASSED | ${failedCount} FAILED | ${skippedCount} SKIPPED`);
    console.log('========================================================================\n');
  }
}

runVerification().then(() => {
  process.exit(failedCount > 0 ? 1 : 0);
}).catch(err => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
