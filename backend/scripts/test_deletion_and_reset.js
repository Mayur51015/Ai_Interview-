const crypto = require('crypto');
const mongoose = require('../node_modules/mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const deletionService = require('../services/deletion.service');
const adminService = require('../services/admin.service');

// Mongo Models
const MongoUser = require('../models/User');
const MongoProfile = require('../models/Profile');
const MongoInterview = require('../models/Interview');
const MongoMetrics = require('../models/PerformanceMetrics');

async function runTests() {
  console.log('==============================================================');
  console.log('   MAVI AI INTERVIEW — DELETION & RESET TEST SUITE            ');
  console.log('==============================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✔ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${testName}`);
      failed++;
    }
  }

  try {
    // Connect MongoDB if needed
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // -------------------------------------------------------------
    // TEST GROUP 1: Protected Super Admin Immutability
    // -------------------------------------------------------------
    console.log('\n--- 1. Protected Super Admin Account Verification ---');

    const superAdminRow = await mysqlService.queryOne(
      'SELECT id, email, status FROM users WHERE email = ?',
      ['nodemoon1718@gmail.com']
    );

    assert(Boolean(superAdminRow), "Super Admin record exists in MySQL for 'nodemoon1718@gmail.com'");
    assert(superAdminRow?.status === 'active', "Super Admin account status is 'active'");

    // Verify Super Admin role is mapped
    const roles = await mysqlService.query(
      `SELECT r.name FROM user_roles ur
       JOIN roles r ON ur.role_id = r.id
       WHERE ur.user_id = ?`,
      [superAdminRow.id]
    );
    const hasSARole = roles.some((r) => r.name === 'Super Admin');
    assert(hasSARole, "User 'nodemoon1718@gmail.com' has 'Super Admin' role assigned in MySQL");

    // Test isProtectedSuperAdmin helper
    const isProtected = await deletionService.isProtectedSuperAdmin(superAdminRow.id, 'nodemoon1718@gmail.com');
    assert(isProtected === true, 'deletionService.isProtectedSuperAdmin correctly identifies protected identity');

    // Test Deletion Preview on Protected Super Admin
    const saPreview = await deletionService.getUserDeletionPreview(superAdminRow.id);
    assert(saPreview.isProtected === true && saPreview.canDelete === false, 'getUserDeletionPreview forbids deletion of protected Super Admin');

    // Attempt deletion of Protected Super Admin (Must throw 403)
    let saDeleteBlocked = false;
    try {
      await deletionService.deleteUserPermanently(
        { id: 'some-admin', email: 'admin@test.com' },
        superAdminRow.id,
        { confirmationPhrase: 'DELETE USER' }
      );
    } catch (err) {
      if (err.statusCode === 403 || err.message.includes('permanently protected')) {
        saDeleteBlocked = true;
      }
    }
    assert(saDeleteBlocked, 'Permanent deletion of protected Super Admin is rejected with 403 Forbidden');

    // Attempt suspension of Protected Super Admin (Must throw 403)
    let saSuspendBlocked = false;
    try {
      await adminService.setUserStatus('some-other-admin', superAdminRow.id, 'suspended');
    } catch (err) {
      if (err.statusCode === 403 || err.message.includes('permanently protected')) {
        saSuspendBlocked = true;
      }
    }
    assert(saSuspendBlocked, 'Suspension of protected Super Admin is rejected with 403 Forbidden');

    // -------------------------------------------------------------
    // TEST GROUP 2: Authorization & Privilege Escalation Checks
    // -------------------------------------------------------------
    console.log('\n--- 2. Authorization & RBAC Boundaries ---');

    // Candidate attempting platform reset authorization check
    let candidateBlocked = false;
    try {
      await deletionService.verifyCallerIsSuperAdmin({ id: 'candidate-id', email: 'candidate@test.com' });
    } catch (err) {
      if (err.statusCode === 403) candidateBlocked = true;
    }
    assert(candidateBlocked, 'Candidate identity cannot authorize Super Admin platform reset');

    // Recruiter attempting platform reset authorization check
    let recruiterBlocked = false;
    try {
      await deletionService.verifyCallerIsSuperAdmin({ id: 'recruiter-id', email: 'recruiter@test.com' });
    } catch (err) {
      if (err.statusCode === 403) recruiterBlocked = true;
    }
    assert(recruiterBlocked, 'Recruiter identity cannot authorize Super Admin platform reset');

    // Platform reset validation with valid Super Admin caller
    const superAdminContext = { id: superAdminRow.id, email: 'nodemoon1718@gmail.com' };
    const isCallerVerified = await deletionService.verifyCallerIsSuperAdmin(superAdminContext);
    assert(isCallerVerified === true, 'Verified Super Admin caller (nodemoon1718@gmail.com) passes authorization');

    // -------------------------------------------------------------
    // TEST GROUP 3: Isolated Test User Cascading Permanent Deletion
    // -------------------------------------------------------------
    console.log('\n--- 3. Permanent Deletion of Ordinary Test User ---');

    const testUuid = crypto.randomUUID();
    const testEmail = `del_test_${Date.now()}@mavitest.com`;

    // 1. Create test records in MySQL
    await mysqlService.transaction(async (conn) => {
      await conn.execute('INSERT INTO users (id, email, status) VALUES (?, ?, ?)', [testUuid, testEmail, 'active']);
      await conn.execute(
        'INSERT INTO user_profiles (id, user_id, first_name, last_name, headline) VALUES (?, ?, ?, ?, ?)',
        [crypto.randomUUID(), testUuid, 'Ephemeral', 'Tester', 'Deletion QA Record']
      );
      await conn.execute(
        'INSERT INTO user_preferences (id, user_id, theme, email_notifications, sound_effects) VALUES (?, ?, ?, ?, ?)',
        [crypto.randomUUID(), testUuid, 'dark', true, true]
      );
      const [candRole] = await conn.execute("SELECT id FROM roles WHERE name = 'Candidate'");
      if (candRole.length > 0) {
        await conn.execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [testUuid, candRole[0].id]);
      }
    });

    // 2. Create test records in MongoDB
    const testMongoUser = await MongoUser.create({
      supabaseId: testUuid,
      name: 'Ephemeral Tester',
      email: testEmail,
      role: 'user',
      isActive: true,
    });

    await MongoProfile.create({ userId: testMongoUser._id });
    await MongoMetrics.create({ userId: testMongoUser._id });
    await MongoInterview.create({
      userId: testMongoUser._id,
      role: 'Full Stack Engineer',
      category: 'technical',
      topic: 'React Technical Interview',
      level: 'Mid',
      status: 'completed',
    });

    // Verify test records exist prior to deletion
    const preCheckMySQL = await mysqlService.queryOne('SELECT id FROM users WHERE id = ?', [testUuid]);
    const preCheckMongo = await MongoUser.findOne({ email: testEmail });
    assert(Boolean(preCheckMySQL && preCheckMongo), 'Isolated test records successfully provisioned across MySQL & MongoDB');

    // Test Deletion Preview on test user
    const userPreview = await deletionService.getUserDeletionPreview(testUuid);
    assert(userPreview.canDelete === true, 'getUserDeletionPreview confirms test user is deletable');
    assert(userPreview.recordsCount.mongodb.totalDocuments >= 3, 'getUserDeletionPreview captures MongoDB documents count');
    assert(userPreview.recordsCount.mysql.totalRelational >= 1, 'getUserDeletionPreview captures MySQL relational rows count');

    // Test Deletion Confirmation Phrase Guard
    let wrongPhraseBlocked = false;
    try {
      await deletionService.deleteUserPermanently(
        superAdminContext,
        testUuid,
        { confirmationPhrase: 'INCORRECT PHRASE' }
      );
    } catch (err) {
      if (err.statusCode === 400) wrongPhraseBlocked = true;
    }
    assert(wrongPhraseBlocked, "Permanent deletion rejects incorrect confirmation phrase (expects 'DELETE USER')");

    // Execute permanent deletion
    const delResult = await deletionService.deleteUserPermanently(
      superAdminContext,
      testUuid,
      { confirmationPhrase: 'DELETE USER', ipAddress: '127.0.0.1' }
    );

    assert(delResult.success === true, 'Permanent deletion pipeline executed successfully');
    assert(delResult.stages.mysql === 'COMPLETED', "MySQL relational deletion stage marked 'COMPLETED'");
    assert(delResult.stages.mongodb === 'COMPLETED', "MongoDB collections deletion stage marked 'COMPLETED'");

    // Verify test user no longer exists in MySQL
    const postCheckMySQL = await mysqlService.queryOne('SELECT id FROM users WHERE id = ?', [testUuid]);
    const postCheckProfiles = await mysqlService.queryOne('SELECT id FROM user_profiles WHERE user_id = ?', [testUuid]);
    assert(!postCheckMySQL && !postCheckProfiles, 'Test user and profiles completely removed from MySQL relational database');

    // Verify test user no longer exists in MongoDB
    const postCheckMongoUser = await MongoUser.findOne({ email: testEmail });
    const postCheckMongoInterviews = await MongoInterview.countDocuments({ userId: testMongoUser._id });
    assert(!postCheckMongoUser && postCheckMongoInterviews === 0, 'Test user and interviews completely removed from MongoDB store');

    // Verify security audit log record
    const auditRecord = await mysqlService.queryOne(
      "SELECT * FROM security_audit_logs WHERE target_user_id = ? AND operation_type = 'PERMANENT_USER_DELETION'",
      [testUuid]
    );
    assert(Boolean(auditRecord && auditRecord.status === 'SUCCESS'), "Dedicated security_audit_logs entry recorded with status 'SUCCESS'");

    // -------------------------------------------------------------
    // TEST GROUP 4: Complete Platform Reset Preview & Safety Guards
    // -------------------------------------------------------------
    console.log('\n--- 4. Complete Platform Reset Preview & Safety Gates ---');

    const resetPreview = await deletionService.getPlatformResetPreview(superAdminContext);

    assert(Boolean(resetPreview.backupReference), 'Platform reset preview generated verified backup reference token');
    assert(resetPreview.protectedSuperAdmin.email === 'nodemoon1718@gmail.com', 'Platform reset preview explicitly guarantees preservation of nodemoon1718@gmail.com');
    assert(resetPreview.deletionScope.mysql.usersToDelete >= 0, 'Platform reset preview calculates non-protected user deletion scope');
    assert(resetPreview.preservedAssets.length >= 4, 'Platform reset preview verifies 0 schema/table/bucket destruction guarantee');

    // Safety Gate 1: Wrong confirmation phrase
    let gate1Blocked = false;
    try {
      await deletionService.executePlatformReset(superAdminContext, {
        confirmationPhrase: 'RESET',
        confirmEmail: 'nodemoon1718@gmail.com',
        backupReference: resetPreview.backupReference,
      });
    } catch (err) {
      if (err.statusCode === 400) gate1Blocked = true;
    }
    assert(gate1Blocked, "Platform reset rejects invalid confirmation phrase (expects 'RESET MAVI PLATFORM')");

    // Safety Gate 2: Wrong confirmation email
    let gate2Blocked = false;
    try {
      await deletionService.executePlatformReset(superAdminContext, {
        confirmationPhrase: 'RESET MAVI PLATFORM',
        confirmEmail: 'attacker@evil.com',
        backupReference: resetPreview.backupReference,
      });
    } catch (err) {
      if (err.statusCode === 400) gate2Blocked = true;
    }
    assert(gate2Blocked, 'Platform reset rejects mismatched confirmation email');

    // Safety Gate 3: Missing backup reference
    let gate3Blocked = false;
    try {
      await deletionService.executePlatformReset(superAdminContext, {
        confirmationPhrase: 'RESET MAVI PLATFORM',
        confirmEmail: 'nodemoon1718@gmail.com',
        backupReference: '',
      });
    } catch (err) {
      if (err.statusCode === 400) gate3Blocked = true;
    }
    assert(gate3Blocked, 'Platform reset rejects missing verified backup reference');

    // Safety Gate 4: Non-Super Admin caller
    let gate4Blocked = false;
    try {
      await deletionService.executePlatformReset(
        { id: 'random-user', email: 'random@test.com' },
        {
          confirmationPhrase: 'RESET MAVI PLATFORM',
          confirmEmail: 'nodemoon1718@gmail.com',
          backupReference: resetPreview.backupReference,
        }
      );
    } catch (err) {
      if (err.statusCode === 403) gate4Blocked = true;
    }
    assert(gate4Blocked, 'Platform reset rejects unauthorized non-Super Admin caller with 403 Forbidden');

    // Maintenance lock test
    const lock = await deletionService.checkPlatformLock();
    assert(lock && lock.is_locked === 0, 'System maintenance lock is idle and ready');

    // -------------------------------------------------------------
    // TEST SUMMARY
    // -------------------------------------------------------------
    console.log('\n==============================================================');
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('==============================================================');

    if (failed === 0) {
      console.log('✅ ALL SUPER ADMIN PROTECTION, USER DELETION & RESET GATES VERIFIED!\n');
      process.exit(0);
    } else {
      console.error('❌ Some tests failed.');
      process.exit(1);
    }
  } catch (globalErr) {
    console.error('Unhandled test error:', globalErr);
    process.exit(1);
  }
}

runTests();
