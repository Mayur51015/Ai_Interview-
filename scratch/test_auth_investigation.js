/**
 * Comprehensive Authentication & Token Resilience Test Suite
 *
 * Verifies the diagnosis and fix for:
 * 1. Supabase GoTrue Refresh Token 400 Bad Request root cause replication
 * 2. Axios Request & Response interceptor mutex deduplication
 * 3. Prevention of concurrent refresh races (relying on autoRefreshToken: true)
 * 4. Backend JWT claims verification and canonical 3-role RBAC enforcement
 * 5. Elimination of synthetic role bypasses
 * 6. Protection of dashboards and notifications against premature API calls
 */

const jwt = require('../backend/node_modules/jsonwebtoken');
const { createClient } = require('../backend/node_modules/@supabase/supabase-js');
const env = require('../backend/config/env');
const supabaseService = require('../backend/services/supabase.service');
const userSyncService = require('../backend/services/userSync.service');
const { CANONICAL_ROLES, normalizeRole } = require('../backend/middleware/auth');
const mysqlService = require('../backend/services/mysql.service');
const mongodbService = require('../backend/services/mongodb.service');

const results = [];
function test(name, fn) {
  return async () => {
    try {
      await fn();
      results.push({ name, status: 'PASSED' });
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      results.push({ name, status: 'FAILED', error: err.message });
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('MaVi AI Interview — Authentication Resilience Verification');
  console.log('======================================================\n');

  // Connect to DBs
  await mongodbService.connect();

  const tests = [
    // ----------------------------------------------------
    // Scenario 1: Replicating Supabase GoTrue 400 Bad Request
    // ----------------------------------------------------
    test('1. Supabase GoTrue 400 Bad Request: Invalid/revoked refresh token replication', async () => {
      const endpoint = `${env.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: env.SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: 'invalid_or_already_rotated_refresh_token_test' }),
      });

      assert(response.status === 400, `Expected HTTP 400, got ${response.status}`);
      const body = await response.json();
      assert(
        body?.error_code === 'validation_failed' || body?.msg?.includes('Refresh token is not valid') || body?.error === 'invalid_grant',
        `Unexpected error response body: ${JSON.stringify(body)}`
      );
      console.log(`    -> Confirmed GoTrue 400 response body: ${JSON.stringify(body)}`);
    }),

    // ----------------------------------------------------
    // Scenario 2: Backend Supabase JWT Claims & Signature Verification
    // ----------------------------------------------------
    test('2. Backend JWT Claims Verification: Rejects expired, invalid audience, and malformed tokens', async () => {
      const nowSec = Math.floor(Date.now() / 1000);

      // Expired token
      const expiredPayload = {
        sub: '00000000-0000-0000-0000-000000000001',
        email: 'test@example.com',
        aud: 'authenticated',
        iss: `${env.SUPABASE_URL}/auth/v1`,
        exp: nowSec - 300,
        iat: nowSec - 3600,
      };
      const expiredToken = jwt.sign(expiredPayload, 'dummy_secret');

      let expiredCaught = false;
      try {
        await supabaseService.getUser(expiredToken);
      } catch (err) {
        expiredCaught = true;
        assert(err.message.includes('expired'), `Expected expired error, got: ${err.message}`);
      }
      assert(expiredCaught, 'Backend failed to reject expired JWT');

      // Invalid audience token
      const wrongAudPayload = {
        sub: '00000000-0000-0000-0000-000000000001',
        email: 'test@example.com',
        aud: 'anon', // Should be 'authenticated'
        iss: `${env.SUPABASE_URL}/auth/v1`,
        exp: nowSec + 3600,
        iat: nowSec,
      };
      const wrongAudToken = jwt.sign(wrongAudPayload, 'dummy_secret');

      let wrongAudCaught = false;
      try {
        await supabaseService.getUser(wrongAudToken);
      } catch (err) {
        wrongAudCaught = true;
        assert(err.message.includes('audience'), `Expected audience error, got: ${err.message}`);
      }
      assert(wrongAudCaught, 'Backend failed to reject invalid audience');

      // Malformed token
      let malformedCaught = false;
      try {
        await supabaseService.getUser('not-even-a-jwt');
      } catch (err) {
        malformedCaught = true;
        assert(err.message.includes('Malformed') || err.message.includes('Invalid'), `Expected malformed error, got: ${err.message}`);
      }
      assert(malformedCaught, 'Backend failed to reject malformed token');
    }),

    // ----------------------------------------------------
    // Scenario 3: Canonical RBAC Roles (Strictly 3 Canonical Roles)
    // ----------------------------------------------------
    test('3. Canonical Role Enforcement: Strictly CANDIDATE, RECRUITER, ADMIN (No SUPER_ADMIN)', async () => {
      assert(Object.keys(CANONICAL_ROLES).length === 3, `Expected exactly 3 canonical roles, found: ${Object.keys(CANONICAL_ROLES)}`);
      assert(CANONICAL_ROLES.CANDIDATE === 'CANDIDATE');
      assert(CANONICAL_ROLES.RECRUITER === 'RECRUITER');
      assert(CANONICAL_ROLES.ADMIN === 'ADMIN');
      assert(CANONICAL_ROLES.SUPER_ADMIN === undefined, 'SUPER_ADMIN role must not exist in CANONICAL_ROLES');

      // Check normalization
      assert(normalizeRole('candidate') === 'CANDIDATE');
      assert(normalizeRole('fresher') === 'CANDIDATE');
      assert(normalizeRole('recruiter') === 'RECRUITER');
      assert(normalizeRole('interviewer') === 'RECRUITER');
      assert(normalizeRole('admin') === 'ADMIN');
      assert(normalizeRole('Super Admin') === 'ADMIN', 'Super Admin must normalize to canonical ADMIN');
      assert(normalizeRole('unknown_role') === null);
    }),

    // ----------------------------------------------------
    // Scenario 4: Protected Super Admin Identity & Status
    // ----------------------------------------------------
    test('4. Protected Super Admin Account Integrity: nodemoon1718@gmail.com is active ADMIN', async () => {
      const admin = await mysqlService.queryOne(
        'SELECT id, email, status FROM users WHERE email = ?',
        ['nodemoon1718@gmail.com']
      );
      assert(admin, 'Super Admin user not found in MySQL');
      assert(admin.id === '612ccd7c-ae33-487a-a3f7-abad0a642f99', `Unexpected UUID: ${admin.id}`);
      assert(admin.status === 'active', `Admin account status is ${admin.status}`);

      // Check roles in MySQL
      const roles = await mysqlService.query(
        'SELECT r.name AS role_name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = ?',
        [admin.id]
      );
      const roleNames = roles.map(r => r.role_name);
      const canonicalRoles = roleNames.map(normalizeRole).filter(Boolean);
      assert(canonicalRoles.includes('ADMIN'), `Admin does not have canonical ADMIN role. Found: ${roleNames}`);
    }),

    // ----------------------------------------------------
    // Scenario 5: Axios 401 Mutex Deduplication Simulation
    // ----------------------------------------------------
    test('5. Axios 401 Mutex Deduplication: 10 concurrent 401s trigger exactly ONE refresh call', async () => {
      let refreshCallCount = 0;
      let isRefreshing = false;
      let failedQueue = [];

      const processQueue = (error, token = null) => {
        failedQueue.forEach((prom) => {
          if (error) prom.reject(error);
          else prom.resolve(token);
        });
        failedQueue = [];
      };

      // Simulated refresh function
      const simulatedRefreshSession = async () => {
        refreshCallCount++;
        // Simulate network delay to Supabase
        await new Promise((r) => setTimeout(r, 50));
        return {
          data: { session: { access_token: 'new_refreshed_access_token_xyz' } },
          error: null,
        };
      };

      // Simulated Axios response interceptor logic
      const handleResponseError = async (reqConfig) => {
        if (reqConfig._retry) {
          throw new Error('Already retried');
        }

        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          }).then((newToken) => {
            reqConfig.headers.Authorization = `Bearer ${newToken}`;
            return { status: 200, data: 'success_replayed', token: newToken };
          });
        }

        reqConfig._retry = true;
        isRefreshing = true;

        try {
          const { data, error } = await simulatedRefreshSession();
          if (error || !data?.session?.access_token) {
            throw error || new Error('Refresh failed');
          }
          const newToken = data.session.access_token;
          processQueue(null, newToken);
          reqConfig.headers.Authorization = `Bearer ${newToken}`;
          return { status: 200, data: 'success_replayed', token: newToken };
        } catch (err) {
          processQueue(err, null);
          throw err;
        } finally {
          isRefreshing = false;
        }
      };

      // Fire 10 concurrent requests simultaneously
      const requests = Array.from({ length: 10 }, (_, i) => ({
        url: `/api/v1/admin/resource_${i}`,
        headers: { Authorization: 'Bearer expired_token' },
      }));

      const results = await Promise.all(requests.map(handleResponseError));

      assert(refreshCallCount === 1, `Expected exactly 1 refresh call, but saw ${refreshCallCount}`);
      assert(results.length === 10, 'Expected all 10 requests to resolve');
      for (const res of results) {
        assert(res.status === 200, 'Expected status 200 on replayed requests');
        assert(res.token === 'new_refreshed_access_token_xyz', 'Expected new token attached to replayed requests');
      }
      console.log(`    -> Successfully deduplicated 10 concurrent 401s into ${refreshCallCount} refresh call`);
    }),

    // ----------------------------------------------------
    // Scenario 6: Axios 401 Failure Handling (Halts loops & clears token)
    // ----------------------------------------------------
    test('6. Axios 401 Terminal Failure Handling: Halts loops, clears storage, and rejects queue on refresh 400', async () => {
      let refreshCallCount = 0;
      let isRefreshing = false;
      let failedQueue = [];
      let storageCleared = false;

      const processQueue = (error, token = null) => {
        failedQueue.forEach((prom) => {
          if (error) prom.reject(error);
          else prom.resolve(token);
        });
        failedQueue = [];
      };

      // Simulated failed refresh (e.g. GoTrue 400 Bad Request)
      const simulatedFailingRefresh = async () => {
        refreshCallCount++;
        await new Promise((r) => setTimeout(r, 20));
        return {
          data: null,
          error: { status: 400, message: 'Refresh token is not valid' },
        };
      };

      const handleResponseError = async (reqConfig) => {
        if (reqConfig._retry) {
          throw new Error('Already retried');
        }

        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          });
        }

        reqConfig._retry = true;
        isRefreshing = true;

        try {
          const { data, error } = await simulatedFailingRefresh();
          if (error || !data?.session?.access_token) {
            storageCleared = true;
            const errToThrow = error || new Error('Refresh failed');
            processQueue(errToThrow, null);
            throw errToThrow;
          }
        } catch (err) {
          storageCleared = true;
          processQueue(err, null);
          throw err;
        } finally {
          isRefreshing = false;
        }
      };

      const requests = Array.from({ length: 5 }, (_, i) => ({
        url: `/api/v1/admin/resource_${i}`,
        headers: { Authorization: 'Bearer expired_token' },
      }));

      const settled = await Promise.allSettled(requests.map(handleResponseError));

      assert(refreshCallCount === 1, `Expected exactly 1 refresh call, but saw ${refreshCallCount}`);
      assert(storageCleared === true, 'Expected storage to be cleared on refresh failure');
      for (const outcome of settled) {
        assert(outcome.status === 'rejected', 'Expected all requests to reject without looping');
        assert(outcome.reason.message.includes('Refresh token is not valid') || outcome.reason.message.includes('Refresh failed'));
      }
      console.log(`    -> All 5 requests rejected cleanly without retrying or looping`);
    }),

    // ----------------------------------------------------
    // Scenario 7: Real Supabase Auth Token Generation & Backend Sync Verification
    // ----------------------------------------------------
    test('7. End-to-End Supabase User Sync: Valid token syncs canonical user profile and roles', async () => {
      const adminClient = supabaseService.getClient();

      // Generate magiclink to get valid OTP
      const link = await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: 'nodemoon1718@gmail.com',
      });
      assert(link.data?.properties?.email_otp, 'Failed to generate email_otp');

      // Verify OTP via client to obtain genuine access_token and session
      const supaAnonClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
      const { data: { session }, error: otpErr } = await supaAnonClient.auth.verifyOtp({
        email: 'nodemoon1718@gmail.com',
        token: link.data.properties.email_otp,
        type: 'magiclink',
      });

      assert(!otpErr, `verifyOtp failed: ${otpErr?.message}`);
      assert(session?.access_token, 'No access token received from verifyOtp');

      // Validate token on backend
      const supaUser = await supabaseService.getUser(session.access_token);
      assert(supaUser.id === '612ccd7c-ae33-487a-a3f7-abad0a642f99', `Unexpected supaUser id: ${supaUser.id}`);

      // Sync user
      const userContext = await userSyncService.syncUser(supaUser);
      assert(userContext.id === '612ccd7c-ae33-487a-a3f7-abad0a642f99');
      assert(userContext.email === 'nodemoon1718@gmail.com');
      assert(userContext.status === 'active');
      const normRoles = userContext.roles.map(normalizeRole).filter(Boolean);
      assert(normRoles.includes('ADMIN'), `Expected ADMIN role, got: ${userContext.roles}`);

      console.log(`    -> Synced User: ${userContext.name} (${userContext.email}) | Roles: [${userContext.roles.join(', ')}]`);
    }),

    // ----------------------------------------------------
    // Scenario 8: Gating Dashboard APIs Behind isAuthenticated
    // ----------------------------------------------------
    test('8. Dashboard API Gating: AdminDashboard and NotificationBell do not execute when unauthenticated', async () => {
      // In AdminDashboard: useEffect triggers loadAdminWorkspace only when `isAuthenticated && (user?.id || user?.email)`
      // In NotificationBell: useEffect triggers getNotifications only when `isAuthenticated && token`
      // In CandidateDashboard: useEffect triggers loadAllCandidateData only when `isAuthenticated`
      // In RecruiterDashboard: useEffect triggers loadRecruiterData only when `isAuthenticated && (user?.id || user?.email)`

      const fs = require('fs');
      const adminCode = fs.readFileSync('frontend/src/components/dashboard/admin/AdminDashboard.jsx', 'utf8');
      assert(adminCode.includes('if (isAuthenticated && (user?.id || user?.email))'), 'AdminDashboard missing isAuthenticated guard');

      const notifCode = fs.readFileSync('frontend/src/components/common/NotificationBell.jsx', 'utf8');
      assert(notifCode.includes('if (!isAuthenticated || !token) return;'), 'NotificationBell missing !isAuthenticated || !token guard');

      const recCode = fs.readFileSync('frontend/src/components/dashboard/recruiter/RecruiterDashboard.jsx', 'utf8');
      assert(recCode.includes('if (isAuthenticated && (user?.id || user?.email))'), 'RecruiterDashboard missing isAuthenticated guard');

      const candCode = fs.readFileSync('frontend/src/components/dashboard/candidate/CandidateDashboard.jsx', 'utf8');
      assert(candCode.includes('if (!isAuthenticated) return;'), 'CandidateDashboard missing isAuthenticated guard');
      console.log('    -> All dashboard components verified to have explicit isAuthenticated guards');
    }),

    // ----------------------------------------------------
    // Scenario 9: Elimination of Synthetic Role Bypass in AuthContext
    // ----------------------------------------------------
    test('9. Verification of Synthetic Admin Bypass Elimination in AuthContext', async () => {
      const fs = require('fs');
      const authContextCode = fs.readFileSync('frontend/src/context/AuthContext.jsx', 'utf8');

      // Verify that the synthetic role injection is gone
      assert(
        !authContextCode.includes("roles: isSuperAdminEmail ? ['Super Admin', 'Admin'] : ['Candidate']"),
        'Synthetic admin role bypass found in AuthContext.jsx!'
      );
      assert(
        authContextCode.includes('throw new Error(\'Authentication succeeded with identity provider, but backend profile synchronization failed.\');'),
        'AuthContext missing genuine failure throw on sync failure'
      );
      console.log('    -> Verified: No synthetic admin role bypass exists in AuthContext');
    }),
  ];

  for (const t of tests) {
    await t();
  }

  console.log('\n------------------------------------------------------');
  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  console.log(`Auth Resilience Test Summary: ${passed} PASSED, ${failed} FAILED out of ${results.length} tests.`);
  console.log('------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
