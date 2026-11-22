/**
 * test_phase6_2_booking_concurrency.js
 *
 * PHASE 6.2: Mock Interview Booking Concurrency & State Machine Engine
 * Verification Suite
 *
 * Assertions Covered (>= 30):
 *
 * SECTION 1: Candidate Discovery & Multi-Filter Query Engine
 *  1. filter_by_career_track_technical
 *  2. filter_by_career_track_non_technical
 *  3. filter_by_canonical_modality
 *  4. filter_by_skills_and_expertise
 *  5. filter_by_rating_and_experience
 *  6. unverified_and_offline_interviewer_isolation
 *
 * SECTION 2: Concurrency & Double-Booking Protection
 *  7. concurrent_race_condition_protection (5 simultaneous requests, exactly 1 succeeds, 4 fail 409)
 *  8. exact_duplicate_booking_rejection (409 Conflict)
 *  9. overlapping_time_window_rejection (409 Conflict)
 * 10. candidate_overlap_protection (409 Conflict)
 * 11. self_booking_prevention (400 Bad Request)
 * 12. unverified_interviewer_booking_rejection (403 Forbidden)
 *
 * SECTION 3: Availability & Horizon Enforcement
 * 13. booking_in_the_past_rejection (400 Bad Request)
 * 14. min_notice_period_enforcement (400 Bad Request)
 * 15. max_horizon_days_enforcement (400 Bad Request)
 * 16. duration_minutes_validation (400 Bad Request)
 * 17. dynamic_slots_endpoint_integration (Booked slots excluded)
 *
 * SECTION 4: Booking State Machine & Lifecycle Transitions
 * 18. pending_to_accepted_transition
 * 19. pending_to_rejected_transition (with reason)
 * 20. rejection_requires_reason (fails without reason)
 * 21. non_assigned_interviewer_forbidden (403 Forbidden)
 * 22. accepted_to_in_progress_transition
 * 23. accepted_to_no_show_transition (with reason)
 * 24. no_show_requires_reason (fails without reason)
 * 25. in_progress_to_completed_transition (via submitEvaluation)
 * 26. terminal_state_lockout (cannot accept/reject/cancel completed session)
 *
 * SECTION 5: Reschedule Negotiation Workflow
 * 27. propose_reschedule_transition
 * 28. reschedule_past_date_rejection
 * 29. reschedule_collision_rejection
 * 30. reschedule_self_response_forbidden
 * 31. reschedule_counterparty_acceptance
 * 32. reschedule_counterparty_declination
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');

const API_BASE = 'http://localhost:5000/api/v1';
const RUN_TAG = `p62_${Date.now()}`;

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

async function apiCall(endpoint, { method = 'GET', token = null, body = null, timeoutMs = 30000 } = {}) {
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
const createdBookingIds = [];

async function createTestUser(tag, role = 'CANDIDATE') {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `Test ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });
  createdMongoUserIds.push(mongoUser._id);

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

async function createVerifiedInterviewerProfile(userObj, {
  headline = 'Staff Systems Architect',
  designation = 'Staff Engineer',
  companyName = 'CloudScale Inc',
  experienceYears = 8,
  careerTrack = 'TECHNICAL',
  modalities = ['system_design', 'technical_coding'],
  skills = ['System Design', 'Go', 'Distributed Systems'],
  minNoticeHours = 1,
  maxHorizonDays = 30,
} = {}) {
  const profileId = crypto.randomUUID();
  createdInterviewerProfileIds.push(profileId);

  await mysql.query(
    `INSERT INTO interviewer_profiles
     (id, user_id, headline, designation, company_name, experience_years, career_track,
      modalities, min_notice_hours, max_horizon_days, bio, areas_of_expertise,
      interview_categories, preferred_languages, verification_status, availability_status, rating, total_reviews)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', 'available', 4.9, 12)`,
    [
      profileId,
      userObj.mysqlUserId,
      headline,
      designation,
      companyName,
      experienceYears,
      careerTrack,
      JSON.stringify(modalities),
      minNoticeHours,
      maxHorizonDays,
      `Expert interviewer ${headline} with extensive industry experience.`,
      JSON.stringify(modalities),
      JSON.stringify(modalities),
      JSON.stringify(['English']),
    ]
  );

  for (const skill of skills) {
    await mysql.query(
      `INSERT INTO interviewer_skills (interviewer_id, skill_name, category, proficiency, years_of_experience)
       VALUES (?, ?, 'technology', 'expert', 6)`,
      [profileId, skill]
    );
  }

  return profileId;
}

async function cleanup() {
  console.log('\nCleaning up Phase 6.2 test artifacts...');
  try {
    // Delete bookings
    if (createdBookingIds.length > 0) {
      const ph = createdBookingIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_evaluations WHERE booking_id IN (${ph})`, createdBookingIds);
      await mysql.query(`DELETE FROM interviewer_reviews WHERE booking_id IN (${ph})`, createdBookingIds);
      await mysql.query(`DELETE FROM interviewer_bookings WHERE id IN (${ph})`, createdBookingIds);
    }

    if (createdInterviewerProfileIds.length > 0) {
      const ph = createdInterviewerProfileIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_bookings WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_verification_logs WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_availability WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_skills WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_experience WHERE interviewer_id IN (${ph})`, createdInterviewerProfileIds);
      await mysql.query(`DELETE FROM interviewer_profiles WHERE id IN (${ph})`, createdInterviewerProfileIds);
    }

    if (createdMysqlUserIds.length > 0) {
      const ph = createdMysqlUserIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM interviewer_bookings WHERE candidate_id IN (${ph})`, createdMysqlUserIds);
      await mysql.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, createdMysqlUserIds);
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
    console.error('Cleanup warning:', err.message);
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('  MaVi AI Interview — Phase 6.2 Automated Verification Suite');
  console.log('  Mock Interview Booking Concurrency & State Machine Engine');
  console.log('================================================================\n');

  try {
    await mongoose.connect(env.MONGODB_URI || env.MONGO_URI || 'mongodb://localhost:27017/mavi-interview');
    await mysql.initialize();

    // ── Setup Test Personas ──────────────────────────────────────────────────
    console.log('Provisioning test personas and verified interviewer profiles...');
    const adminUser = await createTestUser('admin', 'ADMIN');
    const techInterviewer = await createTestUser('tech_interviewer', 'CANDIDATE');
    const nonTechInterviewer = await createTestUser('nontech_interviewer', 'RECRUITER');
    const unverifiedInterviewer = await createTestUser('unverified_interviewer', 'CANDIDATE');

    const candidate1 = await createTestUser('candidate_1', 'CANDIDATE');
    const candidate2 = await createTestUser('candidate_2', 'CANDIDATE');
    const candidate3 = await createTestUser('candidate_3', 'CANDIDATE');
    const candidate4 = await createTestUser('candidate_4', 'CANDIDATE');
    const candidate5 = await createTestUser('candidate_5', 'CANDIDATE');

    // Create verified TECHNICAL interviewer
    const techProfileId = await createVerifiedInterviewerProfile(techInterviewer, {
      headline: 'Principal Distributed Systems Architect',
      designation: 'Principal Engineer',
      companyName: 'CloudScale Infrastructure',
      experienceYears: 10,
      careerTrack: 'TECHNICAL',
      modalities: ['system_design', 'technical_coding', 'devops_cloud'],
      skills: ['Distributed Systems', 'Go', 'Kubernetes'],
      minNoticeHours: 1, // allow booking 1 hour ahead for tests
      maxHorizonDays: 30,
    });

    // Create verified NON_TECHNICAL interviewer
    const nonTechProfileId = await createVerifiedInterviewerProfile(nonTechInterviewer, {
      headline: 'VP of Talent & Executive HR Leader',
      designation: 'Vice President of Talent',
      companyName: 'Global Enterprise Corp',
      experienceYears: 12,
      careerTrack: 'NON_TECHNICAL',
      modalities: ['behavioral_fit', 'hr_recruitment', 'leadership_management'],
      skills: ['Leadership', 'Organizational Design', 'Behavioral Assessment'],
      minNoticeHours: 1,
      maxHorizonDays: 30,
    });

    // Create UNVERIFIED interviewer profile (applicant status)
    const unverifiedProfileId = crypto.randomUUID();
    createdInterviewerProfileIds.push(unverifiedProfileId);
    await mysql.query(
      `INSERT INTO interviewer_profiles
       (id, user_id, headline, designation, company_name, experience_years, career_track,
        modalities, min_notice_hours, max_horizon_days, bio, verification_status, availability_status)
       VALUES (?, ?, 'Junior Developer', 'Engineer I', 'Startup', 2, 'TECHNICAL',
        JSON_ARRAY('technical_coding'), 24, 14, 'Bio draft', 'applicant', 'available')`,
      [unverifiedProfileId, unverifiedInterviewer.mysqlUserId]
    );

    // Set recurring availability for techInterviewer (every day 09:00 - 20:00)
    await mysql.query(
      `INSERT INTO interviewer_availability
       (id, interviewer_id, day_of_week, start_time, end_time, slot_duration_minutes, timezone, is_blocked)
       VALUES (?, ?, 1, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 2, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 3, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 4, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 5, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 6, '09:00:00', '20:00:00', 45, 'UTC', 0),
              (?, ?, 7, '09:00:00', '20:00:00', 45, 'UTC', 0)`,
      [
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
        crypto.randomUUID(), techProfileId,
      ]
    );

    console.log('Test setup completed.\n');

    // Future booking date (e.g. 3 days from now)
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 3);
    const dateStr = targetDate.toISOString().split('T')[0];

    // =========================================================================
    // SECTION 1: Candidate Discovery & Multi-Filter Query Engine
    // =========================================================================
    console.log('--- SECTION 1: Candidate Discovery & Multi-Filter Query Engine ---');

    // 1. filter_by_career_track_technical
    {
      const res = await apiCall(`/expert-interviewers?track=TECHNICAL`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const hasTech = intvs.some((i) => i.id === techProfileId);
      const hasNonTech = intvs.some((i) => i.id === nonTechProfileId);
      check(
        'discovery',
        'filter_by_career_track_technical',
        res.status === 200 && hasTech && !hasNonTech,
        `TECHNICAL track returned tech interviewer (${hasTech}) and excluded non-tech interviewer (${!hasNonTech})`
      );
    }

    // 2. filter_by_career_track_non_technical
    {
      const res = await apiCall(`/expert-interviewers?track=NON_TECHNICAL`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const hasNonTech = intvs.some((i) => i.id === nonTechProfileId);
      const hasTech = intvs.some((i) => i.id === techProfileId);
      check(
        'discovery',
        'filter_by_career_track_non_technical',
        res.status === 200 && hasNonTech && !hasTech,
        `NON_TECHNICAL track returned non-tech interviewer (${hasNonTech}) and excluded tech interviewer (${!hasTech})`
      );
    }

    // 3. filter_by_canonical_modality
    {
      const res = await apiCall(`/expert-interviewers?modality=system_design`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const matched = intvs.some((i) => i.id === techProfileId);
      check(
        'discovery',
        'filter_by_canonical_modality',
        res.status === 200 && matched,
        `Filtered by modality 'system_design' successfully matched tech interviewer`
      );
    }

    // 4. filter_by_skills_and_expertise
    {
      const res = await apiCall(`/expert-interviewers?skill=Kubernetes`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const matched = intvs.some((i) => i.id === techProfileId);
      check(
        'discovery',
        'filter_by_skills_and_expertise',
        res.status === 200 && matched,
        `Skill filter 'Kubernetes' matched tech interviewer`
      );
    }

    // 5. filter_by_rating_and_experience
    {
      const res = await apiCall(`/expert-interviewers?minExperience=8&minRating=4.5`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const allMeet = intvs.every((i) => i.experienceYears >= 8 && i.rating >= 4.5);
      check(
        'discovery',
        'filter_by_rating_and_experience',
        res.status === 200 && intvs.length > 0 && allMeet,
        `Returned ${intvs.length} interviewers meeting minExperience >= 8 and minRating >= 4.5`
      );
    }

    // 6. unverified_and_offline_interviewer_isolation
    {
      const res = await apiCall(`/expert-interviewers`, { token: candidate1.token });
      const intvs = res.json?.data?.interviewers || [];
      const hasUnverified = intvs.some((i) => i.id === unverifiedProfileId);
      check(
        'discovery',
        'unverified_and_offline_interviewer_isolation',
        res.status === 200 && !hasUnverified,
        `Unverified applicant profile is strictly excluded from candidate discovery`
      );
    }

    // =========================================================================
    // SECTION 2: Concurrency & Double-Booking Protection
    // =========================================================================
    console.log('\n--- SECTION 2: Concurrency & Double-Booking Protection ---');

    // 7. concurrent_race_condition_protection
    // 5 candidates attempt to book the EXACT SAME slot simultaneously
    const raceSlotTime = '10:00:00';
    const raceSlotEndTime = '10:45:00';
    let winnerBookingId = null;
    let winningCandidate = candidate1;
    let losingCandidate = candidate2;

    {
      const candidates = [candidate1, candidate2, candidate3, candidate4, candidate5];
      const promises = candidates.map((c) =>
        apiCall('/expert-interviewers/bookings', {
          method: 'POST',
          token: c.token,
          body: {
            interviewerId: techProfileId,
            interviewType: 'System Design Mock',
            scheduledDate: dateStr,
            startTime: raceSlotTime,
            endTime: raceSlotEndTime,
            durationMinutes: 45,
            preparationNotes: `Race test candidate ${c.mysqlUserId}`,
          },
        })
      );

      const results = await Promise.all(promises);
      const successes = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);

      if (successes.length === 1) {
        const winIdx = results.findIndex((r) => r.status === 201);
        if (winIdx !== -1) {
          winningCandidate = candidates[winIdx];
          losingCandidate = candidates.find((c) => c !== winningCandidate) || candidate2;
        }
        winnerBookingId = (successes[0].json?.data?.booking?.id || successes[0].json?.data?.id);
        if (winnerBookingId) createdBookingIds.push(winnerBookingId);
      }

      check(
        'concurrency',
        'concurrent_race_condition_protection',
        successes.length === 1 && conflicts.length === 4,
        `5 simultaneous requests: exactly 1 succeeded (201 Created), 4 failed with 409 Conflict`
      );
    }

    // 8. exact_duplicate_booking_rejection
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: losingCandidate.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: dateStr,
          startTime: raceSlotTime,
          endTime: raceSlotEndTime,
          durationMinutes: 45,
        },
      });
      check(
        'concurrency',
        'exact_duplicate_booking_rejection',
        res.status === 409,
        `Sequential booking of already-booked slot returned 409 Conflict: "${res.json?.message || ''}"`
      );
    }

    // 9. overlapping_time_window_rejection
    // The booked slot is 10:00 - 10:45. Candidate requests 10:30 - 11:15 (partial overlap).
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: losingCandidate.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: dateStr,
          startTime: '10:30:00',
          endTime: '11:15:00',
          durationMinutes: 45,
        },
      });
      check(
        'concurrency',
        'overlapping_time_window_rejection',
        res.status === 409,
        `Partially overlapping slot (10:30-11:15 vs 10:00-10:45) rejected with 409 Conflict`
      );
    }

    // 10. candidate_overlap_protection
    // The candidate who won the 10:00 slot with techInterviewer tries to book nonTechInterviewer at the same time
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: winningCandidate.token,
        body: {
          interviewerId: nonTechProfileId,
          interviewType: 'Behavioral Fit Mock',
          scheduledDate: dateStr,
          startTime: '10:00:00',
          endTime: '10:45:00',
          durationMinutes: 45,
        },
      });
      check(
        'concurrency',
        'candidate_overlap_protection',
        res.status === 409,
        `Candidate cannot book two concurrent interviews at the same time (409 Conflict)`
      );
    }

    // 11. self_booking_prevention
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: techInterviewer.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: dateStr,
          startTime: '11:00:00',
          endTime: '11:45:00',
          durationMinutes: 45,
        },
      });
      check(
        'concurrency',
        'self_booking_prevention',
        res.status === 400,
        `Interviewer cannot book an interview with themselves (400 Bad Request)`
      );
    }

    // 12. unverified_interviewer_booking_rejection
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: unverifiedProfileId,
          interviewType: 'Coding Mock',
          scheduledDate: dateStr,
          startTime: '11:00:00',
          endTime: '11:45:00',
          durationMinutes: 45,
        },
      });
      check(
        'concurrency',
        'unverified_interviewer_booking_rejection',
        res.status === 403,
        `Booking with unverified interviewer rejected with 403 Forbidden`
      );
    }

    // =========================================================================
    // SECTION 3: Availability & Horizon Enforcement
    // =========================================================================
    console.log('\n--- SECTION 3: Availability & Horizon Enforcement ---');

    // 13. booking_in_the_past_rejection
    {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const pastDateStr = yesterday.toISOString().split('T')[0];

      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: pastDateStr,
          startTime: '11:00:00',
          endTime: '11:45:00',
          durationMinutes: 45,
        },
      });
      check(
        'availability',
        'booking_in_the_past_rejection',
        res.status === 400,
        `Booking in the past rejected with 400: "${res.json?.message || ''}"`
      );
    }

    // 14. min_notice_period_enforcement
    // Temporarily set techInterviewer min_notice_hours to 24h
    {
      await mysql.query('UPDATE interviewer_profiles SET min_notice_hours = 24 WHERE id = ?', [techProfileId]);
      // Attempt booking 2 hours from now
      const nearFuture = new Date(Date.now() + 2 * 3600 * 1000);
      const nearDateStr = nearFuture.toISOString().split('T')[0];
      const nearTimeStr = nearFuture.toISOString().split('T')[1].substring(0, 5) + ':00';
      const nearEndTimeStr = new Date(nearFuture.getTime() + 45 * 60000).toISOString().split('T')[1].substring(0, 5) + ':00';

      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: nearDateStr,
          startTime: nearTimeStr,
          endTime: nearEndTimeStr,
          durationMinutes: 45,
        },
      });

      // Restore min_notice_hours to 1
      await mysql.query('UPDATE interviewer_profiles SET min_notice_hours = 1 WHERE id = ?', [techProfileId]);

      check(
        'availability',
        'min_notice_period_enforcement',
        res.status === 400 && res.json?.message?.includes('advance'),
        `Booking violating 24-hour notice window rejected with 400: "${res.json?.message || ''}"`
      );
    }

    // 15. max_horizon_days_enforcement
    // Tech interviewer has maxHorizonDays = 30. Attempt booking 45 days in future.
    {
      const distantFuture = new Date();
      distantFuture.setDate(distantFuture.getDate() + 45);
      const distantDateStr = distantFuture.toISOString().split('T')[0];

      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: distantDateStr,
          startTime: '11:00:00',
          endTime: '11:45:00',
          durationMinutes: 45,
        },
      });
      check(
        'availability',
        'max_horizon_days_enforcement',
        res.status === 400 && res.json?.message?.includes('horizon'),
        `Booking beyond 30-day horizon rejected with 400: "${res.json?.message || ''}"`
      );
    }

    // 16. duration_minutes_validation
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'System Design Mock',
          scheduledDate: dateStr,
          startTime: '12:00:00',
          endTime: '12:50:00',
          durationMinutes: 50, // invalid (must be 30, 45, or 60)
        },
      });
      check(
        'availability',
        'duration_minutes_validation',
        res.status === 400,
        `Invalid duration (50 mins) rejected with 400: "${res.json?.message || ''}"`
      );
    }

    // 17. dynamic_slots_endpoint_integration
    // Query available slots on dateStr. The 10:00 slot booked in test 7 must NOT appear in available slots.
    {
      const res = await apiCall(`/expert-interviewers/availability/${techProfileId}/slots?date=${dateStr}&durationMinutes=45`, {
        token: candidate2.token,
      });
      const slots = res.json?.data?.slots || [];
      const hasBookedSlot = slots.some((s) => s.startTime.startsWith('10:00'));
      check(
        'availability',
        'dynamic_slots_endpoint_integration',
        res.status === 200 && slots.length > 0 && !hasBookedSlot,
        `Dynamic slots returned ${slots.length} available slots and excluded booked 10:00 slot`
      );
    }

    // =========================================================================
    // SECTION 4: Booking State Machine & Lifecycle Transitions
    // =========================================================================
    console.log('\n--- SECTION 4: Booking State Machine & Lifecycle Transitions ---');

    // Create a dedicated booking for state machine tests (slot 14:00 - 14:45)
    let lifecycleBookingId = null;
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate2.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'Architecture Deep Dive',
          scheduledDate: dateStr,
          startTime: '14:00:00',
          endTime: '14:45:00',
          durationMinutes: 45,
          preparationNotes: 'Lifecycle test session',
        },
      });
      lifecycleBookingId = (res.json?.data?.booking?.id || res.json?.data?.id);
      if (lifecycleBookingId) createdBookingIds.push(lifecycleBookingId);
    }

    // 18. pending_to_accepted_transition
    {
      const res = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}/accept`, {
        method: 'PATCH',
        token: techInterviewer.token,
      });
      check(
        'state_machine',
        'pending_to_accepted_transition',
        res.status === 200 && res.json?.data?.booking?.status === 'accepted',
        `Assigned interviewer accepted booking -> status transitioned to 'accepted'`
      );
    }

    // Create a 2nd booking for rejection test (slot 15:00 - 15:45)
    let rejectBookingId = null;
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate3.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'Microservices Practice',
          scheduledDate: dateStr,
          startTime: '15:00:00',
          endTime: '15:45:00',
          durationMinutes: 45,
        },
      });
      rejectBookingId = (res.json?.data?.booking?.id || res.json?.data?.id);
      if (rejectBookingId) createdBookingIds.push(rejectBookingId);
    }

    // 19. rejection_requires_reason
    {
      const res = await apiCall(`/expert-interviewers/bookings/${rejectBookingId}/reject`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: { rejectionReason: '   ' },
      });
      check(
        'state_machine',
        'rejection_requires_reason',
        res.status === 400,
        `Rejection without reason failed with 400 Bad Request`
      );
    }

    // 20. pending_to_rejected_transition
    {
      const res = await apiCall(`/expert-interviewers/bookings/${rejectBookingId}/reject`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: { rejectionReason: 'Emergency production outage response' },
      });
      check(
        'state_machine',
        'pending_to_rejected_transition',
        res.status === 200 && res.json?.data?.booking?.status === 'rejected' && res.json?.data?.booking?.rejectionReason === 'Emergency production outage response',
        `Assigned interviewer rejected booking with mandatory reason`
      );
    }

    // 21. non_assigned_interviewer_forbidden
    // nonTechInterviewer tries to accept or reject techInterviewer's lifecycleBooking
    {
      const res = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}/accept`, {
        method: 'PATCH',
        token: nonTechInterviewer.token,
      });
      check(
        'state_machine',
        'non_assigned_interviewer_forbidden',
        res.status === 403,
        `Unassigned interviewer rejected with 403 Forbidden`
      );
    }

    // 22. accepted_to_in_progress_transition
    {
      const res = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}/start`, {
        method: 'PATCH',
        token: techInterviewer.token,
      });
      check(
        'state_machine',
        'accepted_to_in_progress_transition',
        res.status === 200 && res.json?.data?.booking?.status === 'in_progress' && Boolean(res.json?.data?.booking?.startedAt),
        `Session started -> status 'in_progress', startedAt recorded: ${res.json?.data?.booking?.startedAt}`
      );
    }

    // Create a 3rd booking for No-Show test (slot 16:00 - 16:45)
    let noShowBookingId = null;
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate4.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'Distributed Caching',
          scheduledDate: dateStr,
          startTime: '16:00:00',
          endTime: '16:45:00',
          durationMinutes: 45,
        },
      });
      noShowBookingId = (res.json?.data?.booking?.id || res.json?.data?.id);
      if (noShowBookingId) createdBookingIds.push(noShowBookingId);
      // Interviewer accepts it
      await apiCall(`/expert-interviewers/bookings/${noShowBookingId}/accept`, {
        method: 'PATCH',
        token: techInterviewer.token,
      });
    }

    // 23. no_show_requires_reason
    {
      const res = await apiCall(`/expert-interviewers/bookings/${noShowBookingId}/no-show`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: { noShowParty: 'candidate', reason: '' },
      });
      check(
        'state_machine',
        'no_show_requires_reason',
        res.status === 400,
        `Marking no-show without reason rejected with 400 Bad Request`
      );
    }

    // 24. accepted_to_no_show_transition
    {
      const res = await apiCall(`/expert-interviewers/bookings/${noShowBookingId}/no-show`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: { noShowParty: 'candidate', reason: 'Candidate did not connect after 15 minutes wait time' },
      });
      const b = res.json?.data?.booking;
      check(
        'state_machine',
        'accepted_to_no_show_transition',
        res.status === 200 && b?.status === 'no_show' && b?.noShowParty === 'candidate' && b?.noShowReason?.includes('15 minutes'),
        `Session marked as no-show -> status 'no_show', noShowParty='candidate'`
      );
    }

    // 25. in_progress_to_completed_transition
    // Submitting evaluation on lifecycleBookingId (in_progress)
    {
      const res = await apiCall('/expert-interviewers/evaluations', {
        method: 'POST',
        token: techInterviewer.token,
        body: {
          bookingId: lifecycleBookingId,
          overallScore: 8.5,
          technicalSkillsScore: 8.5,
          communicationScore: 8.0,
          problemSolvingScore: 9.0,
          experienceFitScore: 8.5,
          rubricScores: {
            architecturalSoundness: 8.5,
            scalability: 9.0,
            reliability: 8.0,
            tradeoffAnalysis: 8.5,
            communication: 8.5,
          },
          detailedFeedback: 'Excellent grasp of horizontal scaling, sharding, and consensus algorithms.',
          strengths: ['Deep knowledge of Raft consensus', 'Clean API design methodology'],
          growthAreas: ['Could elaborate more on observability metrics'],
          hiringRecommendation: 'strong_hire',
        },
      });

      // Verify booking status transitioned to completed
      const checkRes = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}`, {
        token: techInterviewer.token,
      });
      const b = checkRes.json?.data?.booking;

      check(
        'state_machine',
        'in_progress_to_completed_transition',
        res.status === 201 && b?.status === 'completed' && Boolean(b?.completedAt),
        `Scorecard submitted -> booking transitioned to 'completed' with completedAt timestamp`
      );
    }

    // 26. terminal_state_lockout
    // Attempting to cancel, accept, or reject a completed interview
    {
      const cancelRes = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}/cancel`, {
        method: 'PATCH',
        token: candidate2.token,
        body: { cancellationReason: 'Trying to cancel completed interview' },
      });
      const acceptRes = await apiCall(`/expert-interviewers/bookings/${lifecycleBookingId}/accept`, {
        method: 'PATCH',
        token: techInterviewer.token,
      });
      check(
        'state_machine',
        'terminal_state_lockout',
        cancelRes.status === 400 && acceptRes.status === 400,
        `Terminal state lockout: cancelling or accepting completed session rejected with 400`
      );
    }

    // =========================================================================
    // SECTION 5: Reschedule Negotiation Workflow
    // =========================================================================
    console.log('\n--- SECTION 5: Reschedule Negotiation Workflow ---');

    // Create a fresh accepted booking for reschedule negotiation (slot 17:00 - 17:45)
    let reschedBookingId = null;
    {
      const res = await apiCall('/expert-interviewers/bookings', {
        method: 'POST',
        token: candidate5.token,
        body: {
          interviewerId: techProfileId,
          interviewType: 'Distributed Databases',
          scheduledDate: dateStr,
          startTime: '17:00:00',
          endTime: '17:45:00',
          durationMinutes: 45,
        },
      });
      reschedBookingId = (res.json?.data?.booking?.id || res.json?.data?.id);
      if (reschedBookingId) createdBookingIds.push(reschedBookingId);

      await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/accept`, {
        method: 'PATCH',
        token: techInterviewer.token,
      });
    }

    // Proposed new slot (day after targetDate, 14:00 - 14:45)
    const newTargetDate = new Date(targetDate);
    newTargetDate.setDate(newTargetDate.getDate() + 1);
    const newDateStr = newTargetDate.toISOString().split('T')[0];

    // 27. propose_reschedule_transition
    // Candidate proposes reschedule
    {
      const res = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/reschedule`, {
        method: 'PATCH',
        token: candidate5.token,
        body: {
          proposedDate: newDateStr,
          proposedStartTime: '14:00:00',
          proposedEndTime: '14:45:00',
          notes: 'Conflict with university final exam',
        },
      });
      const b = res.json?.data?.booking;
      check(
        'reschedule',
        'propose_reschedule_transition',
        res.status === 200 && b?.status === 'reschedule_requested' && b?.reschedule?.proposedDate === newDateStr && b?.reschedule?.requestedBy === candidate5.mysqlUserId,
        `Candidate proposed reschedule -> status 'reschedule_requested', requestedBy recorded`
      );
    }

    // 28. reschedule_past_date_rejection
    {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const pastDateStr = yesterday.toISOString().split('T')[0];

      const res = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/reschedule`, {
        method: 'PATCH',
        token: candidate5.token,
        body: {
          proposedDate: pastDateStr,
          proposedStartTime: '14:00:00',
          proposedEndTime: '14:45:00',
        },
      });
      check(
        'reschedule',
        'reschedule_past_date_rejection',
        res.status === 400,
        `Rescheduling to a date in the past rejected with 400 Bad Request`
      );
    }

    // 29. reschedule_collision_rejection
    // Proposing reschedule to slot 10:00:00 on dateStr which was already booked in test 7
    {
      const res = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/reschedule`, {
        method: 'PATCH',
        token: candidate5.token,
        body: {
          proposedDate: dateStr,
          proposedStartTime: '10:00:00',
          proposedEndTime: '10:45:00',
        },
      });
      check(
        'reschedule',
        'reschedule_collision_rejection',
        res.status === 409,
        `Reschedule proposal collision with existing active booking rejected with 409 Conflict`
      );
    }

    // 30. reschedule_self_response_forbidden
    // Candidate5 (who requested the reschedule) tries to accept their own reschedule proposal
    {
      const res = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/respond-reschedule`, {
        method: 'PATCH',
        token: candidate5.token,
        body: { decision: 'accept' },
      });
      check(
        'reschedule',
        'reschedule_self_response_forbidden',
        res.status === 403,
        `Proposing party cannot accept their own reschedule proposal (403 Forbidden)`
      );
    }

    // 31. reschedule_counterparty_declination
    // Interviewer declines the proposal -> should revert to 'accepted' with original schedule
    {
      const res = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/respond-reschedule`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: { decision: 'decline' },
      });
      const b = res.json?.data?.booking;
      check(
        'reschedule',
        'reschedule_counterparty_declination',
        res.status === 200 && b?.status === 'accepted' && b?.reschedule === null && b?.scheduledDate === dateStr && b?.startTime.startsWith('17:00'),
        `Interviewer declined reschedule -> reverted to 'accepted' with original schedule intact`
      );
    }

    // 32. reschedule_counterparty_acceptance
    // Interviewer now proposes a new slot (newDateStr at 15:00:00) and candidate accepts it
    {
      const proposeRes = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/reschedule`, {
        method: 'PATCH',
        token: techInterviewer.token,
        body: {
          proposedDate: newDateStr,
          proposedStartTime: '15:00:00',
          proposedEndTime: '15:45:00',
          notes: 'Alternative afternoon slot',
        },
      });

      const acceptRes = await apiCall(`/expert-interviewers/bookings/${reschedBookingId}/respond-reschedule`, {
        method: 'PATCH',
        token: candidate5.token,
        body: { decision: 'accept' },
      });

      const b = acceptRes.json?.data?.booking;
      check(
        'reschedule',
        'reschedule_counterparty_acceptance',
        acceptRes.status === 200 && b?.status === 'accepted' && b?.reschedule === null && b?.scheduledDate === newDateStr && b?.startTime.startsWith('15:00'),
        `Candidate accepted interviewer proposal -> schedule successfully updated to ${newDateStr} 15:00:00`
      );
    }

  } catch (err) {
    console.error('\nFATAL ERROR DURING TEST EXECUTION:', err);
    failed += 1;
  } finally {
    await cleanup();
    if (mongoose.connection?.readyState) {
      await mongoose.disconnect();
    }
  }

  // Summary Report
  console.log('\n================================================================');
  console.log('  TEST SUMMARY');
  console.log('================================================================');
  console.log(`  TOTAL:   ${passed + failed + skipped}`);
  console.log(`  PASSED:  ${passed}`);
  console.log(`  FAILED:  ${failed}`);
  console.log(`  SKIPPED: ${skipped}`);
  console.log(`  PASS RATE: ${Math.round((passed / (passed + failed || 1)) * 100)}%`);
  console.log('================================================================\n');

  // Write verification JSON artifact
  const resultsData = {
    testSuite: 'Phase 6.2 — Mock Interview Booking Concurrency & State Machine Engine',
    timestamp: new Date().toISOString(),
    summary: {
      total: passed + failed + skipped,
      passed,
      failed,
      skipped,
      passRate: `${Math.round((passed / (passed + failed || 1)) * 100)}%`,
    },
    sections: {
      discovery: testCaseResults.filter((r) => r.section === 'discovery'),
      concurrency: testCaseResults.filter((r) => r.section === 'concurrency'),
      availability: testCaseResults.filter((r) => r.section === 'availability'),
      state_machine: testCaseResults.filter((r) => r.section === 'state_machine'),
      reschedule: testCaseResults.filter((r) => r.section === 'reschedule'),
    },
    assertions: testCaseResults,
  };

  const resultsPath = path.join(__dirname, 'phase6_2_verification_results.json');
  fs.writeFileSync(resultsPath, JSON.stringify(resultsData, null, 2), 'utf8');
  console.log(`Results saved to ${resultsPath}`);

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite();
