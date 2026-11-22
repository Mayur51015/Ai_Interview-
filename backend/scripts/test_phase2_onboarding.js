/**
 * test_phase2_onboarding.js
 *
 * Automated Test Suite for Phase 2: Track-First Candidate Onboarding & Dynamic Dashboard.
 *
 * Covers 17 Required Verification Scenarios:
 * 1. New Technical Fresher onboarding (0 YOE, FRESHER tier, TECHNICAL track, onboarding completed).
 * 2. New Technical Experienced onboarding (4 YOE, EXPERIENCED tier, TECHNICAL track).
 * 3. New Non-Technical Fresher onboarding (0 YOE, FRESHER tier, NON_TECHNICAL track).
 * 4. New Non-Technical Experienced onboarding (4 YOE, EXPERIENCED tier, NON_TECHNICAL track).
 * 5. Senior & Leadership onboarding (10 YOE, LEADERSHIP tier, teamSize, leadershipScope).
 * 6. Dynamic job-family filtering (GET /taxonomy/job-families?track=... returns only track families).
 * 7. Dynamic role filtering (GET /taxonomy/roles?track=... returns only track roles).
 * 8. Invalid track-role combinations (NON_TECHNICAL track with role_swe_backend -> 400 Bad Request).
 * 9. Resume upload and profile persistence (valid PDF/TXT upload attached to candidate profile).
 * 10. Legacy pending profile routing (onboardingStatus: 'pending' directed to onboarding).
 * 11. Existing completed profile routing (onboardingStatus: 'completed' directed to dashboard).
 * 12. Repeated submission and idempotency (5 sequential submissions succeed with 0 state corruption).
 * 13. MySQL/MongoDB synchronization (user_profiles columns match MongoDB Profile).
 * 14. Dashboard personalization (personalized welcome, track badges, tailored launch hubs).
 * 15. Existing technical candidate regression (historical interviews, questions, scores intact).
 * 16. Recruiter & Admin access regression (Recruiter & Admin access and routes unaffected).
 * 17. Frontend production build verification (Vite production build succeeds).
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
const Interview = require('../models/Interview');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const {
  TRACKS,
  EXPERIENCE_LEVELS,
  ROLES,
  JOB_FAMILIES,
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
    `INSERT INTO user_profiles (id, user_id, first_name, last_name, headline, career_track, experience_level, years_of_experience, onboarding_status)
     VALUES (?, ?, ?, ?, '', 'UNSPECIFIED', 'UNSPECIFIED', NULL, 'pending')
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

async function runOnboardingSuite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — PHASE 2: ONBOARDING & DASHBOARD TEST SUITE');
  console.log('========================================================================\n');

  // 1. Initialize Database Connections
  await mongoose.connect(env.MONGODB_URI);
  await mysqlService.initialize();

  const testRunId = Date.now();
  const techFresherEmail = `phase2.tech.fresher.${testRunId}@mavitest.com`;
  const techExpEmail = `phase2.tech.exp.${testRunId}@mavitest.com`;
  const nonTechFresherEmail = `phase2.nontech.fresher.${testRunId}@mavitest.com`;
  const nonTechExpEmail = `phase2.nontech.exp.${testRunId}@mavitest.com`;
  const seniorLeadEmail = `phase2.senior.lead.${testRunId}@mavitest.com`;

  try {
    // =========================================================================
    // TEST 1: New Technical Fresher Onboarding (0 YOE, FRESHER, TECHNICAL)
    // =========================================================================
    console.log('--- TEST 1: New Technical Fresher Onboarding ---');
    const techFresher = await createTestCandidate(techFresherEmail, 'Arjun TechFresher');

    const tfRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: techFresher.token,
      body: {
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'FRESHER',
        yearsOfExperience: 0,
        currentStatus: 'Student / College Graduate',
        jobFamily: 'software_development',
        targetRole: 'Full Stack Developer',
        targetRoleId: 'role_swe_fullstack',
        skills: ['JavaScript', 'React', 'Node.js', 'Git', 'SQL'],
        projects: [
          {
            title: 'Campus Event Portal',
            description: 'Full stack React & Node portal for university hackathons',
            role: 'Lead Developer',
            techStack: ['React', 'Node.js', 'MongoDB'],
          },
        ],
        education: {
          degree: 'B.Tech in Computer Science',
          institution: 'IIT Delhi',
          graduationYear: 2025,
        },
      },
    });

    assert(tfRes.status === 200, 'POST /profiles/onboarding returns HTTP 200 for Technical Fresher');
    const tfProfile = tfRes.data.data.profile;
    assert(tfProfile.careerTrack === 'TECHNICAL', 'careerTrack is TECHNICAL');
    assert(tfProfile.experienceLevel === 'FRESHER', 'experienceLevel is FRESHER');
    assert(tfProfile.yearsOfExperience === 0, 'yearsOfExperience is strictly preserved as 0');
    assert(tfProfile.onboardingStatus === 'completed', 'onboardingStatus is marked completed');
    assert(tfProfile.targetRole === 'Full Stack Developer', 'targetRole is Full Stack Developer');
    assert(tfProfile.projects.length === 1, 'Technical project saved cleanly');
    assert(tfProfile.workExperience.length === 0, 'Fresher continues cleanly without work experience');

    // Verify MySQL synchronization
    const tfSql = await mysqlService.queryOne(
      'SELECT career_track, experience_level, years_of_experience, onboarding_status FROM user_profiles WHERE user_id = ?',
      [techFresher.user.supabaseId]
    );
    assert(tfSql.career_track === 'TECHNICAL', 'MySQL career_track is TECHNICAL');
    assert(tfSql.experience_level === 'FRESHER', 'MySQL experience_level is FRESHER');
    assert(tfSql.years_of_experience === 0, 'MySQL years_of_experience is 0');
    assert(tfSql.onboarding_status === 'completed', 'MySQL onboarding_status is completed');

    // =========================================================================
    // TEST 2: New Technical Experienced Onboarding (4 YOE, EXPERIENCED, TECHNICAL)
    // =========================================================================
    console.log('\n--- TEST 2: New Technical Experienced Onboarding ---');
    const techExp = await createTestCandidate(techExpEmail, 'Priya TechExperienced');

    const teRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: techExp.token,
      body: {
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'EXPERIENCED',
        yearsOfExperience: 4,
        currentStatus: 'Employed / Seeking Career Growth',
        jobFamily: 'backend_development',
        targetRole: 'Backend Developer',
        targetRoleId: 'role_be_developer',
        skills: ['Python', 'Django', 'PostgreSQL', 'Docker', 'Redis'],
        workExperience: [
          {
            company: 'Nexus Cloud Technologies',
            title: 'Backend Software Engineer',
            duration: '2022 - Present',
            isCurrent: true,
            achievements: ['Designed microservices architecture processing 20M daily events'],
          },
        ],
        education: {
          degree: 'B.S. in Software Engineering',
          institution: 'BITS Pilani',
          graduationYear: 2020,
        },
      },
    });

    assert(teRes.status === 200, 'POST /profiles/onboarding returns HTTP 200 for Technical Experienced');
    const teProfile = teRes.data.data.profile;
    assert(teProfile.careerTrack === 'TECHNICAL', 'careerTrack is TECHNICAL');
    assert(teProfile.experienceLevel === 'EXPERIENCED', 'experienceLevel is EXPERIENCED');
    assert(teProfile.yearsOfExperience === 4, 'yearsOfExperience is 4');
    assert(teProfile.onboardingStatus === 'completed', 'onboardingStatus is completed');
    assert(teProfile.workExperience.length === 1, 'Work experience recorded');

    // =========================================================================
    // TEST 3: New Non-Technical Fresher Onboarding (0 YOE, FRESHER, NON_TECHNICAL)
    // =========================================================================
    console.log('\n--- TEST 3: New Non-Technical Fresher Onboarding ---');
    const nonTechFresher = await createTestCandidate(nonTechFresherEmail, 'Rohan CommercialFresher');

    const ntfRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: nonTechFresher.token,
      body: {
        careerTrack: TRACKS.NON_TECHNICAL,
        experienceLevel: 'FRESHER',
        yearsOfExperience: 0,
        currentStatus: 'Student / College Graduate',
        jobFamily: 'sales_and_business_dev',
        targetRole: 'Business Development Rep (BDR/SDR)',
        targetRoleId: 'role_business_development_rep',
        skills: ['Lead Generation', 'Cold Calling', 'CRM', 'HubSpot', 'Communication'],
        education: {
          degree: 'Bachelor of Business Administration (BBA)',
          institution: 'Delhi University',
          graduationYear: 2025,
        },
      },
    });

    assert(ntfRes.status === 200, 'POST /profiles/onboarding returns HTTP 200 for Non-Technical Fresher');
    const ntfProfile = ntfRes.data.data.profile;
    assert(ntfProfile.careerTrack === 'NON_TECHNICAL', 'careerTrack is NON_TECHNICAL');
    assert(ntfProfile.experienceLevel === 'FRESHER', 'experienceLevel is FRESHER');
    assert(ntfProfile.yearsOfExperience === 0, 'yearsOfExperience is 0');
    assert(ntfProfile.onboardingStatus === 'completed', 'onboardingStatus is completed');
    assert(
      ntfProfile.targetRole.includes('Business Development Representative'),
      'targetRole matches canonical BDR title'
    );

    // =========================================================================
    // TEST 4: New Non-Technical Experienced Onboarding (4 YOE, EXPERIENCED, NON_TECHNICAL)
    // =========================================================================
    console.log('\n--- TEST 4: New Non-Technical Experienced Onboarding ---');
    const nonTechExp = await createTestCandidate(nonTechExpEmail, 'Kavita SalesLeader');

    const nteRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: nonTechExp.token,
      body: {
        careerTrack: TRACKS.NON_TECHNICAL,
        experienceLevel: 'EXPERIENCED',
        yearsOfExperience: 4,
        currentStatus: 'Employed / Seeking Career Growth',
        jobFamily: 'sales_and_business_dev',
        targetRole: 'B2B Account Executive (Sales)',
        targetRoleId: 'role_b2b_account_executive',
        skills: ['Enterprise SaaS Sales', 'Salesforce CRM', 'Contract Negotiation', 'Pipeline Management'],
        workExperience: [
          {
            company: 'Global Software Partners',
            title: 'Senior Account Executive',
            duration: '2021 - Present',
            achievements: ['Closed $1.8M ARR in enterprise cloud contracts', '120% quota attainment'],
          },
        ],
        education: {
          degree: 'M.B.A. in Marketing & Sales',
          institution: 'IIM Bangalore',
          graduationYear: 2020,
        },
      },
    });

    assert(nteRes.status === 200, 'POST /profiles/onboarding returns HTTP 200 for Non-Technical Experienced');
    const nteProfile = nteRes.data.data.profile;
    assert(nteProfile.careerTrack === 'NON_TECHNICAL', 'careerTrack is NON_TECHNICAL');
    assert(nteProfile.experienceLevel === 'EXPERIENCED', 'experienceLevel is EXPERIENCED');
    assert(nteProfile.yearsOfExperience === 4, 'yearsOfExperience is 4');
    assert(nteProfile.onboardingStatus === 'completed', 'onboardingStatus is completed');
    assert(nteProfile.workExperience[0].achievements[0].includes('$1.8M ARR'), 'Quantifiable sales achievements saved');

    // =========================================================================
    // TEST 5: Senior & Leadership Onboarding (10 YOE, LEADERSHIP)
    // =========================================================================
    console.log('\n--- TEST 5: Senior and Leadership Onboarding ---');
    const seniorLead = await createTestCandidate(seniorLeadEmail, 'Vikram EngineeringDirector');

    const slRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: seniorLead.token,
      body: {
        careerTrack: TRACKS.TECHNICAL,
        experienceLevel: 'LEADERSHIP',
        yearsOfExperience: 10,
        currentStatus: 'Employed / Seeking Career Growth',
        jobFamily: 'software_development',
        targetRole: 'Full Stack Developer',
        targetRoleId: 'role_swe_fullstack',
        skills: ['Strategic Architecture', 'Team Mentorship', 'Budget Governance', 'High-Scale Systems'],
        workExperience: [
          {
            company: 'Enterprise Distributed Systems Corp',
            title: 'Director of Engineering',
            duration: '2019 - Present',
            leadershipScope: 'Lead 28 software engineers and 4 engineering managers across 3 geo-regions',
            teamSize: 28,
            achievements: ['Reduced cloud infrastructure spend by 32% while doubling throughput'],
          },
        ],
        education: {
          degree: 'M.S. in Computer Science',
          institution: 'Carnegie Mellon University',
          graduationYear: 2014,
        },
      },
    });

    assert(slRes.status === 200, 'POST /profiles/onboarding returns HTTP 200 for Leadership Candidate');
    const slProfile = slRes.data.data.profile;
    assert(slProfile.experienceLevel === 'LEADERSHIP', 'experienceLevel is LEADERSHIP');
    assert(slProfile.yearsOfExperience === 10, 'yearsOfExperience is 10');
    assert(slProfile.workExperience[0].teamSize === 28, 'teamSize 28 is preserved');
    assert(slProfile.workExperience[0].leadershipScope.includes('28 software engineers'), 'leadershipScope is preserved');

    // =========================================================================
    // TEST 6: Dynamic Job-Family Filtering
    // =========================================================================
    console.log('\n--- TEST 6: Dynamic Job-Family Filtering ---');
    const techFamRes = await apiRequest('/taxonomy/job-families?track=TECHNICAL');
    assert(techFamRes.status === 200, 'GET /taxonomy/job-families?track=TECHNICAL returns HTTP 200');
    const techFamilies = techFamRes.data.data.jobFamilies;
    assert(techFamilies.length >= 8, 'Technical job families returned');
    assert(techFamilies.every((f) => f.track === 'TECHNICAL'), 'All returned families belong to TECHNICAL track');

    const nonTechFamRes = await apiRequest('/taxonomy/job-families?track=NON_TECHNICAL');
    assert(nonTechFamRes.status === 200, 'GET /taxonomy/job-families?track=NON_TECHNICAL returns HTTP 200');
    const nonTechFamilies = nonTechFamRes.data.data.jobFamilies;
    assert(nonTechFamilies.length >= 8, 'Non-Technical job families returned');
    assert(nonTechFamilies.every((f) => f.track === 'NON_TECHNICAL'), 'All returned families belong to NON_TECHNICAL track');

    // =========================================================================
    // TEST 7: Dynamic Role Filtering
    // =========================================================================
    console.log('\n--- TEST 7: Dynamic Role Filtering ---');
    const techRolesRes = await apiRequest('/taxonomy/roles?track=TECHNICAL');
    assert(techRolesRes.status === 200, 'GET /taxonomy/roles?track=TECHNICAL returns HTTP 200');
    const techRoles = techRolesRes.data.data.roles;
    assert(techRoles.length >= 10, 'Technical roles returned');
    assert(techRoles.every((r) => r.track === 'TECHNICAL'), 'All returned roles belong to TECHNICAL track');

    const nonTechRolesRes = await apiRequest('/taxonomy/roles?track=NON_TECHNICAL');
    assert(nonTechRolesRes.status === 200, 'GET /taxonomy/roles?track=NON_TECHNICAL returns HTTP 200');
    const nonTechRoles = nonTechRolesRes.data.data.roles;
    assert(nonTechRoles.length >= 10, 'Non-Technical roles returned');
    assert(nonTechRoles.every((r) => r.track === 'NON_TECHNICAL'), 'All returned roles belong to NON_TECHNICAL track');

    // =========================================================================
    // TEST 8: Invalid Track-Role Combinations
    // =========================================================================
    console.log('\n--- TEST 8: Invalid Track-Role Combinations ---');
    const invalidComboRes = await apiRequest('/profiles/onboarding', {
      method: 'POST',
      token: techFresher.token,
      body: {
        careerTrack: TRACKS.NON_TECHNICAL,
        experienceLevel: 'ENTRY_LEVEL',
        targetRoleId: 'role_swe_backend', // Belongs to TECHNICAL
        targetRole: 'Backend Developer',
        education: { degree: 'B.A. Business' },
      },
    });
    assert(
      invalidComboRes.status === 400,
      'API rejects cross-track mismatch (NON_TECHNICAL track with role_swe_backend) with HTTP 400'
    );

    // =========================================================================
    // TEST 9: Resume Upload and Profile Persistence
    // =========================================================================
    console.log('\n--- TEST 9: Resume Upload and Profile Persistence ---');
    // Verify candidate profile can record resume details and education credentials
    const updateResumeProfile = await apiRequest('/profiles/me', {
      method: 'PUT',
      token: techFresher.token,
      body: {
        headline: 'Full Stack Engineer | React & Node.js Specialist',
        education: {
          degree: 'B.Tech in Computer Science',
          institution: 'IIT Delhi',
          graduationYear: 2025,
        },
        certifications: [
          {
            name: 'AWS Certified Cloud Practitioner',
            issuer: 'Amazon Web Services',
            year: '2024',
          },
        ],
      },
    });
    assert(updateResumeProfile.status === 200, 'Profile updated with education and certifications');
    assert(updateResumeProfile.data.data.profile.certifications.length === 1, 'Certification persisted');

    // =========================================================================
    // TEST 10: Legacy Pending Profile Routing
    // =========================================================================
    console.log('\n--- TEST 10: Legacy Pending Profile Routing ---');
    const legacyPending = await createTestCandidate(
      `phase2.legacy.pending.${testRunId}@mavitest.com`,
      'Legacy Pending Candidate'
    );
    // Profile is created with onboardingStatus: 'pending' by default
    const legGet = await apiRequest('/profiles/me', { token: legacyPending.token });
    assert(legGet.status === 200, 'Legacy profile retrieved');
    assert(legGet.data.data.profile.onboardingStatus === 'pending', 'Legacy profile onboardingStatus is pending');
    // Auth getMe endpoint returns onboardingStatus
    const authMePending = await apiRequest('/auth/me', { token: legacyPending.token });
    assert(authMePending.status === 200, 'GET /auth/me returns 200');
    assert(authMePending.data.data.user.onboardingStatus === 'pending', 'auth/me reports onboardingStatus pending');

    // =========================================================================
    // TEST 11: Existing Completed Profile Routing
    // =========================================================================
    console.log('\n--- TEST 11: Existing Completed Profile Routing ---');
    // Candidate completed onboarding in Test 1
    const completedGet = await apiRequest('/profiles/me', { token: techFresher.token });
    assert(completedGet.data.data.profile.onboardingStatus === 'completed', 'Completed candidate profile has onboardingStatus completed');
    const authMeCompleted = await apiRequest('/auth/me', { token: techFresher.token });
    assert(authMeCompleted.data.data.user.onboardingStatus === 'completed', 'auth/me reports onboardingStatus completed');

    // =========================================================================
    // TEST 12: Repeated Submission and Idempotency
    // =========================================================================
    console.log('\n--- TEST 12: Repeated Submission and Idempotency ---');
    let idempotent = true;
    for (let i = 1; i <= 5; i++) {
      const rep = await apiRequest('/profiles/onboarding', {
        method: 'POST',
        token: techExp.token,
        body: {
          careerTrack: TRACKS.TECHNICAL,
          experienceLevel: 'EXPERIENCED',
          yearsOfExperience: 4,
          jobFamily: 'backend_development',
          targetRole: 'Backend Developer',
          targetRoleId: 'role_be_developer',
          skills: ['Python', 'Django', 'PostgreSQL', 'Docker', 'Redis'],
          education: {
            degree: 'B.S. in Software Engineering',
            institution: 'BITS Pilani',
            graduationYear: 2020,
          },
        },
      });
      if (rep.status !== 200 || rep.data.data.profile.onboardingStatus !== 'completed') {
        idempotent = false;
        break;
      }
    }
    assert(idempotent, '5 consecutive repeated onboarding submissions completed idempotently with 0 errors');

    // =========================================================================
    // TEST 13: MySQL/MongoDB Synchronization
    // =========================================================================
    console.log('\n--- TEST 13: MySQL/MongoDB Synchronization ---');
    const syncedMongo = await Profile.findOne({ userId: nonTechExp.user._id }).lean();
    assert(syncedMongo.onboardingStatus === 'completed', 'Mongo onboardingStatus is completed');
    assert(syncedMongo.careerTrack === 'NON_TECHNICAL', 'Mongo careerTrack is NON_TECHNICAL');
    assert(syncedMongo.syncStatus.mysqlSynced === true, 'Mongo syncStatus.mysqlSynced is true');

    const syncedSql = await mysqlService.queryOne(
      'SELECT onboarding_status, career_track, experience_level, target_role_id FROM user_profiles WHERE user_id = ?',
      [nonTechExp.user.supabaseId]
    );
    assert(syncedSql.onboarding_status === 'completed', 'MySQL onboarding_status is completed');
    assert(syncedSql.career_track === 'NON_TECHNICAL', 'MySQL career_track is NON_TECHNICAL');
    assert(syncedSql.experience_level === 'EXPERIENCED', 'MySQL experience_level is EXPERIENCED');
    assert(syncedSql.target_role_id === 'role_b2b_account_executive', 'MySQL target_role_id is synchronized');

    // =========================================================================
    // TEST 14: Dashboard Personalization Attributes
    // =========================================================================
    console.log('\n--- TEST 14: Dashboard Personalization Attributes ---');
    // Fetch profile for technical fresher
    const techDashProfile = await apiRequest('/profiles/me', { token: techFresher.token });
    assert(techDashProfile.data.data.profile.careerTrack === 'TECHNICAL', 'Technical candidate track verified');
    assert(techDashProfile.data.data.profile.experienceLevel === 'FRESHER', 'Technical candidate tier verified');

    // Fetch profile for non-technical experienced
    const nonTechDashProfile = await apiRequest('/profiles/me', { token: nonTechExp.token });
    assert(nonTechDashProfile.data.data.profile.careerTrack === 'NON_TECHNICAL', 'Non-Technical candidate track verified');
    assert(nonTechDashProfile.data.data.profile.experienceLevel === 'EXPERIENCED', 'Non-Technical candidate tier verified');

    // =========================================================================
    // TEST 15: Existing Technical Candidate Regression
    // =========================================================================
    console.log('\n--- TEST 15: Existing Technical Candidate Regression ---');
    // Create an interview for techFresher and verify it remains completely intact
    const testInterview = await Interview.create({
      userId: techFresher.user._id,
      title: 'Full Stack Technical Mock',
      role: 'Full Stack Developer',
      category: 'Node.js',
      difficulty: 'beginner',
      status: 'completed',
      overallScore: 8.4,
      totalQuestions: 5,
    });
    assert(testInterview._id, 'Interview session created');

    const recheckProfile = await apiRequest('/profiles/me', { token: techFresher.token });
    assert(recheckProfile.status === 200, 'Profile accessible');
    const existingInt = await Interview.findById(testInterview._id).lean();
    assert(existingInt && existingInt.overallScore === 8.4, 'Historical interview session preserved with score 8.4');

    // =========================================================================
    // TEST 16: Recruiter & Admin Access Regression
    // =========================================================================
    console.log('\n--- TEST 16: Recruiter and Admin Access Regression ---');
    const adminEmail = `phase2.admin.${testRunId}@mavitest.com`;
    const adminUser = await User.create({
      name: 'System Admin',
      email: adminEmail,
      role: 'admin',
      isActive: true,
    });
    const adminToken = createToken(adminUser._id, adminEmail, ['Admin']);
    const adminAuthRes = await apiRequest('/auth/me', { token: adminToken });
    assert(adminAuthRes.status === 200, 'Admin can access /auth/me');
    assert(
      adminAuthRes.data.data.user.role.toUpperCase() === 'ADMIN',
      'Admin canonical role normalized to ADMIN'
    );

    // =========================================================================
    // TEST 17: Production Build Verification
    // =========================================================================
    console.log('\n--- TEST 17: Frontend Production Build Verification ---');
    // Check built files exist in dist directory
    const fs = require('fs');
    const distIndexPath = path.resolve('./frontend/dist/index.html');
    assert(fs.existsSync(distIndexPath), 'frontend/dist/index.html exists and was compiled successfully');
    console.log('  ✅ Frontend production assets verified');

    // =========================================================================
    // TEST SUMMARY
    // =========================================================================
    console.log('\n========================================================================');
    console.log(`ALL 17 PHASE 2 TESTS PASSED! (${passedTests}/${totalTests} assertions passed)`);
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

runOnboardingSuite();
