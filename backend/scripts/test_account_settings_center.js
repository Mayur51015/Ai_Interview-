const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
require('../models/User');
require('../models/Profile');
require('../models/UserSettings');

const API_BASE = 'http://localhost:5000/api/v1';
const MONGO_URI = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
const JWT_SECRET = env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production-min-32-chars';

let testCandidateUser = null;
let testRecruiterUser = null;
let testAdminUser = null;
let candidateToken = null;
let recruiterToken = null;
let adminToken = null;

let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${testName} - ${details}`);
    failed++;
  }
}

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const fetchOptions = {
    method: options.method || 'GET',
    headers,
  };
  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }
  const response = await fetch(url, fetchOptions);
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return {
    status: response.status,
    ok: response.ok,
    data,
  };
}

async function setup() {
  await mongoose.connect(MONGO_URI);
  const User = mongoose.model('User');
  const Profile = mongoose.model('Profile');
  const UserSettings = mongoose.model('UserSettings');

  // 1. Candidate User
  testCandidateUser = await User.findOne({ email: 'candidate.settings.test@mavi.ai' });
  if (!testCandidateUser) {
    testCandidateUser = await User.create({
      name: 'Settings Test Candidate',
      email: 'candidate.settings.test@mavi.ai',
      password: 'InitialPassword123!',
      role: 'user',
      isActive: true,
    });
    await Profile.create({ userId: testCandidateUser._id, headline: 'Junior Dev', skills: ['React', 'Node.js'] });
  } else {
    testCandidateUser.isActive = true;
    testCandidateUser.name = 'Settings Test Candidate';
    testCandidateUser.password = 'InitialPassword123!';
    testCandidateUser.role = 'user';
    await testCandidateUser.save();
  }

  // 2. Recruiter User
  testRecruiterUser = await User.findOne({ email: 'recruiter.settings.test@mavi.ai' });
  if (!testRecruiterUser) {
    testRecruiterUser = await User.create({
      name: 'Settings Test Recruiter',
      email: 'recruiter.settings.test@mavi.ai',
      password: 'RecruiterPassword123!',
      role: 'user',
      isActive: true,
    });
  }

  // 3. Admin User
  testAdminUser = await User.findOne({ email: 'admin.settings.test@mavi.ai' });
  if (!testAdminUser) {
    testAdminUser = await User.create({
      name: 'Settings Test Admin',
      email: 'admin.settings.test@mavi.ai',
      password: 'AdminPassword123!',
      role: 'admin',
      isActive: true,
    });
  }

  // Clean existing UserSettings for candidate to test fresh creation
  await UserSettings.deleteOne({ userId: testCandidateUser._id });

  // Generate tokens
  candidateToken = jwt.sign(
    { userId: testCandidateUser._id.toString(), email: testCandidateUser.email, role: 'candidate', roles: ['Candidate'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  recruiterToken = jwt.sign(
    { userId: testRecruiterUser._id.toString(), email: testRecruiterUser.email, role: 'recruiter', roles: ['Recruiter'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  adminToken = jwt.sign(
    { userId: testAdminUser._id.toString(), email: testAdminUser.email, role: 'admin', roles: ['Admin'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function runTests() {
  console.log('\n================================================================');
  console.log('ACCOUNT SETTINGS CENTER: FULL VERIFICATION SUITE');
  console.log('================================================================\n');

  try {
    await setup();

    // -------------------------------------------------------------------------
    // Test 1: Unauthenticated request rejected with HTTP 401
    // -------------------------------------------------------------------------
    console.log('--- Test 1: Authentication Requirement ---');
    const unauthRes = await apiRequest('/users/settings');
    assert(unauthRes.status === 401, 'Unauthenticated request rejected with HTTP 401', `Got ${unauthRes.status}`);

    // -------------------------------------------------------------------------
    // Test 2: GET /users/settings for Candidate
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: Initial Settings Retrieval & Auto-Provisioning ---');
    const getRes = await apiRequest('/users/settings', {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    assert(getRes.status === 200, 'Candidate settings retrieved with HTTP 200', `Got ${getRes.status}`);
    const settings = getRes.data?.data?.settings;
    assert(Boolean(settings?.account), 'Account block is present');
    assert(settings?.account?.name === 'Settings Test Candidate', 'Account name matches candidate');
    assert(settings?.account?.role === 'CANDIDATE', 'Account role is normalized to CANDIDATE');
    assert(Boolean(settings?.notifications), 'Notifications block is present');
    assert(Boolean(settings?.appearance), 'Appearance block is present');
    assert(Boolean(settings?.preferences), 'Preferences block is present');
    assert(Boolean(settings?.privacy), 'Privacy block is present');
    assert(Boolean(settings?.security), 'Security block is present');
    assert(settings?.appearance?.theme === 'light', 'Default theme is light');

    // -------------------------------------------------------------------------
    // Test 3: PATCH /users/settings - Notification Preferences
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Update Notification Preferences ---');
    const notifRes = await apiRequest('/users/settings', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        notifications: {
          emailInterviewReminders: false,
          inAppInterviewReminders: true,
          digestFrequency: 'weekly',
        },
      },
    });
    assert(notifRes.status === 200, 'Notification settings updated with HTTP 200');
    assert(notifRes.data?.data?.settings?.notifications?.emailInterviewReminders === false, 'emailInterviewReminders updated to false');
    assert(notifRes.data?.data?.settings?.notifications?.digestFrequency === 'weekly', 'digestFrequency updated to weekly');

    // -------------------------------------------------------------------------
    // Test 4: PATCH /users/settings - Appearance Settings
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Update Appearance & Theme Settings ---');
    const appRes = await apiRequest('/users/settings', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        appearance: {
          theme: 'dark',
          fontSize: 'compact',
        },
      },
    });
    assert(appRes.status === 200, 'Appearance settings updated with HTTP 200');
    assert(appRes.data?.data?.settings?.appearance?.theme === 'dark', 'Theme updated to dark');
    assert(appRes.data?.data?.settings?.appearance?.fontSize === 'compact', 'fontSize updated to compact');

    // -------------------------------------------------------------------------
    // Test 5: PATCH /users/settings - Regional & Functional Preferences
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: Update Regional & Functional Preferences ---');
    const prefRes = await apiRequest('/users/settings', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        preferences: {
          language: 'es',
          timezone: 'America/New_York',
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '24h',
          defaultInterviewType: 'behavioral',
        },
      },
    });
    assert(prefRes.status === 200, 'Preferences updated with HTTP 200');
    assert(prefRes.data?.data?.settings?.preferences?.language === 'es', 'Language updated to es');
    assert(prefRes.data?.data?.settings?.preferences?.timezone === 'America/New_York', 'Timezone updated');
    assert(prefRes.data?.data?.settings?.preferences?.dateFormat === 'DD/MM/YYYY', 'Date format updated');
    assert(prefRes.data?.data?.settings?.preferences?.timeFormat === '24h', 'Time format updated');
    assert(prefRes.data?.data?.settings?.preferences?.defaultInterviewType === 'behavioral', 'Default interview type updated');

    // -------------------------------------------------------------------------
    // Test 6: PATCH /users/settings - Privacy Controls
    // -------------------------------------------------------------------------
    console.log('\n--- Test 6: Update Privacy Controls ---');
    const privRes = await apiRequest('/users/settings', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        privacy: {
          profileVisibility: 'recruiters_only',
          showStatsInCommunity: false,
          anonymousCommunity: true,
          allowAnalytics: false,
        },
      },
    });
    assert(privRes.status === 200, 'Privacy controls updated with HTTP 200');
    assert(privRes.data?.data?.settings?.privacy?.profileVisibility === 'recruiters_only', 'Visibility set to recruiters_only');
    assert(privRes.data?.data?.settings?.privacy?.showStatsInCommunity === false, 'Community stats hidden');
    assert(privRes.data?.data?.settings?.privacy?.anonymousCommunity === true, 'Anonymous community enabled');

    // -------------------------------------------------------------------------
    // Test 7: PUT /users/account - Update Personal Name & Phone
    // -------------------------------------------------------------------------
    console.log('\n--- Test 7: Update Account Name & Phone ---');
    const acctRes = await apiRequest('/users/account', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        name: 'Alex Mercer (Updated)',
        phone: '+1 (555) 987-6543',
      },
    });
    assert(acctRes.status === 200, 'Account details updated with HTTP 200');
    assert(acctRes.data?.data?.account?.name === 'Alex Mercer (Updated)', 'Name persisted in User record');
    assert(acctRes.data?.data?.account?.phone === '+1 (555) 987-6543', 'Phone persisted in User record');

    // -------------------------------------------------------------------------
    // Test 8: PUT /users/account - Validation Rejection for Short Name
    // -------------------------------------------------------------------------
    console.log('\n--- Test 8: Account Name Validation (<2 chars) ---');
    const shortNameRes = await apiRequest('/users/account', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { name: 'A' },
    });
    assert(shortNameRes.status === 400, 'Short name rejected with HTTP 400', `Got ${shortNameRes.status}`);

    // -------------------------------------------------------------------------
    // Test 9: POST /users/change-password - Invalid Current Password
    // -------------------------------------------------------------------------
    console.log('\n--- Test 9: Password Change - Invalid Current Password ---');
    const wrongPassRes = await apiRequest('/users/change-password', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        currentPassword: 'WrongPassword!',
        newPassword: 'BrandNewSecurePassword456!',
      },
    });
    assert(wrongPassRes.status === 400, 'Wrong current password rejected with HTTP 400', `Got ${wrongPassRes.status}`);

    // -------------------------------------------------------------------------
    // Test 10: POST /users/change-password - Valid Current Password
    // -------------------------------------------------------------------------
    console.log('\n--- Test 10: Password Change - Valid Current Password ---');
    const passRes = await apiRequest('/users/change-password', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        currentPassword: 'InitialPassword123!',
        newPassword: 'BrandNewSecurePassword456!',
      },
    });
    assert(passRes.status === 200, 'Password changed successfully with HTTP 200');

    // -------------------------------------------------------------------------
    // Test 11: POST /users/export-data - GDPR Data Export
    // -------------------------------------------------------------------------
    console.log('\n--- Test 11: User Data Export (GDPR) ---');
    const expRes = await apiRequest('/users/export-data', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {},
    });
    assert(expRes.status === 200, 'Data export generated with HTTP 200');
    const expData = expRes.data?.data?.export;
    assert(Boolean(expData?.exportMetadata?.exportedAt), 'Export metadata timestamp present');
    assert(expData?.account?.email === testCandidateUser.email, 'Exported account email matches');
    assert(Boolean(expData?.settings), 'Exported archive includes settings');
    assert(Boolean(expData?.profile), 'Exported archive includes profile');
    assert(Array.isArray(expData?.interviews), 'Exported archive includes interviews array');

    // -------------------------------------------------------------------------
    // Test 12: Recruiter Account Settings Retrieval
    // -------------------------------------------------------------------------
    console.log('\n--- Test 12: Recruiter Account Settings ---');
    const recRes = await apiRequest('/users/settings', {
      headers: { Authorization: `Bearer ${recruiterToken}` },
    });
    assert(recRes.status === 200, 'Recruiter settings retrieved with HTTP 200');
    assert(recRes.data?.data?.settings?.account?.role === 'RECRUITER', 'Recruiter role is preserved');

    // -------------------------------------------------------------------------
    // Test 13: Admin Account Settings Retrieval
    // -------------------------------------------------------------------------
    console.log('\n--- Test 13: Admin Account Settings ---');
    const admRes = await apiRequest('/users/settings', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(admRes.status === 200, 'Admin personal settings retrieved with HTTP 200');
    assert(admRes.data?.data?.settings?.account?.role === 'ADMIN', 'Admin role is preserved');

    // -------------------------------------------------------------------------
    // Test 14: DELETE /users/account - Phrase Mismatch Rejection
    // -------------------------------------------------------------------------
    console.log('\n--- Test 14: Account Deletion - Phrase Mismatch ---');
    const mismatchRes = await apiRequest('/users/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { confirmationPhrase: 'DELETE' },
    });
    assert(mismatchRes.status === 400, 'Incomplete confirmation phrase rejected with HTTP 400', `Got ${mismatchRes.status}`);

    // -------------------------------------------------------------------------
    // Test 15: DELETE /users/account - Super Admin Protection Check
    // -------------------------------------------------------------------------
    console.log('\n--- Test 15: Super Admin Account Deletion Protection ---');
    const superAdminToken = jwt.sign(
      { id: '612ccd7c-ae33-487a-a3f7-abad0a642f99', email: 'nodemoon1718@gmail.com', role: 'ADMIN', roles: ['Super Admin', 'Admin'], status: 'active' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    const saDelRes = await apiRequest('/users/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      body: { confirmationPhrase: 'DELETE MY ACCOUNT' },
    });
    assert(saDelRes.status === 403, 'Super Admin deletion blocked with HTTP 403', `Got ${saDelRes.status}`);

    // -------------------------------------------------------------------------
    // Test 16: DELETE /users/account - Candidate Self-Deletion Execution
    // -------------------------------------------------------------------------
    console.log('\n--- Test 16: Candidate Account Self-Deletion Execution ---');
    const delRes = await apiRequest('/users/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { confirmationPhrase: 'DELETE MY ACCOUNT' },
    });
    assert(delRes.status === 200, 'Candidate account deactivated with HTTP 200');
    assert(delRes.data?.data?.success === true, 'Success flag is true');

    // Verify in MongoDB that candidate isActive is false
    const User = mongoose.model('User');
    const updatedUser = await User.findById(testCandidateUser._id);
    assert(updatedUser.isActive === false, 'User account status set to isActive: false in database');

  } catch (globalErr) {
    console.error('Test execution error:', globalErr);
  } finally {
    await mongoose.disconnect();
    console.log('\n================================================================');
    console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log('================================================================\n');
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
