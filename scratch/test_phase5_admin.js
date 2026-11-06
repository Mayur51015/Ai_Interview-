const mysql = require('../backend/services/mysql.service');
const { authorize } = require('../backend/middleware/auth');
const adminService = require('../backend/services/admin.service');
const http = require('http');

async function runPhase5AdminTests() {
  console.log('====================================================');
  console.log('   MAVI AI INTERVIEW PLATFORM - PHASE 5 ADMIN TESTS  ');
  console.log('====================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`[PASS] ${message}`);
      passedTests++;
    } else {
      console.error(`[FAIL] ${message}`);
    }
  }

  try {
    // ----------------------------------------------------
    // Connect DBs
    // ----------------------------------------------------
    await require('../backend/services/mongodb.service').connect();

    // ----------------------------------------------------
    // 1. RBAC Canonical Role Authorization
    // ----------------------------------------------------
    console.log('--- 1. Testing RBAC Canonical Role Authorization on Admin Routes ---');

    const authAdmin = authorize('ADMIN');

    // 1A. Candidate Attempting Admin Route
    const candidateReq = {
      user: {
        id: 'user-cand-1',
        email: 'candidate@mavi.ai',
        role: 'CANDIDATE',
        roles: ['Candidate'],
      },
    };
    let candidateBlocked = false;
    let candidateStatus = 0;
    authAdmin(candidateReq, {}, (err) => {
      if (err) {
        candidateBlocked = true;
        candidateStatus = err.statusCode;
      }
    });
    assert(candidateBlocked && candidateStatus === 403, 'Candidate blocked from /admin/* with 403 Forbidden');

    // 1B. Recruiter Attempting Admin Route
    const recruiterReq = {
      user: {
        id: 'user-rec-1',
        email: 'recruiter@techcorp.com',
        role: 'RECRUITER',
        roles: ['Recruiter'],
      },
    };
    let recruiterBlocked = false;
    let recruiterStatus = 0;
    authAdmin(recruiterReq, {}, (err) => {
      if (err) {
        recruiterBlocked = true;
        recruiterStatus = err.statusCode;
      }
    });
    assert(recruiterBlocked && recruiterStatus === 403, 'Recruiter blocked from /admin/* with 403 Forbidden');

    // 1C. Admin Accessing Admin Route
    const adminReq = {
      user: {
        id: 'user-admin-1',
        email: 'admin@mavi.ai',
        role: 'ADMIN',
        roles: ['Admin'],
      },
    };
    let adminAllowed = false;
    authAdmin(adminReq, {}, (err) => {
      if (!err) adminAllowed = true;
    });
    assert(adminAllowed, 'Admin granted access to /admin/*');

    // ----------------------------------------------------
    // 2. Admin Platform Statistics Service
    // ----------------------------------------------------
    console.log('\n--- 2. Testing Admin Platform Statistics ---');
    const stats = await adminService.getPlatformStats();
    assert(typeof stats.totalUsers === 'number', `Total users counted: ${stats.totalUsers}`);
    assert(typeof stats.candidates === 'number', `Candidates counted: ${stats.candidates}`);
    assert(stats.recruiters && typeof stats.recruiters.total === 'number', `Recruiters counted: ${stats.recruiters.total} (verified: ${stats.recruiters.verified}, pending: ${stats.recruiters.pending})`);
    assert(stats.interviews && typeof stats.interviews.total === 'number', `Interviews counted: ${stats.interviews.total} (completed: ${stats.interviews.completed}, inProgress: ${stats.interviews.inProgress})`);
    assert(stats.storage && typeof stats.storage.totalFilesUploaded === 'number', `Storage files counted: ${stats.storage.totalFilesUploaded}`);

    // ----------------------------------------------------
    // 3. Interview Monitoring Service
    // ----------------------------------------------------
    console.log('\n--- 3. Testing Interview Monitoring Service ---');
    const interviewData = await adminService.listInterviews({ page: 1, limit: 5 });
    assert(Array.isArray(interviewData.interviews), `listInterviews returned array of sessions (total: ${interviewData.total})`);
    if (interviewData.interviews.length > 0) {
      const sample = interviewData.interviews[0];
      assert(sample.id && sample.candidate && sample.candidate.email, `Session dossier valid: ID=${sample.id}, Candidate=${sample.candidate.email}, Role=${sample.targetRole}, Status=${sample.status}`);
    } else {
      console.log('   (No mock interview sessions in database yet - empty array returned cleanly)');
    }

    // ----------------------------------------------------
    // 4. Platform Analytics Service
    // ----------------------------------------------------
    console.log('\n--- 4. Testing Platform Analytics Service ---');
    const analytics = await adminService.getPlatformAnalytics();
    assert(Array.isArray(analytics.userTrends), `userTrends returned (${analytics.userTrends.length} monthly intervals)`);
    assert(typeof analytics.completionRate === 'number', `Interview completion rate computed: ${analytics.completionRate}%`);
    assert(analytics.interviewBreakdown && typeof analytics.interviewBreakdown === 'object', `Interview lifecycle breakdown retrieved: ${JSON.stringify(analytics.interviewBreakdown)}`);
    assert(Array.isArray(analytics.roleDistribution), `Role distribution retrieved (${analytics.roleDistribution.length} target tracks)`);

    // ----------------------------------------------------
    // 5. Unified Audit Logs Service
    // ----------------------------------------------------
    console.log('\n--- 5. Testing Unified Audit Logs Service ---');
    const auditData = await adminService.getUnifiedAuditLogs({ page: 1, limit: 5 });
    assert(Array.isArray(auditData.logs), `Audit logs retrieved (${auditData.total} total logged entries)`);
    if (auditData.logs.length > 0) {
      const sampleLog = auditData.logs[0];
      assert(sampleLog.action && sampleLog.actor, `Log entry valid: Action=${sampleLog.action}, Actor=${sampleLog.actor.email}, IP=${sampleLog.ipAddress}`);
    }

    // ----------------------------------------------------
    // 6. Safe System Diagnostics Service
    // ----------------------------------------------------
    console.log('\n--- 6. Testing Safe System Diagnostics ---');
    const health = await adminService.getSystemHealthDetails();
    assert(health.overallStatus === 'HEALTHY' || health.overallStatus === 'DEGRADED' || health.overallStatus === 'healthy', `Overall status: ${health.overallStatus}`);
    assert(health.uptimeFormatted && typeof health.uptimeSeconds === 'number', `Uptime: ${health.uptimeFormatted} (${health.uptimeSeconds}s)`);
    assert(health.databases?.mysql?.status === 'healthy', `MySQL cluster status: ${health.databases?.mysql?.status} (${health.databases?.mysql?.latencyMs}ms)`);
    assert(health.databases?.mongodb?.status, `MongoDB status: ${health.databases?.mongodb?.status} (${health.databases?.mongodb?.latencyMs}ms)`);
    assert(health.databases?.supabase?.status, `Supabase status: ${health.databases?.supabase?.status} (${health.databases?.supabase?.latencyMs}ms)`);
    assert(health.memory?.heapUsedMb > 0, `Node memory: Heap ${health.memory.heapUsedMb}MB / ${health.memory.heapTotalMb}MB (${health.memory.heapUsedPct}% utilized)`);

    // Verify 0 credential leakage
    const healthStr = JSON.stringify(health);
    const hasPassword = healthStr.toLowerCase().includes('password') || healthStr.includes('postgres:') || healthStr.includes('root:');
    assert(!hasPassword, 'Diagnostic payload contains ZERO credentials or passwords');

    // ----------------------------------------------------
    // 7. Platform Governance Settings Service
    // ----------------------------------------------------
    console.log('\n--- 7. Testing Platform Governance Settings Service ---');
    const settings = await adminService.getPlatformSettings();
    assert(settings.platform?.name === 'MaVi AI Interview Platform', `Platform name: ${settings.platform?.name}`);
    assert(Array.isArray(settings.roles?.allowed) && settings.roles.allowed.length === 3, `Strictly 3 canonical roles: ${settings.roles?.allowed?.join(', ')}`);
    assert(settings.auditPolicy?.immutableLedger === true, `Audit policy: Immutable ledger=${settings.auditPolicy?.immutableLedger}, Retention=${settings.auditPolicy?.retentionDays} days`);

    // ----------------------------------------------------
    // 8. User Management & Guarded Operations
    // ----------------------------------------------------
    console.log('\n--- 8. Testing User Management & High-Risk Guards ---');
    const userList = await adminService.listUsers({ page: 1, limit: 5 });
    assert(Array.isArray(userList.users) && userList.users.length > 0, `Users listed: ${userList.users.length} of ${userList.total}`);

    // Test Deletion Protection on Super Admin
    const superAdminEmail = 'nodemoon1718@gmail.com';
    let superAdminUser = await mysql.queryOne('SELECT id, email FROM users WHERE email = ?', [superAdminEmail]);

    if (superAdminUser) {
      let superAdminDeletionBlocked = false;
      try {
        await adminService.deleteUserPermanently(
          { id: 'admin-1', email: 'admin@mavi.ai' },
          superAdminUser.id,
          { confirmationPhrase: 'DELETE USER PERMANENTLY' }
        );
      } catch (err) {
        if (err.statusCode === 403 && (err.message.includes('Super Admin') || err.message.includes('permanently protected'))) {
          superAdminDeletionBlocked = true;
        } else {
          console.error('Unexpected error on super admin deletion test:', err.statusCode, err.message);
        }
      }
      assert(superAdminDeletionBlocked, `Protected super administrator (${superAdminEmail}) cannot be permanently deleted [403 Forbidden]`);
    }

    // Test Missing Confirmation Phrase
    let phraseCheckBlocked = false;
    try {
      await adminService.deleteUserPermanently(
        { id: 'admin-1', email: 'admin@mavi.ai' },
        'some-random-id',
        { confirmationPhrase: 'WRONG PHRASE' }
      );
    } catch (err) {
      if (err.statusCode === 400 && err.message.includes('Confirmation phrase mismatch')) {
        phraseCheckBlocked = true;
      }
    }
    assert(phraseCheckBlocked, 'Permanent user deletion blocked without exact phrase "DELETE USER PERMANENTLY" [400 Bad Request]');

    // ----------------------------------------------------
    // 9. Live HTTP Backend API Test
    // ----------------------------------------------------
    console.log('\n--- 9. Testing Live Backend HTTP Response ---');
    const unauthTest = await new Promise((resolve) => {
      const req = http.get('http://localhost:5000/api/v1/admin/stats', (res) => {
        resolve(res.statusCode);
      });
      req.on('error', () => resolve(null));
    });
    assert(unauthTest === 401, `Unauthenticated request to /api/v1/admin/stats returned 401 Unauthorized (got ${unauthTest})`);

    console.log(`\n====================================================`);
    console.log(`   TEST RESULTS: ${passedTests} / ${totalTests} TESTS PASSED`);
    console.log(`====================================================\n`);

    process.exit(passedTests === totalTests ? 0 : 1);
  } catch (err) {
    console.error('Test execution failed with error:', err);
    process.exit(1);
  }
}

runPhase5AdminTests();
