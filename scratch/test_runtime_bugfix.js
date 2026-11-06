const path = require('path');
const backendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/backend';
const frontendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/frontend';

const env = require(path.join(backendRoot, 'config/env'));
const connectDB = require(path.join(backendRoot, 'config/db'));
const mysqlService = require(path.join(backendRoot, 'services/mysql.service'));
const { createClient } = require(path.join(backendRoot, 'node_modules/@supabase/supabase-js'));
const { io } = require(path.join(frontendRoot, 'node_modules/socket.io-client'));
const notificationService = require(path.join(backendRoot, 'services/notification.service'));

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
const results = [];

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedCount++;
    results.push({ test: testName, status: 'PASS', details });
  } else {
    console.error(`  [FAIL] ${testName} ${details ? `(${details})` : ''}`);
    failedCount++;
    results.push({ test: testName, status: 'FAIL', details });
  }
}

async function run() {
  console.log('========================================================================');
  console.log(' MAVI AI INTERVIEW — CRITICAL RUNTIME BUG FIX VERIFICATION SUITE       ');
  console.log('========================================================================\n');

  await connectDB();

  const stamp = Date.now();
  const candidateEmail = `cand_rt_${stamp}@mavitest.com`;
  const recruiterEmail = `rec_rt_${stamp}@mavitest.com`;
  const strangerEmail = `stranger_rt_${stamp}@mavitest.com`;
  const password = 'TestPassword123!';

  let candidateActor = null;
  let recruiterActor = null;
  let strangerActor = null;
  let adminActor = null;

  try {
    // --------------------------------------------------------------------
    // Section 1: Provision Real Actors via Supabase & Identity Sync
    // --------------------------------------------------------------------
    console.log('--- 1. Provisioning Verified Test Actors ---');

    async function provisionUser(email, roleName, name, extraMeta = {}) {
      const res = await supaAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, ...extraMeta },
      });
      if (res.error) throw new Error(`Supabase create user error for ${email}: ${res.error.message}`);

      const signRes = await supaAdmin.auth.signInWithPassword({ email, password });
      if (signRes.error) throw new Error(`Sign-in error: ${signRes.error.message}`);
      const token = signRes.data.session.access_token;

      // Sync user into MySQL and MongoDB via /auth/me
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
        await mysqlService.query(
          `INSERT INTO recruiter_profiles (id, user_id, company_name, job_title, experience_years, linkedin_url, verification_status, created_at, updated_at)
           VALUES (UUID(), ?, 'Acme Tech', 'Technical Lead', 5, 'https://linkedin.com/in/recruiter', 'verified', NOW(), NOW())
           ON DUPLICATE KEY UPDATE verification_status = 'verified'`,
          [user.id]
        );
        await mysqlService.query(
          `INSERT INTO recruiter_availability (id, user_id, status, updated_at)
           VALUES (UUID(), ?, 'ONLINE', NOW())
           ON DUPLICATE KEY UPDATE status = 'ONLINE'`,
          [user.id]
        );
      }

      // Re-sync to reflect updated roles
      const refreshedMe = await request('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      return { ...refreshedMe.data?.data?.user, token };
    }

    candidateActor = await provisionUser(candidateEmail, 'Fresher', 'Ananya Sharma');
    assert(candidateActor && candidateActor.id, `Candidate provisioned: ${candidateActor.email}`);
    assert(candidateActor.role === 'CANDIDATE', `Candidate canonical role is CANDIDATE`);

    recruiterActor = await provisionUser(recruiterEmail, 'Recruiter', 'David Recruiter');
    assert(recruiterActor && recruiterActor.id, `Recruiter provisioned: ${recruiterActor.email}`);
    assert(recruiterActor.role === 'RECRUITER', `Recruiter canonical role is RECRUITER`);

    strangerActor = await provisionUser(strangerEmail, 'Fresher', 'Sam Stranger');
    assert(strangerActor && strangerActor.id, `Stranger provisioned: ${strangerActor.email}`);

    // Admin token: sign in as super admin
    const adminSignIn = await supaAdmin.auth.signInWithPassword({
      email: 'nodemoon1718@gmail.com',
      password: 'AdminPassword123!',
    }).catch(() => null);

    let adminToken = adminSignIn?.data?.session?.access_token;
    if (!adminToken) {
      // Fallback: provision temporary test admin
      const adminEmail = `admin_rt_${stamp}@mavitest.com`;
      adminActor = await provisionUser(adminEmail, 'Admin', 'Alex Admin');
      adminToken = adminActor.token;
    } else {
      const adminMe = await request('/auth/me', { headers: { Authorization: `Bearer ${adminToken}` } });
      adminActor = { ...adminMe.data?.data?.user, token: adminToken };
    }
    assert(adminActor && adminActor.role === 'ADMIN', `Admin actor resolved with role ADMIN`);

    // --------------------------------------------------------------------
    // Section 2: Issue A — React Key Warnings Audit
    // --------------------------------------------------------------------
    console.log('\n--- 2. Issue A: React Key Warnings Audit ---');
    const fs = require('fs');
    function scanFilesForPattern(dir, pattern, ext = ['.jsx', '.js']) {
      let matches = [];
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory() && !fullPath.includes('node_modules') && !fullPath.includes('.git') && !fullPath.includes('dist')) {
          matches = matches.concat(scanFilesForPattern(fullPath, pattern, ext));
        } else if (stat.isFile() && ext.some(e => file.endsWith(e))) {
          const content = fs.readFileSync(fullPath, 'utf8');
          if (pattern.test(content)) {
            matches.push(fullPath);
          }
        }
      }
      return matches;
    }

    const keyIdxMatches = scanFilesForPattern(path.join(frontendRoot, 'src'), /key=\{idx\}/);
    assert(keyIdxMatches.length === 0, `Zero occurrences of 'key={idx}' in frontend/src`, `Found: ${keyIdxMatches.length}`);

    const hrSimulatorContent = fs.readFileSync(path.join(frontendRoot, 'src/pages/HrSimulatorPage.jsx'), 'utf8');
    assert(!hrSimulatorContent.includes('key={s.sessionId}'), `HrSimulatorPage historyList uses fallback chain instead of bare key={s.sessionId}`);
    assert(!hrSimulatorContent.includes('key={idx}'), `HrSimulatorPage has zero key={idx}`);

    // --------------------------------------------------------------------
    // Section 3: Issue B — HR Session Lifecycle & Undefined ID Guards
    // --------------------------------------------------------------------
    console.log('\n--- 3. Issue B: HR Session Lifecycle & Undefined ID Guards ---');

    // Test B.1: Create Session
    const createRes = await request('/hr/session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateActor.token}` },
      body: {
        role: 'Full Stack Engineer',
        industry: 'Tech',
        experienceLevel: 'Mid',
        sessionType: 'STAR_BEHAVIORAL',
        totalQuestions: 3,
      },
    });

    assert(createRes.status === 201 && createRes.data.success, `HR session created successfully (201 Created)`);
    const hrSession = createRes.data.data;
    const hrSessionId = hrSession?.sessionId || hrSession?.id;
    assert(Boolean(hrSessionId) && hrSessionId !== 'undefined', `Session ID generated properly: ${hrSessionId}`);
    assert(Boolean(hrSession?.currentQuestion && hrSession?.totalQuestions > 0), `HR session returned initial question(s)`);

    // Test B.1b: Start Session
    const startRes = await request(`/hr/session/${hrSessionId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(startRes.status === 200 && startRes.data.success, `HR session started (200 OK)`);

    // Test B.2: Get Active Session with valid ID
    const getRes = await request(`/hr/session/${hrSessionId}`, {
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(getRes.status === 200 && getRes.data.success, `HR session retrieved by ID (${hrSessionId}) -> 200 OK`);
    const fetchedId = getRes.data.data?.sessionId || getRes.data.data?._id || getRes.data.data?.id;
    assert(fetchedId === hrSessionId, `Session payload matches ID (expected ${hrSessionId}, got ${fetchedId})`);

    // Test B.3: Guard against /hr/session/undefined -> Expect 400 Bad Request
    const undefinedRes = await request('/hr/session/undefined', {
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(undefinedRes.status === 400, `GET /hr/session/undefined rejected with 400 Bad Request (got ${undefinedRes.status})`);
    assert(undefinedRes.data?.message?.includes('session ID') || undefinedRes.data?.errors?.length > 0, `Proper error message returned for undefined session ID`);

    // Test B.4: Guard against /hr/session/null -> Expect 400 Bad Request
    const nullRes = await request('/hr/session/null', {
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(nullRes.status === 400, `GET /hr/session/null rejected with 400 Bad Request (got ${nullRes.status})`);

    // Test B.5: Nonexistent ID handled gracefully (404)
    const fakeUuidRes = await request('/hr/session/00000000-0000-0000-0000-000000000000', {
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(fakeUuidRes.status === 404, `GET /hr/session/nonexistent-id returned 404 Not Found (got ${fakeUuidRes.status})`);

    // Test B.6: Submit Answer
    const currentQ = hrSession.currentQuestion || hrSession.questions[0];
    const answerRes = await request(`/hr/session/${hrSessionId}/answer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateActor.token}` },
      body: {
        questionId: currentQ?.id || 'q-1',
        answerText: 'In my previous project, we faced a tight deadline. I coordinated with 3 developers, prioritized critical microservices, delivered on time, and reduced latency by 20%.',
        timeSpentSeconds: 45,
      },
    });
    assert(answerRes.status === 200 && answerRes.data.success, `Answer submitted to HR session -> 200 OK`);
    assert(Boolean(answerRes.data.data.evaluation || answerRes.data.data.starMetrics || answerRes.data.data.feedback), `STAR metrics returned in response`);

    // Test B.7: Complete Session
    const completeRes = await request(`/hr/session/${hrSessionId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateActor.token}` },
    });
    assert(completeRes.status === 200 && completeRes.data.success, `HR session completed -> 200 OK`);
    assert(Boolean(completeRes.data.data.summary || completeRes.data.data.overallScore !== undefined), `Final STAR scorecard generated`);

    // --------------------------------------------------------------------
    // Section 4: Issue C — Platform-Wide Authentication & Token Lifecycle
    // --------------------------------------------------------------------
    console.log('\n--- 4. Issue C: Platform-Wide Authentication & Token Lifecycle ---');

    // Test C.1: Unauthenticated request to protected route
    const unauthRes = await request('/auth/me');
    assert(unauthRes.status === 401, `Unauthenticated request returns 401 Unauthorized`);

    // Test C.2: Malformed Bearer token
    const malformedRes = await request('/auth/me', { headers: { Authorization: 'Bearer invalid-token-string' } });
    assert(malformedRes.status === 401, `Malformed JWT returns 401 Unauthorized`);

    // Test C.3: Candidate Token Verification
    const candMe = await request('/auth/me', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(candMe.status === 200 && candMe.data.data?.user?.role === 'CANDIDATE', `Candidate JWT verified -> 200 OK, role CANDIDATE`);

    // Test C.4: Recruiter Token Verification
    const recMe = await request('/auth/me', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recMe.status === 200 && recMe.data.data?.user?.role === 'RECRUITER', `Recruiter JWT verified -> 200 OK, role RECRUITER`);

    // Test C.5: Admin Token Verification
    const admMe = await request('/auth/me', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admMe.status === 200 && admMe.data.data?.user?.role === 'ADMIN', `Admin JWT verified -> 200 OK, role ADMIN`);

    // --------------------------------------------------------------------
    // Section 5: Issue D — Dashboard Real-Time Components Data Retrieval
    // --------------------------------------------------------------------
    console.log('\n--- 5. Issue D: Dashboard Real-Time Components Data Retrieval ---');

    // Candidate Dashboard Endpoints
    const candDash = await request('/progress/dashboard', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(candDash.status === 200 && candDash.data.success, `Candidate /progress/dashboard -> 200 OK`);
    assert(Boolean(candDash.data.data?.overview), `Candidate dashboard overview exists`);

    const candInterviews = await request('/interviews?limit=5', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(candInterviews.status === 200 && candInterviews.data.success, `Candidate /interviews?limit=5 -> 200 OK`);
    const intList = Array.isArray(candInterviews.data.data) ? candInterviews.data.data : candInterviews.data.data?.interviews;
    assert(Array.isArray(intList), `Candidate interviews list parsed as array`);

    const candResume = await request('/resume/latest', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(candResume.status === 200 && candResume.data.success, `Candidate /resume/latest -> 200 OK`);

    const candRequests = await request('/live-connect/my-requests', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(candRequests.status === 200 && candRequests.data.success, `Candidate /live-connect/my-requests -> 200 OK`);

    const verifiedRecs = await request('/recruiter/verified', { headers: { Authorization: `Bearer ${candidateActor.token}` } });
    assert(verifiedRecs.status === 200 && verifiedRecs.data.success, `Candidate /recruiter/verified -> 200 OK`);

    // Recruiter Dashboard Endpoints
    const recProfile = await request('/recruiter/profile', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recProfile.status === 200 && recProfile.data.success, `Recruiter /recruiter/profile -> 200 OK`);

    const recStats = await request('/recruiter/stats', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recStats.status === 200 && recStats.data.success, `Recruiter /recruiter/stats -> 200 OK`);
    // Verify both property structures are available
    const statsObj = recStats.data.data?.stats || recStats.data.data;
    assert(
      statsObj?.registeredCandidates !== undefined || statsObj?.pipelineCandidates !== undefined,
      `Recruiter stats has registeredCandidates/pipelineCandidates metric`
    );

    const recSched = await request('/recruiter/interviews/scheduled', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recSched.status === 200 && recSched.data.success, `Recruiter /recruiter/interviews/scheduled -> 200 OK`);
    const schedArray = recSched.data.data?.interviews || recSched.data.data;
    assert(Array.isArray(schedArray), `Recruiter scheduled interviews parsed as array`);

    const recAct = await request('/recruiter/activity', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recAct.status === 200 && recAct.data.success, `Recruiter /recruiter/activity -> 200 OK`);
    const actArray = recAct.data.data?.activities || recAct.data.data;
    assert(Array.isArray(actArray), `Recruiter activity timeline parsed as array`);

    const recOffers = await request('/live-connect/offers/active', { headers: { Authorization: `Bearer ${recruiterActor.token}` } });
    assert(recOffers.status === 200, `Recruiter /live-connect/offers/active -> 200 OK`);

    // Admin Dashboard Endpoints
    const admStats = await request('/admin/stats', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admStats.status === 200 && admStats.data.success, `Admin /admin/stats -> 200 OK`);
    const pStats = admStats.data.data?.stats || admStats.data.data;
    assert(pStats?.users?.total !== undefined && pStats?.recruiters?.total !== undefined, `Admin stats has genuine platform counts`);

    const admRecruiters = await request('/admin/recruiters?status=pending&limit=5', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admRecruiters.status === 200 && admRecruiters.data.success, `Admin /admin/recruiters?status=pending -> 200 OK`);

    const admInterviews = await request('/admin/interviews?limit=4', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admInterviews.status === 200 && admInterviews.data.success, `Admin /admin/interviews?limit=4 -> 200 OK`);

    const admAnalytics = await request('/admin/analytics', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admAnalytics.status === 200 && admAnalytics.data.success, `Admin /admin/analytics -> 200 OK`);

    const admAudit = await request('/admin/security-audit-logs?limit=5', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admAudit.status === 200 && admAudit.data.success, `Admin /admin/security-audit-logs?limit=5 -> 200 OK`);

    const admHealth = await request('/admin/health', { headers: { Authorization: `Bearer ${adminActor.token}` } });
    assert(admHealth.status === 200 && admHealth.data.success, `Admin /admin/health -> 200 OK`);
    const healthObj = admHealth.data.data?.health || admHealth.data.data;
    assert(
      healthObj?.status === 'HEALTHY' ||
      healthObj?.database === 'connected' ||
      healthObj?.databases?.mysql?.status === 'connected' ||
      healthObj?.databases?.mysql?.status === 'healthy',
      `Admin health reports healthy databases`
    );

    // --------------------------------------------------------------------
    // Section 6: Issue E — Socket.io Handshake, Room Authorization & WebRTC
    // --------------------------------------------------------------------
    console.log('\n--- 6. Issue E: Socket.io Handshake, Room Authorization & WebRTC ---');

    // Test E.1: Unauthorized Socket Connection
    const unauthSocketPromise = new Promise((resolve) => {
      const s = io(SOCKET_URL, {
        auth: { token: 'bad-token' },
        transports: ['websocket'],
        reconnection: false,
      });
      s.on('connect_error', (err) => {
        s.disconnect();
        resolve(err.message);
      });
      s.on('connect', () => {
        s.disconnect();
        resolve(null);
      });
    });
    const unauthSocketResult = await unauthSocketPromise;
    assert(Boolean(unauthSocketResult), `Unauthorized socket connection rejected (${unauthSocketResult})`);

    // Test E.2: Authenticated Socket Connection & User Push Room
    let candSocketReceivedNotif = null;
    const candSocket = io(SOCKET_URL, {
      auth: { token: candidateActor.token },
      transports: ['websocket'],
      reconnection: false,
    });

    await new Promise((resolve, reject) => {
      candSocket.on('connect', resolve);
      candSocket.on('connect_error', reject);
    });
    assert(candSocket.connected, `Candidate connected to live Socket.io gateway`);

    // Connect Recruiter socket
    let recReceivedNotif = null;
    const recSocket = io(SOCKET_URL, {
      auth: { token: recruiterActor.token },
      transports: ['websocket'],
      reconnection: false,
    });
    await new Promise((resolve) => recSocket.on('connect', resolve));
    assert(recSocket.connected, `Recruiter connected to live Socket.io gateway`);

    recSocket.on('notification:new', (notif) => {
      recReceivedNotif = notif;
    });

    // Trigger notification via Admin verification API call to backend
    const verifyRes = await request(`/admin/recruiters/${recruiterActor.id}/verify`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminActor.token}` },
      body: { decision: 'verified' },
    });
    assert(verifyRes.status === 200, `Admin verified recruiter via HTTP API -> 200 OK`);

    // Wait up to 2.5 seconds for socket event to arrive from server
    await new Promise((r) => setTimeout(r, 1500));
    assert(
      recReceivedNotif && recReceivedNotif.type === 'recruiter_verified',
      `Push notification received by recruiter socket via 'notification:new'`
    );

    // Test E.3: WebRTC Room Authorization & Signaling
    const roomId = `room_test_${stamp}`;

    // Create an interview request record in MySQL for Candidate + Recruiter
    await mysqlService.query(
      `INSERT INTO interview_requests (id, room_id, fresher_id, assigned_recruiter_id, target_role, difficulty, status, created_at, updated_at)
       VALUES (UUID(), ?, ?, ?, 'Backend Engineer', 'intermediate', 'in_progress', NOW(), NOW())`,
      [roomId, candidateActor.id, recruiterActor.id]
    );

    // Connect Stranger socket
    const strangerSocket = io(SOCKET_URL, {
      auth: { token: strangerActor.token },
      transports: ['websocket'],
      reconnection: false,
    });
    await new Promise((resolve) => strangerSocket.on('connect', resolve));

    // Stranger attempts to join room -> Expect rejection
    const strangerJoinPromise = new Promise((resolve) => {
      strangerSocket.on('room-error', (err) => resolve(err));
      strangerSocket.on('joined-room', () => resolve(null));
      strangerSocket.emit('join-room', { roomId });
    });
    const strangerError = await strangerJoinPromise;
    assert(strangerError && strangerError.code === 'FORBIDDEN', `Stranger blocked from interview room (${strangerError?.message})`);

    // Candidate joins room -> Allowed
    const candJoinPromise = new Promise((resolve) => {
      candSocket.on('joined-room', (data) => resolve(data));
      candSocket.emit('join-room', { roomId });
    });
    const candJoined = await candJoinPromise;
    assert(candJoined && candJoined.roomId === roomId, `Candidate successfully joined interview room as ${candJoined?.role}`);

    // Recruiter joins room -> Allowed & peer-joined announced
    const peerJoinedPromise = new Promise((resolve) => {
      candSocket.on('peer-joined', (data) => resolve(data));
      recSocket.emit('join-room', { roomId });
    });
    const peerJoined = await peerJoinedPromise;
    assert(peerJoined && peerJoined.user?.name === recruiterActor.name, `Recruiter presence detected by Candidate (peer-joined)`);

    // WebRTC Signaling Relay: Candidate sends offer -> Recruiter receives offer
    const offerPromise = new Promise((resolve) => {
      recSocket.on('signal-offer', (payload) => resolve(payload));
      candSocket.emit('signal-offer', {
        offer: { type: 'offer', sdp: 'v=0...candidate-offer-sdp...' },
      });
    });
    const receivedOffer = await offerPromise;
    assert(
      receivedOffer && receivedOffer.offer?.type === 'offer',
      `Candidate WebRTC offer relayed to Recruiter via socket gateway`
    );

    // Recruiter sends answer -> Candidate receives answer
    const answerPromise = new Promise((resolve) => {
      candSocket.on('signal-answer', (payload) => resolve(payload));
      recSocket.emit('signal-answer', {
        answer: { type: 'answer', sdp: 'v=0...recruiter-answer-sdp...' },
      });
    });
    const receivedAnswer = await answerPromise;
    assert(
      receivedAnswer && receivedAnswer.answer?.type === 'answer',
      `Recruiter WebRTC answer relayed to Candidate via socket gateway`
    );

    // Disconnect sockets cleanly
    candSocket.disconnect();
    recSocket.disconnect();
    strangerSocket.disconnect();

  } catch (err) {
    console.error('\n[EXCEPTION ENCOUNTERED]:', err);
    assert(false, `Unexpected exception in test runner: ${err.message}`);
  } finally {
    console.log('\n========================================================================');
    console.log(` RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${passedCount + failedCount})`);
    console.log('========================================================================\n');

    process.exit(failedCount > 0 ? 1 : 0);
  }
}

run();
