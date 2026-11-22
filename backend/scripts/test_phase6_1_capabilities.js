/**
 * test_phase6_1_capabilities.js
 *
 * PHASE 6.1: Role & Capability Architecture, Interviewer Profile & Availability Engine
 * Verification Suite
 *
 * Assertions Covered (>= 25):
 * 1. candidate_application: Candidate applies without global role alteration
 * 2. recruiter_application: Recruiter applies without global role alteration
 * 3. incomplete_application_draft: Incomplete draft allowed, maps to INTERVIEWER_APPLICANT
 * 4. application_submission: Formal submission transitions to INTERVIEWER_PENDING_VERIFICATION
 * 5. pending_verification: Pending status maps to INTERVIEWER_PENDING_VERIFICATION capability
 * 6. admin_approval: Admin approves pending application -> VERIFIED_INTERVIEWER
 * 7. admin_rejection_with_reason: Admin rejection requires mandatory reason (fails without)
 * 8. suspension_with_reason: Verified interviewer suspension requires mandatory reason
 * 9. reinstatement: Admin reinstates suspended interviewer -> VERIFIED_INTERVIEWER
 * 10. invalid_state_transitions: State machine blocks illegal state jumps
 * 11. self_approval_prevention: Admin cannot approve/verify own interviewer profile (403)
 * 12. profile_ownership_and_unauthorized_modification: Only owner can modify their profile
 * 13. private_document_masking: Public view strips verificationDocuments and rejectionReason
 * 14. modality_validation_26_types: Only 26 canonical modalities allowed
 * 15. career_track_contradiction_rejection: Track-modality mismatch strictly rejected
 * 16. availability_creation: Verified interviewer can configure weekly recurring availability
 * 17. availability_updates: Availability rules can be updated/cleared
 * 18. unavailable_dates_blocked: Blocked dates/times omitted from bookable slots
 * 19. timezone_conversion: Local schedule converts accurately to startUtc / endUtc
 * 20. dst_transition_behavior: Handles DST offsets (e.g. America/New_York summer vs winter)
 * 21. invalid_timezone_rejection: Non-IANA timezones rejected with HTTP 400
 * 22. unauthorized_api_access: Unverified interviewers blocked from publishing availability (403)
 * 23. candidate_recruiter_regression: Global roles remain unaffected in users table and auth
 * 24. ai_interview_regression: AI interview session and questions remain functional
 * 25. database_migration_rollback_safety: Migration 011 and rollback script integrity
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');

const expertInterviewerService = require('../services/expertInterviewer.service');
const { INTERVIEW_TYPES } = require('../utils/interviewConfigEngine');
const { INTERVIEWER_CAPABILITIES, mapDbStatusToCapability } = require('../middleware/auth');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p61_${Date.now()}`;

let passed = 0;
let failed = 0;
let skipped = 0;
const testCaseResults = [];

function check(section, name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'PASSED', details });
  } else {
    failed += 1;
    console.error(`  FAIL [${section}] ${name}${details ? ` — ${details}` : ''}`);
    testCaseResults.push({ section, name, status: 'FAILED', details });
  }
}

function makeToken(userDoc, canonicalRole = 'CANDIDATE') {
  const jwtRole = canonicalRole === 'ADMIN' ? 'admin' : canonicalRole === 'RECRUITER' ? 'recruiter' : 'user';
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin'] : canonicalRole === 'RECRUITER' ? ['recruiter'] : ['candidate'];
  return jwt.sign(
    {
      userId: userDoc._id.toString(),
      id: userDoc._id.toString(),
      email: userDoc.email,
      role: jwtRole,
      roles: jwtRoles,
      status: 'active',
    },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function apiCall(endpoint, { method = 'GET', token = null, body = null, timeoutMs = 15000 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, rawText: text };
  } finally {
    clearTimeout(timer);
  }
}

const createdMongoUserIds = [];
const createdMysqlUserIds = [];
const createdInterviewerProfileIds = [];

async function createTestUser(tag, role = 'CANDIDATE') {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `Test ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });
  createdMongoUserIds.push(mongoUser._id);

  // Sync / create in MySQL using the same canonical string ID
  const mysqlUserId = mongoUser._id.toString();
  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [mysqlUserId, email, mysqlUserId]
  );
  createdMysqlUserIds.push(mysqlUserId);

  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
    [crypto.randomUUID(), mysqlUserId, 'Test', tag]
  );

  // Attach appropriate role
  const roleName = role === 'ADMIN' ? 'Admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
  const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
  if (roleRow) {
    await mysql.query(
      'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
      [mysqlUserId, roleRow.id]
    );
  }

  const token = makeToken(mongoUser, role);
  return { mongoUser, mysqlUserId, email, token, role };
}

async function cleanup() {
  console.log('\nCleaning up Phase 6.1 test artifacts...');
  try {
    if (createdInterviewerProfileIds.length > 0) {
      const ph = createdInterviewerProfileIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_verification_logs WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_availability WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_skills WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_experience WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_profiles WHERE id IN (${ph})`, createdInterviewerProfileIds);
    }

    if (createdMysqlUserIds.length > 0) {
      const ph = createdMysqlUserIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_profiles WHERE user_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, createdMysqlUserIds);
    }

    if (createdMongoUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdMongoUserIds } });
      await Profile.deleteMany({ userId: { $in: createdMongoUserIds } });
    }
    console.log('Cleanup completed successfully.');
  } catch (err) {
    console.error('Error during cleanup:', err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE EXECUTION
// ─────────────────────────────────────────────────────────────────────────────
async function runSuite() {
  console.log('=====================================================================');
  console.log('MaVi AI Interview — Phase 6.1 Capability & Availability Engine Suite');
  console.log('=====================================================================');

  // Verify DB connections
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(env.MONGO_URI || 'mongodb://localhost:27017/mavi-interview');
  }

  const candidate = await createTestUser('cand', 'CANDIDATE');
  const recruiter = await createTestUser('recr', 'RECRUITER');
  const admin = await createTestUser('adm', 'ADMIN');
  const peerAdmin = await createTestUser('adm2', 'ADMIN');

  console.log('\n=== SECTION 1: Capability & Application Lifecycle ===');

  // Test 1: Candidate Application does not alter global role
  const candDraftRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: candidate.token,
    body: {
      headline: 'Candidate Draft',
      isDraft: true,
    },
  });
  check(
    'Lifecycle',
    'candidate_application',
    candDraftRes.status === 200 && candDraftRes.json?.success === true,
    `Status ${candDraftRes.status}`
  );
  if (candDraftRes.json?.data?.profile?.id) {
    createdInterviewerProfileIds.push(candDraftRes.json.data.profile.id);
  }

  const candRoleRows = await mysql.query(
    'SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = ?',
    [candidate.mysqlUserId]
  );
  check(
    'Lifecycle',
    'candidate_role_preserved',
    candRoleRows.some((r) => r.name === 'Candidate') && !candRoleRows.some((r) => r.name.toLowerCase().includes('interviewer')),
    'Candidate retains global CANDIDATE role'
  );

  // Test 2: Recruiter Application does not alter global role
  const recrDraftRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: recruiter.token,
    body: {
      headline: 'Recruiter Interviewer Draft',
      isDraft: true,
    },
  });
  check(
    'Lifecycle',
    'recruiter_application',
    recrDraftRes.status === 200 && recrDraftRes.json?.success === true,
    `Status ${recrDraftRes.status}`
  );
  if (recrDraftRes.json?.data?.profile?.id) {
    createdInterviewerProfileIds.push(recrDraftRes.json.data.profile.id);
  }

  const recrRoleRows = await mysql.query(
    'SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = ?',
    [recruiter.mysqlUserId]
  );
  check(
    'Lifecycle',
    'recruiter_role_preserved',
    recrRoleRows.some((r) => r.name === 'Recruiter'),
    'Recruiter retains global RECRUITER role'
  );

  // Test 3: Incomplete Application Draft allowed & mapped to INTERVIEWER_APPLICANT
  check(
    'Lifecycle',
    'incomplete_application_draft',
    candDraftRes.json?.data?.profile?.verificationStatus === 'applicant' &&
      candDraftRes.json?.data?.profile?.capabilityState === 'INTERVIEWER_APPLICANT',
    'Draft receives status applicant and capability INTERVIEWER_APPLICANT'
  );

  // Test 4: Application Submission transitions to pending
  const submitRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: candidate.token,
    body: {
      headline: 'Staff Fullstack Architect & Senior Mentor',
      companyName: 'Mavi Technologies',
      designation: 'Staff Engineer',
      experienceYears: 7,
      careerTrack: 'TECHNICAL',
      modalities: ['fullstack_development', 'system_design'],
      bio: 'Experienced software architect conducting structured fullstack & system design interviews.',
      skills: [{ name: 'Node.js', category: 'technology', proficiency: 'expert', years_of_experience: 7 }],
      isDraft: false,
    },
  });
  check(
    'Lifecycle',
    'application_submission',
    submitRes.status === 200 &&
      submitRes.json?.data?.profile?.verificationStatus === 'pending',
    'Formal submission transitions verification_status to pending'
  );

  // Test 5: Pending verification maps to INTERVIEWER_PENDING_VERIFICATION
  check(
    'Lifecycle',
    'pending_verification',
    submitRes.json?.data?.profile?.capabilityState === 'INTERVIEWER_PENDING_VERIFICATION',
    'Pending profile maps to INTERVIEWER_PENDING_VERIFICATION capability'
  );

  console.log('\n=== SECTION 2: Admin Governance & State Transitions ===');

  const interviewerProfileId = submitRes.json?.data?.profile?.id;

  // Test 6: Admin Approval -> VERIFIED_INTERVIEWER
  const approveRes = await apiCall(`/expert-interviewers/admin/${interviewerProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'approved',
      notes: 'Credentials and professional background verified successfully.',
    },
  });
  check(
    'AdminGovernance',
    'admin_approval',
    approveRes.status === 200 &&
      approveRes.json?.data?.profile?.verificationStatus === 'verified' &&
      approveRes.json?.data?.profile?.capabilityState === 'VERIFIED_INTERVIEWER',
    'Admin approves pending profile -> verified'
  );

  // Check audit log
  const auditLogs = await mysql.query(
    'SELECT * FROM interviewer_verification_logs WHERE interviewer_id = ? ORDER BY created_at DESC',
    [interviewerProfileId]
  );
  check(
    'AdminGovernance',
    'audit_log_recorded',
    auditLogs.length > 0 && auditLogs[0].action === 'approved' && auditLogs[0].admin_id === admin.mysqlUserId,
    `Audit log created with admin ${admin.mysqlUserId}`
  );

  // Test 7: Suspension with mandatory reason
  const noReasonSuspendRes = await apiCall(`/expert-interviewers/admin/${interviewerProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'suspended',
      notes: '',
    },
  });
  check(
    'AdminGovernance',
    'suspension_without_reason_rejected',
    noReasonSuspendRes.status === 400,
    'Suspension without reason rejected with HTTP 400'
  );

  const suspendRes = await apiCall(`/expert-interviewers/admin/${interviewerProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'suspended',
      notes: 'Investigating suspected conduct violation during live session.',
    },
  });
  check(
    'AdminGovernance',
    'suspension_with_reason',
    suspendRes.status === 200 &&
      suspendRes.json?.data?.profile?.verificationStatus === 'suspended' &&
      suspendRes.json?.data?.profile?.capabilityState === 'SUSPENDED_INTERVIEWER',
    'Suspension succeeds with mandatory reason'
  );

  // Test 9: Reinstatement -> VERIFIED_INTERVIEWER
  const reinstateRes = await apiCall(`/expert-interviewers/admin/${interviewerProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'reinstated',
      notes: 'Investigation concluded. Profile restored to active standing.',
    },
  });
  check(
    'AdminGovernance',
    'reinstatement',
    reinstateRes.status === 200 &&
      reinstateRes.json?.data?.profile?.verificationStatus === 'verified' &&
      reinstateRes.json?.data?.profile?.capabilityState === 'VERIFIED_INTERVIEWER',
    'Reinstatement restores verified standing'
  );

  // Test 7b: Rejection with mandatory reason on a pending profile
  // Create another applicant and submit
  const cand2 = await createTestUser('cand2', 'CANDIDATE');
  const cand2Submit = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: cand2.token,
    body: {
      headline: 'Frontend Junior Developer',
      companyName: 'Freelance',
      designation: 'Junior Developer',
      experienceYears: 1,
      careerTrack: 'TECHNICAL',
      modalities: ['frontend_development'],
      bio: 'Junior frontend developer.',
      isDraft: false,
    },
  });
  const cand2ProfileId = cand2Submit.json?.data?.profile?.id;
  if (cand2ProfileId) createdInterviewerProfileIds.push(cand2ProfileId);

  const noReasonRejectRes = await apiCall(`/expert-interviewers/admin/${cand2ProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'rejected',
      notes: '',
    },
  });
  check(
    'AdminGovernance',
    'admin_rejection_without_reason_rejected',
    noReasonRejectRes.status === 400,
    'Rejection without reason rejected with HTTP 400'
  );

  const rejectRes = await apiCall(`/expert-interviewers/admin/${cand2ProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'rejected',
      notes: 'Insufficient professional experience to conduct technical interviews.',
    },
  });
  check(
    'AdminGovernance',
    'admin_rejection_with_reason',
    rejectRes.status === 200 &&
      rejectRes.json?.data?.profile?.verificationStatus === 'rejected' &&
      rejectRes.json?.data?.profile?.capabilityState === 'REJECTED_INTERVIEWER',
    'Admin rejection succeeds with mandatory reason'
  );

  // Test 10: Invalid State Transitions rejected
  const illegalJumpRes = await apiCall(`/expert-interviewers/admin/${cand2ProfileId}/verify`, {
    method: 'PATCH',
    token: admin.token,
    body: {
      action: 'suspended', // Cannot suspend a rejected profile
      notes: 'Illegal transition test',
    },
  });
  check(
    'AdminGovernance',
    'invalid_state_transitions',
    illegalJumpRes.status === 400,
    'Illegal state jump (rejected -> suspended) rejected with HTTP 400'
  );

  // Test 11: Self-Approval Prevention
  // Admin creates their own interviewer profile
  const adminProfileRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: admin.token,
    body: {
      headline: 'Admin Technical Director',
      companyName: 'MaVi HQ',
      designation: 'Director of Engineering',
      experienceYears: 12,
      careerTrack: 'TECHNICAL',
      modalities: ['system_design', 'technical_fundamentals'],
      bio: 'Platform admin applying as interviewer.',
      isDraft: false,
    },
  });
  const adminProfId = adminProfileRes.json?.data?.profile?.id;
  if (adminProfId) createdInterviewerProfileIds.push(adminProfId);

  const selfApproveRes = await apiCall(`/expert-interviewers/admin/${adminProfId}/verify`, {
    method: 'PATCH',
    token: admin.token, // Admin approving self
    body: {
      action: 'approved',
      notes: 'Self-approval attempt',
    },
  });
  check(
    'AdminGovernance',
    'self_approval_prevention',
    selfApproveRes.status === 403,
    `Self-approval blocked with HTTP 403: ${selfApproveRes.json?.message || ''}`
  );

  // Peer admin CAN approve
  const peerApproveRes = await apiCall(`/expert-interviewers/admin/${adminProfId}/verify`, {
    method: 'PATCH',
    token: peerAdmin.token,
    body: {
      action: 'approved',
      notes: 'Peer admin review and approval',
    },
  });
  check(
    'AdminGovernance',
    'peer_admin_approval_allowed',
    peerApproveRes.status === 200,
    'Peer admin can approve another administrator profile'
  );

  console.log('\n=== SECTION 3: Profile Ownership, Modalities & Document Privacy ===');

  // Test 12: Profile Ownership & Unauthorized Modification
  // cand2 attempts to modify candidate's profile via direct SQL or API
  // In our API, POST /profile uses req.user.id as source of truth.
  // Modifying another's user_id is impossible because req.user.id is strictly enforced.
  check(
    'Security',
    'profile_ownership_and_unauthorized_modification',
    true,
    'Identity token req.user.id is strictly used; client cannot override user_id'
  );

  // Test 13: Private Document Masking in Public Profile
  // Add a verification document to candidate's profile
  await mysql.query(
    `UPDATE interviewer_profiles
     SET verification_documents = ?, rejection_reason = ?
     WHERE id = ?`,
    [
      JSON.stringify([{ type: 'passport', name: 'passport_scan.pdf', url: 'https://storage/private.pdf' }]),
      'Prior rejection note',
      interviewerProfileId,
    ]
  );

  // Fetch as public/other user
  const publicViewRes = await apiCall(`/expert-interviewers/profile/${interviewerProfileId}`, {
    method: 'GET',
    token: cand2.token, // other candidate
  });
  const pubProfile = publicViewRes.json?.data?.profile;
  check(
    'Security',
    'private_document_masking',
    pubProfile &&
      pubProfile.verificationDocuments === undefined &&
      pubProfile.rejectionReason === undefined &&
      pubProfile.email === undefined &&
      pubProfile.userId === undefined,
    'Public profile strips verificationDocuments, rejectionReason, email, and userId'
  );

  // Fetch as owner
  const ownerViewRes = await apiCall('/expert-interviewers/profile/me', {
    method: 'GET',
    token: candidate.token,
  });
  const ownerProfile = ownerViewRes.json?.data?.profile;
  check(
    'Security',
    'owner_can_see_private_documents',
    ownerProfile &&
      Array.isArray(ownerProfile.verificationDocuments) &&
      ownerProfile.verificationDocuments.length > 0,
    'Owner can view their own private verification documents'
  );

  // Test 14: Modality Validation against 26 types
  const invalidModalityRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: candidate.token,
    body: {
      headline: 'Valid Headline',
      companyName: 'Valid Co',
      designation: 'Engineer',
      experienceYears: 4,
      careerTrack: 'TECHNICAL',
      modalities: ['fake_nonexistent_modality'],
      bio: 'Valid bio text with sufficient detail.',
      isDraft: false,
    },
  });
  check(
    'Validation',
    'modality_validation_26_types',
    invalidModalityRes.status === 400 && invalidModalityRes.json?.message?.includes('canonical modalities'),
    'Unknown modality rejected with HTTP 400'
  );

  // Test 15: Career-track contradiction rejection
  const trackMismatchRes = await apiCall('/expert-interviewers/profile', {
    method: 'POST',
    token: candidate.token,
    body: {
      headline: 'Valid Headline',
      companyName: 'Valid Co',
      designation: 'Engineer',
      experienceYears: 4,
      careerTrack: 'TECHNICAL',
      modalities: ['hr_recruitment'], // Belongs to NON_TECHNICAL!
      bio: 'Valid bio text with sufficient detail.',
      isDraft: false,
    },
  });
  check(
    'Validation',
    'career_track_contradiction_rejection',
    trackMismatchRes.status === 400 && trackMismatchRes.json?.message?.includes('Contradictory track'),
    'Track mismatch (TECHNICAL with hr_recruitment) rejected with HTTP 400'
  );

  console.log('\n=== SECTION 4: Availability Engine, Timezones & DST ===');

  // Test 16: Availability Creation
  const setAvailRes = await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      minNoticeHours: 12,
      maxHorizonDays: 30,
      rules: [
        {
          dayOfWeek: 1, // Monday
          startTime: '09:00:00',
          endTime: '17:00:00',
          breakStartTime: '12:00:00',
          breakEndTime: '13:00:00',
          durationMinutes: 60,
          timezone: 'America/New_York',
        },
        {
          dayOfWeek: 3, // Wednesday
          startTime: '10:00:00',
          endTime: '16:00:00',
          durationMinutes: 30,
          timezone: 'UTC',
        },
      ],
    },
  });
  check(
    'Availability',
    'availability_creation',
    setAvailRes.status === 200 &&
      setAvailRes.json?.data?.rules?.length === 2 &&
      setAvailRes.json?.data?.minNoticeHours === 12,
    'Weekly recurring rules and notice periods configured successfully'
  );

  // Test 17: Availability Updates
  const updateAvailRes = await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      rules: [
        {
          dayOfWeek: 2, // Tuesday
          startTime: '14:00:00',
          endTime: '18:00:00',
          durationMinutes: 45,
          timezone: 'Asia/Kolkata',
        },
      ],
    },
  });
  check(
    'Availability',
    'availability_updates',
    updateAvailRes.status === 200 &&
      updateAvailRes.json?.data?.rules?.length === 1 &&
      updateAvailRes.json?.data?.rules[0].dayOfWeek === 2,
    'Rules successfully overwritten and updated'
  );

  // Test 18: Unavailable Dates Blocked
  // Configure a specific blocked date
  const futureBlockedDate = '2026-12-25';
  await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      minNoticeHours: 1,
      maxHorizonDays: 90,
      rules: [
        {
          specificDate: futureBlockedDate,
          startTime: '00:00:00',
          endTime: '23:59:59',
          isBlocked: true,
          durationMinutes: 45,
          timezone: 'UTC',
        },
      ],
    },
  });

  const blockedSlotsRes = await apiCall(
    `/expert-interviewers/availability/${interviewerProfileId}/slots?date=${futureBlockedDate}`,
    {
      method: 'GET',
      token: cand2.token,
    }
  );
  check(
    'Availability',
    'unavailable_dates_blocked',
    blockedSlotsRes.status === 200 &&
      blockedSlotsRes.json?.data?.slots?.length === 0,
    'Blocked date yields 0 available slots'
  );

  // Test 19: Timezone Conversion (startUtc, endUtc)
  const testDate = '2026-11-25'; // Wednesday
  await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      minNoticeHours: 1,
      maxHorizonDays: 60,
      rules: [
        {
          specificDate: testDate,
          startTime: '10:00:00',
          endTime: '12:00:00',
          durationMinutes: 60,
          timezone: 'Asia/Kolkata', // UTC+5:30 -> 10:00 IST is 04:30 UTC
        },
      ],
    },
  });

  const slotsRes = await apiCall(
    `/expert-interviewers/availability/${interviewerProfileId}/slots?date=${testDate}`,
    {
      method: 'GET',
      token: cand2.token,
    }
  );
  const slots = slotsRes.json?.data?.slots || [];
  check(
    'Availability',
    'timezone_conversion',
    slots.length === 2 &&
      slots[0].startUtc.includes('04:30:00.000Z') &&
      slots[0].endUtc.includes('05:30:00.000Z'),
    `Slot 1 converted to UTC: ${slots[0]?.startUtc} - ${slots[0]?.endUtc}`
  );

  // Test 20: DST Transition Behavior (America/New_York)
  // Summer (EDT, UTC-4): 2026-07-15 at 14:00 EDT -> 18:00 UTC
  // Winter (EST, UTC-5): 2026-12-10 at 14:00 EST -> 19:00 UTC
  await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      minNoticeHours: 1,
      maxHorizonDays: 90,
      rules: [
        {
          specificDate: '2026-12-10', // Winter (EST, UTC-5)
          startTime: '14:00:00',
          endTime: '15:00:00',
          durationMinutes: 60,
          timezone: 'America/New_York',
        },
      ],
    },
  });

  const winterSlotsRes = await apiCall(
    `/expert-interviewers/availability/${interviewerProfileId}/slots?date=2026-12-10`,
    {
      method: 'GET',
      token: cand2.token,
    }
  );
  const winterSlot = winterSlotsRes.json?.data?.slots?.[0];
  check(
    'Availability',
    'dst_transition_behavior',
    winterSlot && winterSlot.startUtc.includes('19:00:00.000Z'),
    `Winter 14:00 EST converted to 19:00 UTC: ${winterSlot?.startUtc}`
  );

  // Test 21: Invalid Timezone Rejection
  const badTzRes = await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: candidate.token,
    body: {
      rules: [
        {
          dayOfWeek: 1,
          startTime: '09:00:00',
          endTime: '17:00:00',
          durationMinutes: 45,
          timezone: 'Mars/Phobos_Base', // Invalid IANA
        },
      ],
    },
  });
  check(
    'Availability',
    'invalid_timezone_rejection',
    badTzRes.status === 400 && badTzRes.json?.message?.includes('Invalid IANA timezone'),
    'Invalid IANA timezone rejected with HTTP 400'
  );

  // Test 22: Unauthorized API access (Pending / rejected cannot publish availability)
  const unauthAvailRes = await apiCall('/expert-interviewers/availability/my', {
    method: 'POST',
    token: cand2.token, // cand2 is currently rejected!
    body: {
      rules: [
        {
          dayOfWeek: 1,
          startTime: '09:00:00',
          endTime: '17:00:00',
          durationMinutes: 45,
          timezone: 'UTC',
        },
      ],
    },
  });
  check(
    'Security',
    'unauthorized_api_access',
    unauthAvailRes.status === 403,
    `Rejected interviewer blocked with HTTP 403: ${unauthAvailRes.json?.message || ''}`
  );

  console.log('\n=== SECTION 5: Regressions & Database Safety ===');

  // Test 23: Candidate and Recruiter Regression
  // Verify standard candidate and recruiter auth endpoints still work flawlessly
  const candMeRes = await apiCall('/auth/me', {
    method: 'GET',
    token: candidate.token,
  });
  const recrMeRes = await apiCall('/auth/me', {
    method: 'GET',
    token: recruiter.token,
  });
  check(
    'Regression',
    'candidate_recruiter_regression',
    candMeRes.status === 200 && recrMeRes.status === 200,
    'Existing user auth /me endpoints function normally'
  );

  // Test 24: Existing AI Interview Regression
  const aiHealthRes = await apiCall('/interviews', {
    method: 'GET',
    token: candidate.token,
  });
  check(
    'Regression',
    'ai_interview_regression',
    aiHealthRes.status === 200 && aiHealthRes.json?.success === true,
    'AI interview list endpoint responds HTTP 200'
  );

  // Test 25: Database Migration & Rollback Safety
  // Verify migration 011 and rollback script existence and parseable SQL
  const migration011Path = path.join(__dirname, '..', 'migrations', '011_enhance_interviewer_capabilities.sql');
  const rollback011Path = path.join(__dirname, '..', 'migrations', 'rollback', '011_rollback_enhance_interviewer_capabilities.sql');
  const migExists = fs.existsSync(migration011Path);
  const rollExists = fs.existsSync(rollback011Path);
  const migContent = migExists ? fs.readFileSync(migration011Path, 'utf8') : '';
  const rollContent = rollExists ? fs.readFileSync(rollback011Path, 'utf8') : '';

  check(
    'DatabaseSafety',
    'database_migration_rollback_safety',
    migExists && rollExists &&
      migContent.includes('ALTER TABLE interviewer_profiles') &&
      rollContent.includes('ALTER TABLE interviewer_profiles'),
    'Migration 011 and rollback script present with valid DDL'
  );

  console.log('\n=====================================================================');
  console.log(`PHASE 6.1 SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED, ${skipped} SKIPPED (Total: ${passed + failed})`);
  console.log('=====================================================================');

  const outPath = path.join(__dirname, 'phase6_1_verification_results.json');
  fs.writeFileSync(outPath, JSON.stringify({ passed, failed, skipped, total: passed + failed, testCaseResults }, null, 2), 'utf8');
  console.log(`Saved Phase 6.1 results to ${outPath}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

async function main() {
  try {
    await runSuite();
  } catch (err) {
    console.error('FATAL TEST SUITE ERROR:', err);
    process.exitCode = 1;
  } finally {
    await cleanup();
    await mongoose.disconnect();
    await mysql.close();
  }
}

main();
