/**
 * test_phase1_1_hardening.js
 *
 * Automated Test Suite for Phase 1.1: Foundation Hardening & Verification.
 *
 * Verifies:
 * 1. Legacy Experience Data:
 *    - Unknown legacy experience values remain null (not coerced to 0 or FRESHER).
 *    - Nullable years_of_experience in MySQL and MongoDB.
 * 2. Genuine Fresher Preservation:
 *    - Genuine freshers with 0 years are preserved as 0 and FRESHER.
 * 3. Non-Overlapping Experience Tier Boundaries:
 *    - [0, 1) -> FRESHER
 *    - [1, 3) -> ENTRY_LEVEL
 *    - [3, 5) -> EXPERIENCED
 *    - [5, 8) -> SENIOR
 *    - [8, +inf) -> LEADERSHIP
 *    - null / invalid -> UNSPECIFIED
 * 4. Explicit Experience Level Preservation:
 *    - Candidate's explicit tier choice is not overwritten by years auto-resolution.
 * 5. Backend-Owned Taxonomy Integrity:
 *    - Canonical tracks, roles, families, and tiers returned via /api/v1/taxonomy.
 *    - Validation rejects invalid role-track combinations.
 * 6. MySQL-MongoDB Synchronization & Retry Tracking:
 *    - syncStatus subdocument on Profile (mysqlSynced, lastSyncedAt, syncError, retryCount).
 *    - Proper updates to MySQL user_profiles table.
 * 7. On-Demand Sync Reconciliation:
 *    - reconcileProfileSync restores consistency when databases diverge.
 * 8. Idempotency & Repeated Updates:
 *    - Multiple sequential updates do not corrupt data or produce duplicate state.
 * 9. Legacy Profile API Compatibility:
 *    - GET /api/v1/profiles/me, PUT /api/v1/profiles/me, POST /api/v1/profiles/me/reconcile-sync.
 */

const path = require('path');
const mongoose = require(path.resolve('./backend/node_modules/mongoose'));
const jwt = require(path.resolve('./backend/node_modules/jsonwebtoken'));
const crypto = require('crypto');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const profileService = require('../services/profile.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const {
  TRACKS,
  EXPERIENCE_LEVELS,
  ROLES,
  resolveExperienceTierFromYears,
  validateTaxonomySelection,
  findRole,
} = require('../utils/taxonomy');

const API_BASE = 'http://localhost:5000/api/v1';

let totalTests = 0;
let passedTests = 0;
const failures = [];

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    const err = `FAILED: ${message}`;
    failures.push(err);
    console.error(`  ❌ ${err}`);
    throw new Error(err);
  }
  passedTests++;
  console.log(`  ✅ ${message}`);
}

async function apiRequest(endpoint, { method = 'GET', body = null, token = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const opts = { method, headers };
  if (body) {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${endpoint}`, opts);
  let json = null;
  try {
    json = await res.json();
  } catch (e) {
    // text fallback
  }
  return { status: res.status, ok: res.ok, data: json };
}

function createToken(userId, email, roles = ['Candidate']) {
  return jwt.sign(
    {
      userId: userId.toString(),
      id: userId.toString(),
      email,
      roles,
      role: roles[0] || 'Candidate',
    },
    env.JWT_SECRET || 'test-secret',
    { expiresIn: '2h' }
  );
}

async function runHardeningSuite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — PHASE 1.1: FOUNDATION HARDENING VERIFICATION');
  console.log('========================================================================\n');

  // 1. Initialize Database Connections
  await mongoose.connect(env.MONGODB_URI);
  await mysqlService.initialize();

  const testRunId = Date.now();
  const legacyEmail = `hardening.legacy.${testRunId}@mavitest.com`;
  const fresherEmail = `hardening.fresher.${testRunId}@mavitest.com`;
  const explicitEmail = `hardening.explicit.${testRunId}@mavitest.com`;
  const syncEmail = `hardening.sync.${testRunId}@mavitest.com`;

  // Helper to create test user in both MySQL and MongoDB
  async function createTestCandidate(email, name) {
    const mongoUser = await User.create({
      name,
      email,
      role: 'user',
      isActive: true,
    });

    const uuid = crypto.randomUUID();
    mongoUser.supabaseId = uuid;
    await mongoUser.save();

    await mysqlService.query(
      `INSERT INTO users (id, email, status, mongo_user_id)
       VALUES (?, ?, 'active', ?)
       ON DUPLICATE KEY UPDATE mongo_user_id = VALUES(mongo_user_id)`,
      [uuid, email, mongoUser._id.toString()]
    );
    await mysqlService.query(
      `INSERT INTO user_profiles (id, user_id, first_name, last_name, headline, career_track, experience_level, years_of_experience)
       VALUES (?, ?, ?, ?, '', 'UNSPECIFIED', 'UNSPECIFIED', NULL)
       ON DUPLICATE KEY UPDATE headline = VALUES(headline)`,
      [crypto.randomUUID(), uuid, name.split(' ')[0], name.split(' ')[1] || '']
    );

    const [candRole] = await mysqlService.query("SELECT id FROM roles WHERE name = 'Candidate'");
    if (candRole) {
      await mysqlService.query(
        'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
        [uuid, candRole.id]
      );
    }

    const token = createToken(mongoUser._id, email);
    return { user: mongoUser, token, uuid };
  }

  try {
    // =========================================================================
    // TEST SECTION 1: Non-Overlapping Experience Tier Boundaries
    // =========================================================================
    console.log('--- TEST SECTION 1: Non-Overlapping Experience Tier Boundaries ---');
    assert(
      resolveExperienceTierFromYears(0) === 'FRESHER',
      '0 years resolves to FRESHER tier'
    );
    assert(
      resolveExperienceTierFromYears(0.5) === 'FRESHER',
      '0.5 years resolves to FRESHER tier'
    );
    assert(
      resolveExperienceTierFromYears(0.99) === 'FRESHER',
      '0.99 years resolves to FRESHER tier'
    );
    assert(
      resolveExperienceTierFromYears(1.0) === 'ENTRY_LEVEL',
      '1.0 year boundary resolves to ENTRY_LEVEL tier'
    );
    assert(
      resolveExperienceTierFromYears(2.99) === 'ENTRY_LEVEL',
      '2.99 years resolves to ENTRY_LEVEL tier'
    );
    assert(
      resolveExperienceTierFromYears(3.0) === 'EXPERIENCED',
      '3.0 years boundary resolves to EXPERIENCED tier'
    );
    assert(
      resolveExperienceTierFromYears(4.99) === 'EXPERIENCED',
      '4.99 years resolves to EXPERIENCED tier'
    );
    assert(
      resolveExperienceTierFromYears(5.0) === 'SENIOR',
      '5.0 years boundary resolves to SENIOR tier'
    );
    assert(
      resolveExperienceTierFromYears(7.99) === 'SENIOR',
      '7.99 years resolves to SENIOR tier'
    );
    assert(
      resolveExperienceTierFromYears(8.0) === 'LEADERSHIP',
      '8.0 years boundary resolves to LEADERSHIP tier'
    );
    assert(
      resolveExperienceTierFromYears(15.0) === 'LEADERSHIP',
      '15.0 years resolves to LEADERSHIP tier'
    );
    assert(
      resolveExperienceTierFromYears(null) === 'UNSPECIFIED',
      'null years resolves to UNSPECIFIED tier'
    );
    assert(
      resolveExperienceTierFromYears(undefined) === 'UNSPECIFIED',
      'undefined years resolves to UNSPECIFIED tier'
    );
    assert(
      resolveExperienceTierFromYears(-1) === 'UNSPECIFIED',
      'negative years resolves to UNSPECIFIED tier'
    );

    // Verify non-overlapping configuration in EXPERIENCE_LEVELS
    assert(
      EXPERIENCE_LEVELS.FRESHER.minYears === 0 && EXPERIENCE_LEVELS.FRESHER.maxExclusiveYears === 1,
      'EXPERIENCE_LEVELS.FRESHER has boundary [0, 1)'
    );
    assert(
      EXPERIENCE_LEVELS.ENTRY_LEVEL.minYears === 1 && EXPERIENCE_LEVELS.ENTRY_LEVEL.maxExclusiveYears === 3,
      'EXPERIENCE_LEVELS.ENTRY_LEVEL has boundary [1, 3)'
    );
    assert(
      EXPERIENCE_LEVELS.EXPERIENCED.minYears === 3 && EXPERIENCE_LEVELS.EXPERIENCED.maxExclusiveYears === 5,
      'EXPERIENCE_LEVELS.EXPERIENCED has boundary [3, 5)'
    );
    assert(
      EXPERIENCE_LEVELS.SENIOR.minYears === 5 && EXPERIENCE_LEVELS.SENIOR.maxExclusiveYears === 8,
      'EXPERIENCE_LEVELS.SENIOR has boundary [5, 8)'
    );
    assert(
      EXPERIENCE_LEVELS.LEADERSHIP.minYears === 8 && EXPERIENCE_LEVELS.LEADERSHIP.maxExclusiveYears === null,
      'EXPERIENCE_LEVELS.LEADERSHIP has boundary [8, +inf)'
    );

    // =========================================================================
    // TEST SECTION 2: Legacy Profile Experience (Nullable & Not Fresher)
    // =========================================================================
    console.log('\n--- TEST SECTION 2: Legacy Profile Unknown Experience Handling ---');
    const legacy = await createTestCandidate(legacyEmail, 'Legacy Unclassified Candidate');

    // Create legacy profile with null yearsOfExperience
    await Profile.create({
      userId: legacy.user._id,
      headline: 'Legacy Developer',
      careerTrack: 'UNSPECIFIED',
      experienceLevel: 'UNSPECIFIED',
      yearsOfExperience: null,
      onboardingStatus: 'pending',
    });

    const getLegacyRes = await apiRequest('/profiles/me', { token: legacy.token });
    assert(getLegacyRes.status === 200, 'GET /profiles/me succeeds for legacy candidate');
    const legacyProfile = getLegacyRes.data.data.profile;

    assert(
      legacyProfile.yearsOfExperience === null,
      'Legacy profile yearsOfExperience is null (NOT coerced to 0)'
    );
    assert(
      legacyProfile.experienceLevel === 'UNSPECIFIED',
      'Legacy profile experienceLevel is UNSPECIFIED (NOT auto-classified as FRESHER)'
    );

    // Verify MySQL user_profiles has years_of_experience as NULL
    const legacySqlRow = await mysqlService.queryOne(
      'SELECT years_of_experience FROM user_profiles WHERE user_id = ?',
      [legacy.user.supabaseId]
    );
    assert(
      legacySqlRow && legacySqlRow.years_of_experience === null,
      'MySQL user_profiles.years_of_experience is NULL for legacy candidate'
    );

    // =========================================================================
    // TEST SECTION 3: Genuine Fresher Profile (0 Years Preserved)
    // =========================================================================
    console.log('\n--- TEST SECTION 3: Genuine Fresher Preservation ---');
    const fresher = await createTestCandidate(fresherEmail, 'Genuine College Fresher');

    const updateFresherRes = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: fresher.token,
      body: {
        headline: 'Computer Science Graduate',
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'FRESHER',
        yearsOfExperience: 0,
        targetRole: 'Junior Frontend Developer',
        targetRoleId: 'role_fe_developer',
        skills: ['JavaScript', 'React', 'HTML', 'CSS'],
        onboardingStatus: 'completed',
      },
    });

    assert(updateFresherRes.status === 200, 'PUT /profiles/me succeeds for genuine fresher');
    const fresherProfile = updateFresherRes.data.data.profile;

    assert(
      fresherProfile.yearsOfExperience === 0,
      'Genuine fresher yearsOfExperience is preserved as 0 (not null, not undefined)'
    );
    assert(
      fresherProfile.experienceLevel === 'FRESHER',
      'Genuine fresher experienceLevel is preserved as FRESHER'
    );

    // Verify MySQL row
    const fresherSqlRow = await mysqlService.queryOne(
      'SELECT years_of_experience, experience_level, career_track FROM user_profiles WHERE user_id = ?',
      [fresher.user.supabaseId]
    );
    assert(
      fresherSqlRow && fresherSqlRow.years_of_experience === 0,
      'MySQL user_profiles.years_of_experience is 0 for genuine fresher'
    );
    assert(
      fresherSqlRow && fresherSqlRow.experience_level === 'FRESHER',
      'MySQL user_profiles.experience_level is FRESHER'
    );

    // =========================================================================
    // TEST SECTION 4: Explicit Choice Preservation vs Auto-Resolution
    // =========================================================================
    console.log('\n--- TEST SECTION 4: Explicit Experience Level Choice Preservation ---');
    const explicit = await createTestCandidate(explicitEmail, 'Career Changer Candidate');

    // Candidate has 8 years of total career experience, but explicitly chooses ENTRY_LEVEL for this new domain
    const updateExplicitRes = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: explicit.token,
      body: {
        headline: 'Aspiring Cloud Engineer (Prior Systems Admin)',
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'ENTRY_LEVEL', // Explicitly selected
        yearsOfExperience: 8,           // 8 years would normally map to LEADERSHIP
        targetRole: 'Cloud & DevOps Engineer',
        targetRoleId: 'role_devops_engineer',
      },
    });

    assert(updateExplicitRes.status === 200, 'PUT /profiles/me succeeds for explicit choice candidate');
    const explicitProfile = updateExplicitRes.data.data.profile;

    assert(
      explicitProfile.experienceLevel === 'ENTRY_LEVEL',
      'Explicit experienceLevel ENTRY_LEVEL was PRESERVED and not overridden by auto-resolution'
    );
    assert(
      explicitProfile.yearsOfExperience === 8,
      'yearsOfExperience 8 was preserved accurately'
    );

    // Now test auto-resolution when experienceLevel is omitted or 'UNSPECIFIED'
    const updateAutoRes = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: explicit.token,
      body: {
        experienceLevel: 'UNSPECIFIED', // Request auto-resolution
        yearsOfExperience: 6,
      },
    });
    assert(updateAutoRes.status === 200, 'PUT /profiles/me succeeds with unspecified tier');
    assert(
      updateAutoRes.data.data.profile.experienceLevel === 'SENIOR',
      'Auto-resolution accurately mapped 6 years to SENIOR when tier was UNSPECIFIED'
    );

    // =========================================================================
    // TEST SECTION 5: Backend-Authoritative Taxonomy API & Cross-Track Validation
    // =========================================================================
    console.log('\n--- TEST SECTION 5: Backend Taxonomy API & Role-Track Integrity ---');
    const taxRes = await apiRequest('/taxonomy');
    assert(taxRes.status === 200, 'GET /api/v1/taxonomy succeeds');
    const taxData = taxRes.data.data;

    assert(Array.isArray(taxData.tracks) && taxData.tracks.length >= 2, 'Taxonomy returns canonical tracks');
    assert(Array.isArray(taxData.experienceLevels) && taxData.experienceLevels.length >= 5, 'Taxonomy returns canonical tiers');
    assert(Array.isArray(taxData.jobFamilies) && taxData.jobFamilies.length >= 10, 'Taxonomy returns job families');
    assert(Array.isArray(taxData.roles) && taxData.roles.length >= 20, 'Taxonomy returns active canonical roles');

    // Test cross-track validation: Non-technical track with technical SWE role must fail
    const conflictRes = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: explicit.token,
      body: {
        careerTrack: TRACKS.NON_TECHNICAL,
        targetRoleId: 'role_swe_backend', // Belongs to TECHNICAL track
      },
    });
    assert(
      conflictRes.status === 400,
      'API rejects cross-track mismatch (NON_TECHNICAL track with role_swe_backend) with HTTP 400'
    );

    // =========================================================================
    // TEST SECTION 6: MySQL–MongoDB Synchronization & Retry Tracking
    // =========================================================================
    console.log('\n--- TEST SECTION 6: Dual-DB Sync & Retry Tracking ---');
    const syncCand = await createTestCandidate(syncEmail, 'Sync Verification Candidate');

    const updateSyncRes = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: syncCand.token,
      body: {
        headline: 'Lead Solutions Architect',
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'LEADERSHIP',
        yearsOfExperience: 12,
        targetRole: 'Full Stack Developer',
        targetRoleId: 'role_swe_fullstack',
        skills: ['Architecture', 'TypeScript', 'Docker', 'Kubernetes'],
      },
    });

    assert(updateSyncRes.status === 200, 'PUT /profiles/me succeeds for sync candidate');

    // Inspect MongoDB Profile document directly for syncStatus
    const mongoDoc = await Profile.findOne({ userId: syncCand.user._id }).lean();
    assert(mongoDoc && mongoDoc.syncStatus, 'MongoDB Profile contains syncStatus subdocument');
    assert(mongoDoc.syncStatus.mysqlSynced === true, 'syncStatus.mysqlSynced is true');
    assert(mongoDoc.syncStatus.lastSyncedAt !== null, 'syncStatus.lastSyncedAt is populated timestamp');
    assert(mongoDoc.syncStatus.syncError === null, 'syncStatus.syncError is null on success');
    assert(typeof mongoDoc.syncStatus.retryCount === 'number', 'syncStatus.retryCount is tracked');

    // Verify MySQL values match MongoDB
    const syncSqlRow = await mysqlService.queryOne(
      'SELECT headline, career_track, experience_level, years_of_experience, target_role_id FROM user_profiles WHERE user_id = ?',
      [syncCand.user.supabaseId]
    );
    assert(syncSqlRow.headline === 'Lead Solutions Architect', 'MySQL headline is synchronized');
    assert(syncSqlRow.career_track === 'TECHNICAL', 'MySQL career_track is synchronized');
    assert(syncSqlRow.experience_level === 'LEADERSHIP', 'MySQL experience_level is synchronized');
    assert(syncSqlRow.years_of_experience === 12, 'MySQL years_of_experience is synchronized');
    assert(syncSqlRow.target_role_id === 'role_swe_fullstack', 'MySQL target_role_id is synchronized');

    // =========================================================================
    // TEST SECTION 7: Dual-DB Reconciliation Method
    // =========================================================================
    console.log('\n--- TEST SECTION 7: On-Demand Sync Reconciliation ---');

    // Intentionally corrupt/desynchronize MySQL record
    await mysqlService.query(
      `UPDATE user_profiles
       SET headline = 'Corrupted Out-of-sync Headline', career_track = 'NON_TECHNICAL'
       WHERE user_id = ?`,
      [syncCand.user.supabaseId]
    );

    // Verify divergence
    const corruptedRow = await mysqlService.queryOne(
      'SELECT headline FROM user_profiles WHERE user_id = ?',
      [syncCand.user.supabaseId]
    );
    assert(corruptedRow.headline === 'Corrupted Out-of-sync Headline', 'Divergence injected in MySQL');

    // Call reconciliation endpoint: POST /api/v1/profiles/me/reconcile-sync
    const reconcileRes = await apiRequest('/profiles/me/reconcile-sync', {
      method: 'POST',
      token: syncCand.token,
    });

    assert(reconcileRes.status === 200, 'POST /profiles/me/reconcile-sync returns HTTP 200');
    assert(reconcileRes.data.data.success === true, 'Reconciliation reports success');

    // Verify MySQL record has been restored to MongoDB state
    const restoredRow = await mysqlService.queryOne(
      'SELECT headline, career_track FROM user_profiles WHERE user_id = ?',
      [syncCand.user.supabaseId]
    );
    assert(
      restoredRow.headline === 'Lead Solutions Architect',
      'Reconciliation successfully restored MySQL headline from MongoDB'
    );
    assert(
      restoredRow.career_track === 'TECHNICAL',
      'Reconciliation successfully restored MySQL career_track from MongoDB'
    );

    // =========================================================================
    // TEST SECTION 8: Idempotency & Repeated Updates
    // =========================================================================
    console.log('\n--- TEST SECTION 8: Idempotency & Repeated Updates ---');
    let idempotencyPass = true;
    for (let i = 1; i <= 5; i++) {
      const repRes = await apiRequest('/profiles/me', {
        method: 'PUT',
        token: syncCand.token,
        body: {
          headline: 'Lead Solutions Architect',
          careerTrack: TRACKS.TECHNICAL,
          experienceLevel: 'LEADERSHIP',
          yearsOfExperience: 12,
        },
      });
      if (repRes.status !== 200 || repRes.data.data.profile.yearsOfExperience !== 12) {
        idempotencyPass = false;
        break;
      }
    }
    assert(idempotencyPass, '5 consecutive identical updates completed idempotently with 0 errors');

    // =========================================================================
    // TEST SUMMARY
    // =========================================================================
    console.log('\n========================================================================');
    console.log(`ALL TESTS PASSED! (${passedTests}/${totalTests} assertions passed)`);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('\n❌ Test Suite Aborted with Error:', err.message);
  } finally {
    await mongoose.disconnect();
    if (mysqlService.pool) {
      await mysqlService.pool.end();
    }
    process.exit(failures.length > 0 ? 1 : 0);
  }
}

runHardeningSuite();
