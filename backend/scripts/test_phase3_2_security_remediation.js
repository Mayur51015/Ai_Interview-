/**
 * test_phase3_2_security_remediation.js
 *
 * Phase 3.2: Security Remediation & Backward Compatibility Hardening
 * Comprehensive HTTP + Database Integration Test Suite
 *
 * Verifies:
 *   1. Un-onboarded (UNSPECIFIED) candidate handling (never defaults to TECHNICAL/FRESHER)
 *   2. Rejection of candidate profile spoofing & configuration overrides (HTTP 400)
 *   3. Authentication & authorization on configuration validation (HTTP 401/403/400)
 *   4. MySQL user_profiles sync via functional_domain (no up.job_family column errors)
 *   5. Legacy category validation & backward-compatible interview start
 *   6. Valid Phase 3 configured interview creation & DB persistence
 *   7. Canonical global roles (CANDIDATE, RECRUITER, ADMIN) & Interviewer capability isolation
 *   8. Cross-module regression checks
 */

const assert = require('assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const authMiddleware = require('../middleware/auth');
const interviewConfigEngine = require('../utils/interviewConfigEngine');
const interviewConfigurationService = require('../services/interviewConfiguration.service');
const { INTERVIEW_CATEGORIES } = require('../utils/constants');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p32_${Date.now()}`;

let passed = 0;
let failed = 0;
const findings = [];

function check(group, name, condition, details = '') {
  if (condition) {
    passed += 1;
    findings.push({ group, status: 'VERIFIED', name, details });
    console.log(`  PASS [${group}] ${name}${details ? ` — ${details}` : ''}`);
  } else {
    failed += 1;
    findings.push({ group, status: 'FAILED', name, details });
    console.error(`  FAIL [${group}] ${name}${details ? ` — ${details}` : ''}`);
  }
}

function generateTestToken(userId, email, role = 'user', roles = ['candidate']) {
  return jwt.sign(
    {
      userId: userId.toString(),
      id: userId.toString(),
      email,
      role,
      roles,
      status: 'active',
    },
    env.JWT_SECRET || 'test_jwt_secret',
    { expiresIn: '1h' }
  );
}

async function apiCall(path, { method = 'GET', token = null, body = null } = {}, retries = 2) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let attempt = 0;
  while (attempt <= retries) {
    attempt++;
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if ((res.status === 504 || res.status === 503) && attempt <= retries && path.includes('/start')) {
      console.log(`    [Transient ${res.status}] Retrying ${path} in ${attempt * 2000}ms...`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
      continue;
    }
    return { status: res.status, json };
  }
}

async function main() {
  console.log('\n=====================================================================');
  console.log('MaVi AI Interview — Phase 3.2 Security & Compatibility Test Suite');
  console.log('=====================================================================\n');

  const createdMongoUserIds = [];
  const createdInterviewIds = [];
  const createdMysqlUserIds = [];

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGO_URI || 'mongodb://localhost:27017/mavi-interview');
    }

    // Check backend server health first
    const health = await apiCall('/interview-configurations');
    if (!health.status) {
      throw new Error('Backend server is not reachable on http://localhost:5000/api/v1');
    }

    // -------------------------------------------------------------------------
    // Setup Test Identities (MongoDB + MySQL)
    // -------------------------------------------------------------------------
    // 1. Un-onboarded candidate (No Profile document & no MySQL user_profiles row)
    const userUnclassified = await User.create({
      name: 'P32 Unclassified User',
      email: `${RUN_TAG}_unclassified@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userUnclassified._id);
    const tokenUnclassified = generateTestToken(userUnclassified._id, userUnclassified.email);

    // 2. Onboarded Non-Technical Fresher (SDR)
    const userNonTechFresher = await User.create({
      name: 'P32 NonTech Fresher',
      email: `${RUN_TAG}_nt_fresher@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userNonTechFresher._id);
    await Profile.create({
      userId: userNonTechFresher._id,
      careerTrack: 'NON_TECHNICAL',
      experienceLevel: 'FRESHER',
      targetRole: 'Sales Development Representative',
      targetRoleId: 'role_sdr',
      functionalDomain: 'sales_and_bd',
      yearsOfExperience: 0,
      onboardingStatus: 'completed',
    });
    const tokenNonTechFresher = generateTestToken(userNonTechFresher._id, userNonTechFresher.email);

    // 3. Onboarded Technical Fresher
    const userTechFresher = await User.create({
      name: 'P32 Tech Fresher',
      email: `${RUN_TAG}_tech_fresher@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userTechFresher._id);
    await Profile.create({
      userId: userTechFresher._id,
      careerTrack: 'TECHNICAL',
      experienceLevel: 'FRESHER',
      targetRole: 'Software Engineer',
      targetRoleId: 'role_swe_general',
      functionalDomain: 'software_development',
      yearsOfExperience: 0,
      onboardingStatus: 'completed',
    });
    const tokenTechFresher = generateTestToken(userTechFresher._id, userTechFresher.email);

    // 4. Onboarded Technical Experienced (Custom role test too)
    const userTechExperienced = await User.create({
      name: 'P32 Tech Experienced',
      email: `${RUN_TAG}_tech_exp@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userTechExperienced._id);
    await Profile.create({
      userId: userTechExperienced._id,
      careerTrack: 'TECHNICAL',
      experienceLevel: 'EXPERIENCED',
      targetRole: 'Platform Engineer',
      targetRoleId: null,
      customRoleTitle: 'Platform Engineer',
      functionalDomain: 'cloud_and_devops',
      yearsOfExperience: 5,
      onboardingStatus: 'completed',
    });
    const tokenTechExperienced = generateTestToken(userTechExperienced._id, userTechExperienced.email);

    // 5. MySQL-synced Non-Technical Senior (Mongo Profile intentionally UNSPECIFIED, MySQL populated with functional_domain)
    const userMysqlSynced = await User.create({
      name: 'P32 MySQL Synced HR Senior',
      email: `${RUN_TAG}_mysql_sync@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userMysqlSynced._id);
    await Profile.create({
      userId: userMysqlSynced._id,
      careerTrack: 'UNSPECIFIED',
      experienceLevel: 'UNSPECIFIED',
      onboardingStatus: 'pending',
    });
    const mysqlUserId = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')`,
      [mysqlUserId, userMysqlSynced.email, userMysqlSynced._id.toString()]
    );
    createdMysqlUserIds.push(mysqlUserId);
    await mysql.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES (?, 1)`,
      [mysqlUserId]
    );
    await mysql.query(
      `INSERT INTO user_profiles (id, user_id, first_name, last_name, career_track, experience_level, target_role_id, target_role, functional_domain, onboarding_status)
       VALUES (?, ?, 'Sync', 'Senior', 'NON_TECHNICAL', 'SENIOR', 'role_hr_bp', 'HR Business Partner', 'human_resources', 'completed')`,
      [crypto.randomUUID(), mysqlUserId]
    );
    const tokenMysqlSynced = generateTestToken(userMysqlSynced._id, userMysqlSynced.email);

    // 6. Verified Interviewer Candidate (Candidate global role + VERIFIED interviewer_profiles row in MySQL)
    const userVerifiedInterviewer = await User.create({
      name: 'P32 Verified Interviewer Candidate',
      email: `${RUN_TAG}_verified_interviewer@mavitest.local`,
      role: 'user',
      isEmailVerified: true,
    });
    createdMongoUserIds.push(userVerifiedInterviewer._id);
    const mysqlInterviewerUserId = crypto.randomUUID();
    await mysql.query(
      `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')`,
      [mysqlInterviewerUserId, userVerifiedInterviewer.email, userVerifiedInterviewer._id.toString()]
    );
    createdMysqlUserIds.push(mysqlInterviewerUserId);
    await mysql.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES (?, 1)`,
      [mysqlInterviewerUserId]
    );
    await mysql.query(
      `INSERT INTO interviewer_profiles (id, user_id, headline, company_name, designation, experience_years, bio, verification_status, verified_at)
       VALUES (?, ?, 'Staff Interviewer', 'MaVi Labs', 'Staff Engineer', 9, 'Staff systems interviewer for P3.2 security test', 'VERIFIED', NOW())`,
      [crypto.randomUUID(), mysqlInterviewerUserId]
    );
    const tokenVerifiedInterviewer = generateTestToken(
      userVerifiedInterviewer._id,
      userVerifiedInterviewer.email,
      'user',
      ['candidate']
    );

    // =========================================================================
    // GROUP A: Un-Onboarded & Unauthenticated Handling
    // =========================================================================
    console.log('\n--- GROUP A: Un-Onboarded & Unauthenticated Handling ---');

    const resolvedUnclassified = await interviewConfigurationService.getCandidateProfile(userUnclassified._id);
    check(
      'GROUP_A',
      'Missing Mongo Profile stays UNSPECIFIED (never TECHNICAL/FRESHER)',
      resolvedUnclassified &&
        resolvedUnclassified.careerTrack === 'UNSPECIFIED' &&
        resolvedUnclassified.experienceLevel === 'UNSPECIFIED' &&
        resolvedUnclassified.targetRoleId === null &&
        resolvedUnclassified.functionalDomain === null,
      JSON.stringify(resolvedUnclassified)
    );

    const recUnclassified = await apiCall('/interview-configurations/recommended', { token: tokenUnclassified });
    check(
      'GROUP_A',
      'GET /recommended for UNSPECIFIED user stays UNSPECIFIED with 0 types',
      recUnclassified.status === 200 &&
        recUnclassified.json?.data?.onboardingRequired === true &&
        recUnclassified.json?.data?.candidateSummary?.careerTrack === 'UNSPECIFIED' &&
        recUnclassified.json?.data?.candidateSummary?.experienceLevel === 'UNSPECIFIED' &&
        recUnclassified.json?.data?.primaryConfiguration === null &&
        recUnclassified.json?.data?.totalAvailableTypes === 0,
      `status=${recUnclassified.status}, summary=${JSON.stringify(recUnclassified.json?.data?.candidateSummary)}`
    );

    const listUnclassified = await apiCall('/interview-configurations?track=TECHNICAL&experienceLevel=SENIOR', {
      token: tokenUnclassified,
    });
    check(
      'GROUP_A',
      'GET /interview-configurations with query overrides for UNSPECIFIED candidate ignores overrides',
      listUnclassified.status === 200 &&
        listUnclassified.json?.data?.filtersApplied?.careerTrack === 'UNSPECIFIED' &&
        (listUnclassified.json?.data?.configurations?.length || 0) === 0,
      `status=${listUnclassified.status}, track=${listUnclassified.json?.data?.filtersApplied?.careerTrack}, count=${listUnclassified.json?.data?.configurations?.length}`
    );

    const anonValidate = await apiCall('/interview-configurations/validate', {
      method: 'POST',
      body: { interviewType: 'dsa' },
    });
    check(
      'GROUP_A',
      'POST /validate without authentication rejected with HTTP 401',
      anonValidate.status === 401,
      `HTTP ${anonValidate.status}`
    );

    const badTokenValidate = await apiCall('/interview-configurations/validate', {
      method: 'POST',
      token: 'invalid.jwt.token',
      body: { interviewType: 'dsa' },
    });
    check(
      'GROUP_A',
      'POST /validate with malformed token rejected with HTTP 401',
      badTokenValidate.status === 401,
      `HTTP ${badTokenValidate.status}`
    );

    const unonboardedValidate = await apiCall('/interview-configurations/validate', {
      method: 'POST',
      token: tokenUnclassified,
      body: { interviewType: 'behavioral_star', careerTrack: 'TECHNICAL', experienceLevel: 'SENIOR' },
    });
    check(
      'GROUP_A',
      'POST /validate rejects UNSPECIFIED candidate with HTTP 400 (blocks override)',
      unonboardedValidate.status === 400,
      `HTTP ${unonboardedValidate.status}: ${unonboardedValidate.json?.message}`
    );

    // =========================================================================
    // GROUP B: Candidate Spoofing & Configuration Override Rejection
    // =========================================================================
    console.log('\n--- GROUP B: Candidate Spoofing & Configuration Override Rejection ---');

    const listQueryTamper = await apiCall('/interview-configurations?track=TECHNICAL&experienceLevel=SENIOR&roleId=role_swe_general', {
      token: tokenNonTechFresher,
    });
    check(
      'GROUP_B',
      'GET /interview-configurations ignores query overrides for Non-Tech Fresher candidate',
      listQueryTamper.status === 200 &&
        listQueryTamper.json?.data?.filtersApplied?.careerTrack === 'NON_TECHNICAL' &&
        listQueryTamper.json?.data?.filtersApplied?.experienceLevel === 'FRESHER' &&
        !listQueryTamper.json?.data?.configurations?.some((c) => c.interviewTypeId === 'dsa'),
      `track=${listQueryTamper.json?.data?.filtersApplied?.careerTrack}, exp=${listQueryTamper.json?.data?.filtersApplied?.experienceLevel}`
    );

    const spoofCasesValidate = [
      {
        name: 'Non-Tech Fresher spoofs TECHNICAL SENIOR dsa',
        token: tokenNonTechFresher,
        body: { careerTrack: 'TECHNICAL', experienceLevel: 'SENIOR', interviewType: 'dsa' },
      },
      {
        name: 'Non-Tech Fresher spoofs careerTrack TECHNICAL on shared situational_judgment',
        token: tokenNonTechFresher,
        body: { careerTrack: 'TECHNICAL', interviewType: 'situational_judgment' },
      },
      {
        name: 'Non-Tech Fresher spoofs experienceLevel LEADERSHIP on behavioral_star',
        token: tokenNonTechFresher,
        body: { experienceLevel: 'LEADERSHIP', interviewType: 'behavioral_star' },
      },
      {
        name: 'Non-Tech Fresher spoofs targetRoleId on behavioral_star',
        token: tokenNonTechFresher,
        body: { targetRoleId: 'role_swe_general', interviewType: 'behavioral_star' },
      },
      {
        name: 'Non-Tech Fresher spoofs functionalDomain on behavioral_star',
        token: tokenNonTechFresher,
        body: { functionalDomain: 'software_development', interviewType: 'behavioral_star' },
      },
      {
        name: 'Non-Tech Fresher spoofs customRoleTitle on behavioral_star',
        token: tokenNonTechFresher,
        body: { customRoleTitle: 'VP Engineering', interviewType: 'behavioral_star' },
      },
      {
        name: 'Non-Tech Fresher sends mismatched configurationId on behavioral_star',
        token: tokenNonTechFresher,
        body: { configurationId: 'cfg_behavioral_star_senior', interviewType: 'behavioral_star' },
      },
      {
        name: 'Tech Fresher attempts system_design (disallowedExperienceLevels)',
        token: tokenTechFresher,
        body: { interviewType: 'system_design' },
      },
      {
        name: 'Tech Fresher attempts leadership_executive (allowedExperienceLevels)',
        token: tokenTechFresher,
        body: { interviewType: 'leadership_executive' },
      },
      {
        name: 'Tech Experienced sends incompatible question count (totalQuestions=3 for EXPERIENCED)',
        token: tokenTechExperienced,
        body: { interviewType: 'system_design', difficulty: 'intermediate', durationMinutes: 45, totalQuestions: 3 },
      },
      {
        name: 'Tech Experienced sends incompatible durationMinutes=15 for EXPERIENCED',
        token: tokenTechExperienced,
        body: { interviewType: 'system_design', difficulty: 'intermediate', durationMinutes: 15, totalQuestions: 5 },
      },
    ];

    for (const sc of spoofCasesValidate) {
      const res = await apiCall('/interview-configurations/validate', {
        method: 'POST',
        token: sc.token,
        body: sc.body,
      });
      check('GROUP_B', `POST /validate: ${sc.name}`, res.status === 400, `HTTP ${res.status}: ${res.json?.message}`);
    }

    const spoofCasesStart = [
      {
        name: 'POST /interviews/start: Non-Tech Fresher spoofs TECHNICAL dsa',
        token: tokenNonTechFresher,
        body: {
          category: 'Data Structures & Algorithms',
          role: 'Software Engineer',
          interviewType: 'dsa',
          careerTrack: 'TECHNICAL',
          experienceLevel: 'SENIOR',
          difficulty: 'advanced',
          totalQuestions: 5,
        },
      },
      {
        name: 'POST /interviews/start: Non-Tech Fresher omits interviewType to access System Design',
        token: tokenNonTechFresher,
        body: {
          category: 'System Design',
          role: 'System Architect',
          difficulty: 'intermediate',
          totalQuestions: 5,
        },
      },
      {
        name: 'POST /interviews/start: Tech Fresher omits interviewType to access Executive Leadership',
        token: tokenTechFresher,
        body: {
          category: 'Executive Leadership',
          role: 'VP of Engineering',
          difficulty: 'advanced',
          totalQuestions: 5,
        },
      },
      {
        name: 'POST /interviews/start: Non-Tech Fresher spoofs req.body.userId of Tech Experienced user',
        token: tokenNonTechFresher,
        body: {
          userId: userTechExperienced._id.toString(),
          category: 'System Design',
          role: 'Platform Engineer',
          interviewType: 'system_design',
          difficulty: 'intermediate',
          totalQuestions: 5,
        },
      },
      {
        name: 'POST /interviews/start: Non-Tech Fresher spoofs careerTrack on legacy General HR',
        token: tokenNonTechFresher,
        body: {
          category: 'General HR',
          role: 'HR Specialist',
          careerTrack: 'TECHNICAL',
          difficulty: 'beginner',
          totalQuestions: 3,
        },
      },
      {
        name: 'POST /interviews/start: Tech Experienced sends incompatible totalQuestions=3 on configured system_design',
        token: tokenTechExperienced,
        body: {
          category: 'System Design',
          role: 'Platform Engineer',
          interviewType: 'system_design',
          configurationId: 'cfg_system_design_experienced',
          difficulty: 'intermediate',
          durationMinutes: 45,
          totalQuestions: 3,
        },
      },
    ];

    for (const sc of spoofCasesStart) {
      const res = await apiCall('/interviews/start', {
        method: 'POST',
        token: sc.token,
        body: sc.body,
      });
      if (res.json?.data?.interview?._id) createdInterviewIds.push(res.json.data.interview._id);
      check('GROUP_B', sc.name, res.status === 400, `HTTP ${res.status}: ${res.json?.message}`);
    }

    // =========================================================================
    // GROUP C: MySQL Sync & functional_domain Discrepancy Fix
    // =========================================================================
    console.log('\n--- GROUP C: MySQL Sync & functional_domain Discrepancy Fix ---');

    const syncedProfile = await interviewConfigurationService.getCandidateProfile(userMysqlSynced._id);
    check(
      'GROUP_C',
      'getCandidateProfile syncs MySQL user_profiles via functional_domain without SQL error',
      syncedProfile &&
        syncedProfile.careerTrack === 'NON_TECHNICAL' &&
        syncedProfile.experienceLevel === 'SENIOR' &&
        syncedProfile.targetRoleId === 'role_hr_bp' &&
        syncedProfile.functionalDomain === 'human_resources' &&
        syncedProfile.jobFamily === 'human_resources',
      JSON.stringify({
        track: syncedProfile?.careerTrack,
        exp: syncedProfile?.experienceLevel,
        roleId: syncedProfile?.targetRoleId,
        domain: syncedProfile?.functionalDomain,
      })
    );

    const syncedRec = await apiCall('/interview-configurations/recommended', { token: tokenMysqlSynced });
    check(
      'GROUP_C',
      'GET /recommended honors MySQL-synced NON_TECHNICAL SENIOR profile',
      syncedRec.status === 200 &&
        syncedRec.json?.data?.candidateSummary?.careerTrack === 'NON_TECHNICAL' &&
        syncedRec.json?.data?.candidateSummary?.experienceLevel === 'SENIOR' &&
        syncedRec.json?.data?.candidateSummary?.jobFamily === 'human_resources',
      `status=${syncedRec.status}, body=${JSON.stringify(syncedRec.json?.data?.candidateSummary || syncedRec.json)}`
    );

    // =========================================================================
    // GROUP D: Legacy Category Validation & Backward-Compatible Interview Start
    // =========================================================================
    console.log('\n--- GROUP D: Legacy Category Validation & Backward Compatibility ---');

    const allLegacyValid = INTERVIEW_CATEGORIES.every((c) => interviewConfigEngine.isValidCategory(c));
    const someInvalidRejected = ['FakeCategoryXYZ', 'Random2to100String', '../../etc/passwd', ''].every(
      (c) => !interviewConfigEngine.isValidCategory(c)
    );
    check(
      'GROUP_D',
      'isValidCategory accepts all 19 INTERVIEW_CATEGORIES & rejects arbitrary strings',
      allLegacyValid && someInvalidRejected,
      `allLegacyValid=${allLegacyValid}, invalidRejected=${someInvalidRejected}`
    );

    const arbitraryCatRes = await apiCall('/interviews/start', {
      method: 'POST',
      token: tokenTechFresher,
      body: {
        category: 'NotARealCategory999',
        role: 'Software Engineer',
        difficulty: 'beginner',
        totalQuestions: 3,
      },
    });
    if (arbitraryCatRes.json?.data?.interview?._id) createdInterviewIds.push(arbitraryCatRes.json.data.interview._id);
    check(
      'GROUP_D',
      'POST /interviews/start rejects arbitrary invalid category string with HTTP 400',
      arbitraryCatRes.status === 400,
      `HTTP ${arbitraryCatRes.status}`
    );

    const legacyUnclassifiedJs = await apiCall('/interviews/start', {
      method: 'POST',
      token: tokenUnclassified,
      body: {
        category: 'JavaScript',
        role: 'Frontend Developer',
        difficulty: 'beginner',
        totalQuestions: 3,
      },
    });
    const jsInterview = legacyUnclassifiedJs.json?.data?.interview;
    if (jsInterview?._id) createdInterviewIds.push(jsInterview._id);
    check(
      'GROUP_D',
      'Unclassified candidate starts legacy JavaScript interview with UNSPECIFIED track/level',
      legacyUnclassifiedJs.status === 201 &&
        jsInterview?.careerTrack === 'UNSPECIFIED' &&
        jsInterview?.experienceLevel === 'UNSPECIFIED' &&
        jsInterview?.configurationId === null &&
        jsInterview?.interviewType === null,
      `HTTP ${legacyUnclassifiedJs.status}, track=${jsInterview?.careerTrack}, exp=${jsInterview?.experienceLevel}`
    );
    if (jsInterview?._id) {
      await apiCall(`/interviews/${jsInterview._id}/cancel`, { method: 'POST', token: tokenUnclassified, body: {} });
    }

    const legacyNonTechHr = await apiCall('/interviews/start', {
      method: 'POST',
      token: tokenNonTechFresher,
      body: {
        category: 'General HR',
        role: 'HR Associate',
        difficulty: 'beginner',
        totalQuestions: 3,
      },
    });
    const hrInterview = legacyNonTechHr.json?.data?.interview;
    if (hrInterview?._id) createdInterviewIds.push(hrInterview._id);
    check(
      'GROUP_D',
      'Onboarded Non-Tech Fresher starts legacy General HR interview deriving NON_TECHNICAL/FRESHER from server DB',
      legacyNonTechHr.status === 201 &&
        hrInterview?.careerTrack === 'NON_TECHNICAL' &&
        hrInterview?.experienceLevel === 'FRESHER' &&
        hrInterview?.configurationId === null,
      `HTTP ${legacyNonTechHr.status}, track=${hrInterview?.careerTrack}, exp=${hrInterview?.experienceLevel}`
    );
    if (hrInterview?._id) {
      await apiCall(`/interviews/${hrInterview._id}/cancel`, { method: 'POST', token: tokenNonTechFresher, body: {} });
    }

    // =========================================================================
    // GROUP E: Valid Phase 3 Configured Interview Creation & Persistence
    // =========================================================================
    console.log('\n--- GROUP E: Valid Phase 3 Configured Interview Start & Persistence ---');

    const validValidate = await apiCall('/interview-configurations/validate', {
      method: 'POST',
      token: tokenTechExperienced,
      body: {
        interviewType: 'system_design',
        configurationId: 'cfg_system_design_experienced',
        difficulty: 'intermediate',
        durationMinutes: 45,
        totalQuestions: 5,
      },
    });
    check(
      'GROUP_E',
      'Valid configured validate returns HTTP 200 with server customRoleTitle/functionalDomain',
      validValidate.status === 200 &&
        validValidate.json?.data?.isValid === true &&
        validValidate.json?.data?.normalizedConfig?.customRoleTitle === 'Platform Engineer' &&
        validValidate.json?.data?.normalizedConfig?.functionalDomain === 'cloud_and_devops',
      `HTTP ${validValidate.status}, data=${JSON.stringify(validValidate.json?.data)}`
    );

    const validConfiguredStart = await apiCall('/interviews/start', {
      method: 'POST',
      token: tokenTechExperienced,
      body: {
        category: 'System Design',
        role: 'Platform Engineer',
        interviewType: 'system_design',
        configurationId: 'cfg_system_design_experienced',
        difficulty: 'intermediate',
        durationMinutes: 45,
        totalQuestions: 5,
      },
    });
    const confInterview = validConfiguredStart.json?.data?.interview;
    if (confInterview?._id) createdInterviewIds.push(confInterview._id);
    const dbConfDoc = confInterview?._id ? await Interview.findById(confInterview._id).lean() : null;
    check(
      'GROUP_E',
      'Valid configured start creates session & persists configurationId, interviewType, competencies, duration, questionFormat',
      validConfiguredStart.status === 201 &&
        dbConfDoc &&
        dbConfDoc.userId.toString() === userTechExperienced._id.toString() &&
        dbConfDoc.careerTrack === 'TECHNICAL' &&
        dbConfDoc.experienceLevel === 'EXPERIENCED' &&
        dbConfDoc.configurationId === 'cfg_system_design_experienced' &&
        dbConfDoc.interviewType === 'system_design' &&
        Array.isArray(dbConfDoc.competencies) &&
        dbConfDoc.competencies.length > 0 &&
        dbConfDoc.targetDurationMinutes === 45 &&
        Boolean(dbConfDoc.questionFormat),
      `HTTP ${validConfiguredStart.status}, cfg=${dbConfDoc?.configurationId}, format=${dbConfDoc?.questionFormat}`
    );
    if (confInterview?._id) {
      await apiCall(`/interviews/${confInterview._id}/cancel`, { method: 'POST', token: tokenTechExperienced, body: {} });
    }

    // =========================================================================
    // GROUP F: Global Role & Verified Interviewer Isolation Integrity
    // =========================================================================
    console.log('\n--- GROUP F: Global Role & Verified Interviewer Isolation ---');

    const roleKeys = Object.keys(authMiddleware.CANONICAL_ROLES || {});
    check(
      'GROUP_F',
      'CANONICAL_ROLES contains strictly CANDIDATE, RECRUITER, ADMIN',
      roleKeys.length === 3 &&
        authMiddleware.CANONICAL_ROLES.CANDIDATE === 'CANDIDATE' &&
        authMiddleware.CANONICAL_ROLES.RECRUITER === 'RECRUITER' &&
        authMiddleware.CANONICAL_ROLES.ADMIN === 'ADMIN' &&
        !roleKeys.includes('INTERVIEWER'),
      JSON.stringify(authMiddleware.CANONICAL_ROLES)
    );

    const candPerms = await mysql.query(
      `SELECT p.name FROM role_permissions rp
       JOIN roles r ON rp.role_id = r.id
       JOIN permissions p ON rp.permission_id = p.id
       WHERE r.name = 'Candidate'`
    );
    const candPermNames = candPerms.map((p) => p.name);
    const hasRecruiterOrAdminPerm = candPermNames.some((n) => n.startsWith('recruiter.') || n.startsWith('admin.'));
    check(
      'GROUP_F',
      'MySQL Candidate role has zero recruiter.* or admin.* permissions',
      !hasRecruiterOrAdminPerm && candPermNames.includes('interviewer.profile.manage'),
      `permCount=${candPermNames.length}, hasElevated=${hasRecruiterOrAdminPerm}`
    );

    const viRecruiterStats = await apiCall('/recruiter/stats', { token: tokenVerifiedInterviewer });
    const viAdminStats = await apiCall('/admin/stats', { token: tokenVerifiedInterviewer });
    const viMarketProfile = await apiCall('/expert-interviewers/profile/me', { token: tokenVerifiedInterviewer });
    check(
      'GROUP_F',
      'Verified Interviewer Candidate stays blocked from Recruiter (403) & Admin (403) routes while authorized on Candidate/Interviewer endpoints',
      viRecruiterStats.status === 403 && viAdminStats.status === 403 && (viMarketProfile.status === 200 || viMarketProfile.status === 404),
      `recruiter=${viRecruiterStats.status}, admin=${viAdminStats.status}, interviewerProfile=${viMarketProfile.status} (${JSON.stringify(viMarketProfile.json?.message || 'ok')})`
    );

    // =========================================================================
    // GROUP G: Cross-Module Regression Checks
    // =========================================================================
    console.log('\n--- GROUP G: Cross-Module Regression Checks ---');
    const hrHist = await apiCall('/hr/history', { token: tokenNonTechFresher });
    const resumeVers = await apiCall('/resume/versions', { token: tokenNonTechFresher });
    const intHist = await apiCall('/interviews?page=1&limit=5', { token: tokenNonTechFresher });
    const commPosts = await apiCall('/community/posts?page=1&limit=5');
    check(
      'GROUP_G',
      'Core platform modules operational (HR, Resume, History, Community)',
      hrHist.status === 200 && resumeVers.status === 200 && intHist.status === 200 && commPosts.status === 200,
      `hr=${hrHist.status}, resume=${resumeVers.status}, history=${intHist.status}, community=${commPosts.status}`
    );

    console.log('\n---------------------------------------------------------------------');
    console.log(`Phase 3.2 Suite Result: ${passed} PASSED / ${failed} FAILED (Total: ${passed + failed})`);
    console.log('---------------------------------------------------------------------\n');
  } catch (err) {
    failed += 1;
    console.error('FATAL TEST ERROR:', err);
  } finally {
    // Cleanup temporary records
    if (createdInterviewIds.length > 0) {
      await Interview.deleteMany({ _id: { $in: createdInterviewIds } }).catch(() => {});
    }
    if (createdMongoUserIds.length > 0) {
      await Profile.deleteMany({ userId: { $in: createdMongoUserIds } }).catch(() => {});
      await User.deleteMany({ _id: { $in: createdMongoUserIds } }).catch(() => {});
    }
    for (const mid of createdMysqlUserIds) {
      await mysql.query('DELETE FROM interviewer_profiles WHERE user_id = ?', [mid]).catch(() => {});
      await mysql.query('DELETE FROM user_profiles WHERE user_id = ?', [mid]).catch(() => {});
      await mysql.query('DELETE FROM user_roles WHERE user_id = ?', [mid]).catch(() => {});
      await mysql.query('DELETE FROM users WHERE id = ?', [mid]).catch(() => {});
    }
    await mongoose.disconnect().catch(() => {});
    process.exit(failed > 0 ? 1 : 0);
  }
}

main();
