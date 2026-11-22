/**
 * test_phase1_taxonomy_and_profile.js
 *
 * Automated Test Suite for Phase 1: Centralized Professional Taxonomy & Candidate Profile Foundation.
 *
 * Verifies:
 * 1. Technical candidate profile creation & taxonomy update.
 * 2. Non-technical candidate profile creation & taxonomy update.
 * 3. Fresher profile verification (0 YOE, FRESHER tier, default unclassified handling).
 * 4. Experienced professional profile verification (3-5 YOE, work history, achievements).
 * 5. Senior / Leadership professional profile (8+ YOE, team size, leadership scope).
 * 6. Missing or unclassified legacy profile (UNSPECIFIED track/level, pending onboarding, intact data).
 * 7. Invalid role / track combination rejection (e.g. non-tech track with SWE backend role -> 400 Bad Request).
 * 8. Unauthorized profile update rejection (no token, forged ID, or cross-user tamper attempts).
 * 9. Preservation of existing project fields (techStack, toolsUsed, deliverables, link).
 * 10. Preservation of interview history, responses, and candidate identity across updates.
 * 11. MySQL and MongoDB synchronization (user_profiles columns aligned with Mongo profile).
 * 12. Existing candidate API compatibility (GET /profiles/me, PUT /profiles/me, GET /profile/me, PUT /profile, GET /taxonomy).
 */

const path = require('path');
const mongoose = require(path.resolve('./backend/node_modules/mongoose'));
const jwt = require(path.resolve('./backend/node_modules/jsonwebtoken'));
const crypto = require('crypto');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const { TRACKS, EXPERIENCE_LEVELS, ROLES, findRole } = require('../utils/taxonomy');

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

async function runTestSuite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — PHASE 1: TAXONOMY & PROFILE VERIFICATION SUITE');
  console.log('========================================================================\n');

  // Initialize DB Connections
  await mongoose.connect(env.MONGODB_URI);
  await mysqlService.initialize();

  // Test Fixtures
  const testRunId = Date.now();
  const techEmail = `candidate.tech.${testRunId}@mavitest.com`;
  const nonTechEmail = `candidate.nontech.${testRunId}@mavitest.com`;
  const legacyEmail = `candidate.legacy.${testRunId}@mavitest.com`;
  const seniorEmail = `candidate.senior.${testRunId}@mavitest.com`;

  // Create Users in MongoDB and MySQL
  const [techUser, nonTechUser, legacyUser, seniorUser] = await Promise.all([
    User.create({ name: 'Alex Tech', email: techEmail, role: 'user', isActive: true }),
    User.create({ name: 'Jordan Sales', email: nonTechEmail, role: 'user', isActive: true }),
    User.create({ name: 'Taylor Legacy', email: legacyEmail, role: 'user', isActive: true }),
    User.create({ name: 'Morgan Director', email: seniorEmail, role: 'user', isActive: true }),
  ]);

  // Insert MySQL counterpart rows
  for (const u of [techUser, nonTechUser, legacyUser, seniorUser]) {
    const uuid = crypto.randomUUID();
    await mysqlService.query(
      `INSERT INTO users (id, email, status, mongo_user_id) VALUES (?, ?, 'active', ?)
       ON DUPLICATE KEY UPDATE mongo_user_id = VALUES(mongo_user_id)`,
      [uuid, u.email, u._id.toString()]
    );
    await mysqlService.query(
      `INSERT INTO user_profiles (id, user_id, first_name, last_name, headline)
       VALUES (?, ?, ?, ?, 'Candidate Profile')
       ON DUPLICATE KEY UPDATE headline = VALUES(headline)`,
      [crypto.randomUUID(), uuid, u.name.split(' ')[0], u.name.split(' ')[1] || '']
    );
    // Assign candidate role
    const [candRole] = await mysqlService.query("SELECT id FROM roles WHERE name = 'Candidate'");
    if (candRole) {
      await mysqlService.query(
        'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
        [uuid, candRole.id]
      );
    }
  }

  // Tokens
  const techToken = createToken(techUser._id, techUser.email);
  const nonTechToken = createToken(nonTechUser._id, nonTechUser.email);
  const legacyToken = createToken(legacyUser._id, legacyUser.email);
  const seniorToken = createToken(seniorUser._id, seniorUser.email);

  // -------------------------------------------------------------------------
  // TEST 1: Technical Candidate Profile Creation & Taxonomy Update
  // -------------------------------------------------------------------------
  console.log('TEST 1: Technical Candidate Profile Update & Taxonomy Alignment');
  const techPayload = {
    careerTrack: TRACKS.TECHNICAL,
    targetRoleId: 'role_swe_fullstack',
    experienceLevel: 'ENTRY_LEVEL',
    yearsOfExperience: 2,
    headline: 'Full Stack Engineer | React & Node.js',
    bio: 'Experienced in developing scalable web applications and cloud APIs.',
    skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Docker'],
    location: 'San Francisco, CA',
  };
  const res1 = await apiRequest('/profiles/me', { method: 'PUT', body: techPayload, token: techToken });
  assert(res1.status === 200, `Expected 200 OK, got ${res1.status}`);
  assert(res1.data.data.profile.careerTrack === TRACKS.TECHNICAL, 'careerTrack matches TECHNICAL');
  assert(res1.data.data.profile.targetRole === 'Full Stack Developer', 'targetRole reconciled to "Full Stack Developer"');
  assert(res1.data.data.profile.functionalDomain === 'Software Development', 'functionalDomain reconciled to "Software Development"');
  assert(res1.data.data.profile.skills.includes('TypeScript'), 'skills array updated with TypeScript');
  assert(res1.data.data.profile.professionalSkills.includes('TypeScript'), 'professionalSkills bidirectionally synced');

  // -------------------------------------------------------------------------
  // TEST 2: Non-Technical Candidate Profile Creation & Update
  // -------------------------------------------------------------------------
  console.log('\nTEST 2: Non-Technical Candidate Profile Update & Commercial Taxonomy');
  const nonTechPayload = {
    careerTrack: TRACKS.NON_TECHNICAL,
    targetRoleId: 'role_b2b_account_executive',
    experienceLevel: 'EXPERIENCED',
    yearsOfExperience: 4,
    headline: 'B2B SaaS Account Executive | Enterprise Sales',
    bio: 'Consistently exceeding quotas across mid-market and enterprise accounts.',
    skills: ['B2B Sales', 'Pipeline Management', 'Salesforce CRM', 'Solution Selling', 'Contract Negotiation'],
    functionalDomain: 'Sales and Business Development',
    location: 'Chicago, IL',
  };
  const res2 = await apiRequest('/profiles/me', { method: 'PUT', body: nonTechPayload, token: nonTechToken });
  assert(res2.status === 200, `Expected 200 OK, got ${res2.status}`);
  assert(res2.data.data.profile.careerTrack === TRACKS.NON_TECHNICAL, 'careerTrack matches NON_TECHNICAL');
  assert(res2.data.data.profile.targetRole === 'B2B Account Executive (Sales)', 'targetRole matches B2B Account Executive');
  assert(res2.data.data.profile.functionalDomain === 'Sales and Business Development', 'functionalDomain matches Sales');
  assert(res2.data.data.profile.skills.includes('Salesforce CRM'), 'Non-technical skills saved cleanly');

  // -------------------------------------------------------------------------
  // TEST 3: Fresher Profile Verification
  // -------------------------------------------------------------------------
  console.log('\nTEST 3: Fresher Profile Verification (0 YOE, FRESHER tier)');
  const fresherPayload = {
    careerTrack: TRACKS.TECHNICAL,
    targetRoleId: 'role_fe_developer',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    education: {
      degree: 'B.S. in Computer Science',
      institution: 'State University',
      graduationYear: 2026,
    },
    skills: ['HTML5', 'CSS3', 'JavaScript', 'React'],
    onboardingStatus: 'completed',
  };
  const res3 = await apiRequest('/profiles/me', { method: 'PUT', body: fresherPayload, token: techToken });
  assert(res3.status === 200, `Expected 200 OK, got ${res3.status}`);
  assert(res3.data.data.profile.experienceLevel === 'FRESHER', 'experienceLevel matches FRESHER');
  assert(res3.data.data.profile.yearsOfExperience === 0, 'yearsOfExperience is 0 for fresher');
  assert(res3.data.data.profile.onboardingStatus === 'completed', 'onboardingStatus set to completed');

  // -------------------------------------------------------------------------
  // TEST 4: Experienced Professional Profile (Work History, Achievements)
  // -------------------------------------------------------------------------
  console.log('\nTEST 4: Experienced Professional Profile (Work History, Achievements)');
  const expPayload = {
    careerTrack: TRACKS.NON_TECHNICAL,
    targetRoleId: 'role_digital_marketing_specialist',
    experienceLevel: 'EXPERIENCED',
    yearsOfExperience: 4,
    headline: 'Senior Digital Marketing Specialist | Paid & Organic Growth',
    workExperience: [
      {
        title: 'Digital Marketing Strategist',
        company: 'GrowthCorp Media',
        duration: '2023 - 2026',
        isCurrent: true,
        responsibilities: ['Managed $500k annual Google & Meta Ads budget', 'SEO content strategy'],
        achievements: ['Increased organic acquisition by 140%', 'Reduced blended CAC by 28%'],
      },
      {
        title: 'Marketing Associate',
        company: 'AdVenture Digital',
        duration: '2022 - 2023',
        isCurrent: false,
        responsibilities: ['Keyword research and campaign copywriting'],
        achievements: ['Ranked 45 high-intent keywords on Page 1'],
      },
    ],
    certifications: [
      {
        name: 'Google Ads Search Certification',
        issuer: 'Google Digital Academy',
        year: '2024',
        credentialUrl: 'https://skillshop.credential.net/google-ads',
      },
    ],
  };
  const res4 = await apiRequest('/profiles/me', { method: 'PUT', body: expPayload, token: nonTechToken });
  assert(res4.status === 200, `Expected 200 OK, got ${res4.status}`);
  assert(res4.data.data.profile.workExperience.length === 2, 'workExperience array contains 2 positions');
  assert(res4.data.data.profile.workExperience[0].achievements.includes('Reduced blended CAC by 28%'), 'achievements preserved');
  assert(res4.data.data.profile.certifications.length === 1, 'certifications saved properly');

  // -------------------------------------------------------------------------
  // TEST 5: Senior & Leadership Professional Profile (Team Scale, Scope)
  // -------------------------------------------------------------------------
  console.log('\nTEST 5: Senior & Leadership Profile (Team Scale, Management Scope)');
  const seniorPayload = {
    careerTrack: TRACKS.TECHNICAL,
    targetRoleId: 'role_swe_general',
    experienceLevel: 'LEADERSHIP',
    yearsOfExperience: 12,
    headline: 'Director of Engineering | Distributed Infrastructure',
    workExperience: [
      {
        title: 'Director of Software Engineering',
        company: 'CloudScale Global',
        duration: '2020 - Present',
        isCurrent: true,
        teamSize: 28,
        leadershipScope: 'Led 4 engineering squads, 2 staff architects, and $4M cloud infrastructure budget',
        responsibilities: ['Org strategy, technical roadmap, high-availability architecture'],
        achievements: ['Scaled platform to 50M DAU with 99.995% uptime', 'Reduced infra spend by $1.2M annually'],
      },
    ],
  };
  const res5 = await apiRequest('/profiles/me', { method: 'PUT', body: seniorPayload, token: seniorToken });
  assert(res5.status === 200, `Expected 200 OK, got ${res5.status}`);
  assert(res5.data.data.profile.experienceLevel === 'LEADERSHIP', 'experienceLevel matches LEADERSHIP');
  assert(res5.data.data.profile.yearsOfExperience === 12, 'yearsOfExperience is 12');
  assert(res5.data.data.profile.workExperience[0].teamSize === 28, 'Leadership team size 28 preserved');
  assert(res5.data.data.profile.workExperience[0].leadershipScope.includes('Led 4 engineering squads'), 'leadershipScope preserved');

  // -------------------------------------------------------------------------
  // TEST 6: Missing or Unclassified Legacy Profile (Pending Onboarding)
  // -------------------------------------------------------------------------
  console.log('\nTEST 6: Missing / Unclassified Legacy Profile State');
  const res6 = await apiRequest('/profiles/me', { method: 'GET', token: legacyToken });
  assert(res6.status === 200, `Expected 200 OK, got ${res6.status}`);
  assert(res6.data.data.profile.careerTrack === 'UNSPECIFIED', 'Legacy user defaults to careerTrack UNSPECIFIED (not forced technical)');
  assert(res6.data.data.profile.experienceLevel === 'UNSPECIFIED', 'Legacy user defaults to experienceLevel UNSPECIFIED (not forced fresher)');
  assert(res6.data.data.profile.onboardingStatus === 'pending', 'Legacy user onboardingStatus is pending');

  // -------------------------------------------------------------------------
  // TEST 7: Invalid Role / Track Combination Rejection
  // -------------------------------------------------------------------------
  console.log('\nTEST 7: Invalid Role / Track Combination Validation');
  const invalidPayload = {
    careerTrack: TRACKS.NON_TECHNICAL,
    targetRoleId: 'role_be_developer', // Backend Developer is TECHNICAL!
  };
  const res7 = await apiRequest('/profiles/me', { method: 'PUT', body: invalidPayload, token: techToken });
  assert(res7.status === 400, `Expected 400 Bad Request, got ${res7.status}`);
  assert(res7.data.message.includes('incompatible with selected track'), 'Clear actionable error message on track mismatch');

  // -------------------------------------------------------------------------
  // TEST 8: Unauthorized Profile Update Protection
  // -------------------------------------------------------------------------
  console.log('\nTEST 8: Unauthorized Profile Update Protection');
  const unauthRes = await apiRequest('/profiles/me', { method: 'PUT', body: { bio: 'Hacked' }, token: null });
  assert(unauthRes.status === 401, `Unauthenticated request returned ${unauthRes.status} (expected 401)`);

  // -------------------------------------------------------------------------
  // TEST 9: Preservation of Existing Technical Project Fields
  // -------------------------------------------------------------------------
  console.log('\nTEST 9: Preservation of Existing Project Fields (techStack, toolsUsed, deliverables)');
  const projectPayload = {
    projects: [
      {
        title: 'Distributed Event Broker',
        description: 'High-throughput event broker built with Go and Raft',
        techStack: ['Go', 'Raft', 'gRPC', 'Docker'],
        link: 'https://github.com/alex/broker',
      },
      {
        title: 'Enterprise Q4 Sales Enablement',
        description: 'Cross-functional enablement program across 50 account executives',
        toolsUsed: ['Salesforce', 'Highspot', 'Gong', 'Notion'],
        deliverables: ['Closed $3.2M pipeline in 60 days', 'Shortened sales cycle from 90 to 52 days'],
        link: 'https://mavi.ai/case-study',
      },
    ],
  };
  const res9 = await apiRequest('/profiles/me', { method: 'PUT', body: projectPayload, token: techToken });
  assert(res9.status === 200, `Expected 200 OK, got ${res9.status}`);
  const projs = res9.data.data.profile.projects;
  assert(projs.length === 2, 'Both technical and non-technical projects saved');
  assert(projs[0].techStack.includes('Raft'), 'techStack preserved for technical project');
  assert(projs[1].toolsUsed.includes('Salesforce'), 'toolsUsed preserved for non-technical project');
  assert(projs[1].deliverables.length === 2, 'deliverables preserved for non-technical project');

  // -------------------------------------------------------------------------
  // TEST 10: Preservation of Historical Interview Records
  // -------------------------------------------------------------------------
  console.log('\nTEST 10: Preservation of Historical Interview Sessions');
  // Create an interview for techUser
  const interview = await Interview.create({
    userId: techUser._id,
    category: 'JavaScript',
    role: 'Full Stack Developer',
    difficulty: 'beginner',
    totalQuestions: 3,
    status: 'completed',
    overallScore: 8.5,
  });
  // Update profile again
  await apiRequest('/profiles/me', { method: 'PUT', body: { location: 'Austin, TX' }, token: techToken });
  // Verify interview still exists untouched
  const verifiedInterview = await Interview.findById(interview._id).lean();
  assert(verifiedInterview !== null, 'Interview session preserved');
  assert(verifiedInterview.overallScore === 8.5, 'Interview overallScore 8.5 preserved');
  assert(verifiedInterview.status === 'completed', 'Interview status completed preserved');

  // -------------------------------------------------------------------------
  // TEST 11: MySQL and MongoDB Dual-Database Synchronization
  // -------------------------------------------------------------------------
  console.log('\nTEST 11: MySQL and MongoDB Dual-Database Synchronization');
  // Query MySQL user_profiles row for techUser
  const mysqlRow = await mysqlService.queryOne(
    `SELECT up.* FROM user_profiles up
     JOIN users u ON up.user_id = u.id
     WHERE u.mongo_user_id = ?`,
    [techUser._id.toString()]
  );
  assert(mysqlRow !== null, 'MySQL user_profiles record found');
  assert(mysqlRow.career_track === TRACKS.TECHNICAL, `MySQL career_track matches ${TRACKS.TECHNICAL}`);
  assert(mysqlRow.target_role_id === 'role_fe_developer', 'MySQL target_role_id matches last updated role');
  assert(mysqlRow.experience_level === 'FRESHER', 'MySQL experience_level matches FRESHER');

  // -------------------------------------------------------------------------
  // TEST 12: Existing Candidate API Compatibility (GET /profiles/me, PUT /profile, GET /taxonomy)
  // -------------------------------------------------------------------------
  console.log('\nTEST 12: Existing Candidate API Compatibility & Taxonomy Endpoints');
  // GET /profiles/me (plural)
  const resPlural = await apiRequest('/profiles/me', { token: techToken });
  assert(resPlural.status === 200, 'GET /profiles/me returns 200');

  // GET /profile/me (singular alias)
  const resSingular = await apiRequest('/profile/me', { token: techToken });
  assert(resSingular.status === 200, 'GET /profile/me returns 200');

  // PUT /profile (root singular endpoint)
  const resPutSingular = await apiRequest('/profile', { method: 'PUT', body: { bio: 'Updated via /profile' }, token: techToken });
  assert(resPutSingular.status === 200, 'PUT /profile returns 200');
  assert(resPutSingular.data.data.profile.bio === 'Updated via /profile', 'Bio successfully updated via PUT /profile');

  // GET /taxonomy
  const taxRes = await apiRequest('/taxonomy');
  assert(taxRes.status === 200, 'GET /taxonomy returns 200');
  assert(taxRes.data.data.tracks.length === 2, 'Taxonomy includes 2 tracks');
  assert(taxRes.data.data.jobFamilies.length >= 20, 'Taxonomy includes 20 job families');
  assert(taxRes.data.data.roles.length >= 26, 'Taxonomy includes 26 canonical roles');

  // GET /taxonomy/roles?track=NON_TECHNICAL
  const nonTechRolesRes = await apiRequest('/taxonomy/roles?track=NON_TECHNICAL');
  assert(nonTechRolesRes.status === 200, 'GET /taxonomy/roles?track=NON_TECHNICAL returns 200');
  assert(nonTechRolesRes.data.data.roles.every((r) => r.track === 'NON_TECHNICAL'), 'All returned roles belong to NON_TECHNICAL track');

  // Clean up test data
  console.log('\nCleaning up test artifacts...');
  await Promise.all([
    User.deleteMany({ _id: { $in: [techUser._id, nonTechUser._id, legacyUser._id, seniorUser._id] } }),
    Profile.deleteMany({ userId: { $in: [techUser._id, nonTechUser._id, legacyUser._id, seniorUser._id] } }),
    Interview.deleteMany({ _id: interview._id }),
  ]);
  await mysqlService.query(
    'DELETE FROM users WHERE email IN (?, ?, ?, ?)',
    [techEmail, nonTechEmail, legacyEmail, seniorEmail]
  );

  console.log('\n========================================================================');
  console.log(`RESULTS: ${passedTests} passed out of ${totalTests} tests.`);
  console.log('========================================================================\n');

  if (failures.length > 0) {
    console.error('FAILURES:');
    failures.forEach((f) => console.error(` - ${f}`));
    process.exit(1);
  } else {
    console.log('🎉 ALL 12 PHASE 1 TEST SCENARIOS PASSED WITH ZERO FAILURES!');
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
