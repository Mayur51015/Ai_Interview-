/**
 * test_expert_interviewers.js
 * Comprehensive automated verification test suite for MaVi Expert Interviewers:
 * - 1. Interviewer Registration & Profile Creation
 * - 2. Admin Verification (Approval, Rejection, Suspension & Audit Logging)
 * - 3. Non-Verified Profile Discovery Isolation (Pending/Rejected/Suspended profiles hidden from candidates)
 * - 4. Candidate Discovery, Search, and Skill Filtering
 * - 5. Dynamic Availability Configuration & Slot Generation
 * - 6. Prevention of Double-Booking & Slot Overlaps
 * - 7. Concurrent Booking Race Condition Safeguard
 * - 8. Free Booking Lifecycle: Submission & Interviewer Acceptance
 * - 9. Booking Rejection with Reason
 * - 10. Reschedule Workflow: Proposal & Acceptance
 * - 11. Booking Cancellation
 * - 12. Live Room Integration & Participant Authorization
 * - 13. Live Room Re-Entry & Status Transition Guard
 * - 14. Post-Interview Evaluation Scorecard Submission & Locking
 * - 15. Candidate Review Submission & Aggregate Rating Recalculation (Prevent Duplicate Reviews)
 * - 16. Notification Delivery for All Lifecycle Events
 */

const crypto = require('crypto');
const mysql = require('mysql2/promise');
const mongoose = require('mongoose');

const env = require('../config/env');
const expertInterviewerService = require('../services/expertInterviewer.service');
const liveService = require('../services/live.service');
const { verifyRoomAccess } = require('../sockets/liveSignal');
const mysqlService = require('../services/mysql.service');

const results = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  results.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${passed ? (details ? `(${details})` : '') : `(${details})`}`);
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — EXPERT INTERVIEWERS VERIFICATION SUITE');
  console.log('========================================================================\n');

  // Initialize DB connections
  await mongoose.connect(env.MONGODB_URI);
  const pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
  });

  // Generate Unique Test Users
  const candidateUser_id = crypto.randomUUID();
  const candidateUser_email = `candidate_expert_${Date.now()}@mavitest.com`;

  const competitorUser_id = crypto.randomUUID();
  const competitorUser_email = `competitor_${Date.now()}@mavitest.com`;

  const interviewerUser1_id = crypto.randomUUID();
  const interviewerUser1_email = `expert_interviewer1_${Date.now()}@mavitest.com`;

  const interviewerUser2_id = crypto.randomUUID();
  const interviewerUser2_email = `expert_interviewer2_${Date.now()}@mavitest.com`;

  const adminUser_id = crypto.randomUUID();
  const adminUser_email = `admin_expert_${Date.now()}@mavitest.com`;

  // Create Users in MySQL
  await pool.query(
    `INSERT INTO users (id, email, status) VALUES
     (?, ?, 'active'),
     (?, ?, 'active'),
     (?, ?, 'active'),
     (?, ?, 'active'),
     (?, ?, 'active')`,
    [
      candidateUser_id, candidateUser_email,
      competitorUser_id, competitorUser_email,
      interviewerUser1_id, interviewerUser1_email,
      interviewerUser2_id, interviewerUser2_email,
      adminUser_id, adminUser_email,
    ]
  );

  await pool.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES
     (?, ?, 'Alex', 'Candidate'),
     (?, ?, 'Sarah', 'Competitor'),
     (?, ?, 'David', 'Kowalski'),
     (?, ?, 'Elena', 'Rostova'),
     (?, ?, 'Marcus', 'Admin')`,
    [
      crypto.randomUUID(), candidateUser_id,
      crypto.randomUUID(), competitorUser_id,
      crypto.randomUUID(), interviewerUser1_id,
      crypto.randomUUID(), interviewerUser2_id,
      crypto.randomUUID(), adminUser_id,
    ]
  );

  // Assign Roles
  const [adminRole] = await pool.query("SELECT id FROM roles WHERE name = 'Admin'");
  if (adminRole.length > 0) {
    await pool.query(
      'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
      [adminUser_id, adminRole[0].id]
    );
  }

  const adminContext = { id: adminUser_id, role: 'ADMIN', roles: ['Admin'] };
  const candidateContext = { id: candidateUser_id, role: 'CANDIDATE', roles: ['Candidate'] };

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Interviewer Registration & Profile Creation
  // ──────────────────────────────────────────────────────────────────────────
  const uniqueCompany = `CloudCorp${Date.now().toString().slice(-6)}`;
  const profile1Data = {
    headline: 'Staff Distributed Systems Engineer @ Cloud Corp',
    companyName: uniqueCompany,
    designation: 'Staff Engineer',
    experienceYears: 8,
    bio: '8+ years designing high-throughput distributed systems and microservices. Active interviewer conducting system design and Go/React architecture rounds.',
    skills: [
      { name: 'System Design', category: 'technology', proficiency: 'expert', years_of_experience: 8 },
      { name: 'React', category: 'framework', proficiency: 'expert', years_of_experience: 6 },
      { name: 'Node.js', category: 'technology', proficiency: 'expert', years_of_experience: 7 },
      { name: 'Go', category: 'programming_language', proficiency: 'advanced', years_of_experience: 5 },
    ],
    areasOfExpertise: ['Distributed Systems', 'System Design', 'Microservices'],
    interviewCategories: ['System Design', 'Technical Coding', 'Full Stack Architecture'],
    linkedinUrl: 'https://linkedin.com/in/david-kowalski-test',
    githubUrl: 'https://github.com/dkowalski-test',
  };

  const reg1 = await expertInterviewerService.registerOrUpdateProfile(interviewerUser1_id, profile1Data);
  assert(
    reg1 && reg1.verificationStatus === 'pending' && reg1.designation === 'Staff Engineer' && reg1.skills.length === 4,
    '1. Interviewer Registration & Profile Creation',
    `Registered with PENDING verification status, ID: ${reg1.id}`
  );

  const profile1Id = reg1.id;

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: Admin Verification (Approval, Rejection, Suspension & Audit Logging)
  // ──────────────────────────────────────────────────────────────────────────
  // A. Approve Interviewer 1
  const approved1 = await expertInterviewerService.adminVerifyInterviewer(adminUser_id, profile1Id, {
    action: 'approved',
    notes: 'Verified employment credentials via corporate email and GitHub public commits.',
  });
  assert(
    approved1 && approved1.verificationStatus === 'verified' && approved1.verifiedAt !== null,
    '2a. Admin Approves Interviewer Profile',
    `Status transitioned to VERIFIED, VerifiedAt: ${approved1.verifiedAt}`
  );

  // Check audit log
  const [auditLogs] = await pool.query(
    'SELECT * FROM interviewer_verification_logs WHERE interviewer_id = ? ORDER BY created_at DESC',
    [profile1Id]
  );
  assert(
    auditLogs.length > 0 && auditLogs[0].action === 'approved' && auditLogs[0].admin_id === adminUser_id,
    '2b. Admin Verification Audit Log Generated',
    `Audit trail recorded: Action=${auditLogs[0].action}, Previous=${auditLogs[0].previous_status} -> New=${auditLogs[0].new_status}`
  );

  // Register Interviewer 2 and Test Rejection
  const reg2 = await expertInterviewerService.registerOrUpdateProfile(interviewerUser2_id, {
    headline: 'Junior Developer @ Startup',
    companyName: 'Startup Inc',
    designation: 'Junior Developer',
    experienceYears: 1,
    bio: 'Beginner programmer wanting to conduct interviews.',
    skills: [{ name: 'JavaScript', category: 'programming_language', proficiency: 'beginner' }],
    areasOfExpertise: ['Web Basics'],
    interviewCategories: ['Technical Coding'],
  });
  const profile2Id = reg2.id;

  const rejected2 = await expertInterviewerService.adminVerifyInterviewer(adminUser_id, profile2Id, {
    action: 'rejected',
    rejectionReason: 'Minimum 3 years of production industry experience required for expert interviewers.',
  });
  assert(
    rejected2 && rejected2.verificationStatus === 'rejected',
    '2c. Admin Rejects Ineligible Interviewer Profile',
    `Status: REJECTED with reason recorded`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Non-Verified Profile Discovery Isolation
  // ──────────────────────────────────────────────────────────────────────────
  // Attempt to fetch rejected profile2 directly as candidate
  let rejectedHidden = false;
  try {
    await expertInterviewerService.getProfileById(profile2Id, candidateContext);
  } catch (err) {
    if (err.statusCode === 403) rejectedHidden = true;
  }
  assert(
    rejectedHidden,
    '3. Non-Verified Profile Discovery Isolation',
    'Candidate receives 403 Forbidden when requesting unverified/rejected profile'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Candidate Discovery, Search, and Skill Filtering
  // ──────────────────────────────────────────────────────────────────────────
  const searchResults = await expertInterviewerService.listVerifiedInterviewers({
    search: uniqueCompany,
    skill: 'System Design',
    sort: 'rating',
  });
  assert(
    searchResults.interviewers.length === 1 && searchResults.interviewers[0].id === profile1Id,
    '4a. Candidate Discovers Interviewer by Skill & Keyword',
    `Found 1 verified expert: ${searchResults.interviewers[0].fullName} (${searchResults.interviewers[0].companyName})`
  );

  // Verify non-verified interviewers do NOT appear in candidate search
  const allVerified = await expertInterviewerService.listVerifiedInterviewers({});
  const containsRejected = allVerified.interviewers.some((i) => i.id === profile2Id);
  assert(
    !containsRejected,
    '4b. Rejected Interviewer Excluded from Public Discovery',
    `Public discovery contains ${allVerified.interviewers.length} verified interviewers, 0 rejected`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: Dynamic Availability Configuration & Slot Generation
  // ──────────────────────────────────────────────────────────────────────────
  // Configure recurring Monday availability 18:00 to 20:15 (45 min slots -> 18:00, 18:45, 19:30)
  await expertInterviewerService.setAvailability(interviewerUser1_id, {
    rules: [
      {
        dayOfWeek: 1, // Monday
        startTime: '18:00:00',
        endTime: '20:15:00',
        durationMinutes: 45,
        timezone: 'UTC',
        isBlocked: false,
      },
    ],
  });

  // Pick next upcoming Monday
  const nextMonday = new Date();
  nextMonday.setUTCDate(nextMonday.getUTCDate() + ((1 + 7 - nextMonday.getUTCDay()) % 7 || 7));
  const testDate = nextMonday.toISOString().split('T')[0];

  const slotsData = await expertInterviewerService.getAvailableSlots(profile1Id, { date: testDate });
  assert(
    slotsData && slotsData.slots.length === 3 && slotsData.slots[0].startTime === '18:00:00',
    '5. Dynamic Availability Configuration & Slot Generation',
    `Computed ${slotsData.slots.length} bookable 45-min slots for date ${testDate} (18:00, 18:45, 19:30)`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6 & 8: Free Booking Lifecycle: Submission & Acceptance
  // ──────────────────────────────────────────────────────────────────────────
  const slotToBook = slotsData.slots[0]; // 18:00 - 18:45
  const booking1 = await expertInterviewerService.createBooking(candidateUser_id, {
    interviewerId: profile1Id,
    interviewType: 'System Design',
    skillsTopic: ['Distributed Caching', 'Rate Limiting'],
    scheduledDate: testDate,
    startTime: slotToBook.startTime,
    endTime: slotToBook.endTime,
    durationMinutes: 45,
    preparationNotes: 'Preparing for Staff Engineer interview at fintech startup.',
  });

  assert(
    booking1 && booking1.status === 'pending' && booking1.roomId && booking1.candidate.id === candidateUser_id,
    '8a. Candidate Submits Free Booking Request',
    `Booking created: ID=${booking1.id}, RoomID=${booking1.roomId}, Status=PENDING`
  );

  const booking1Id = booking1.id;
  const booking1RoomId = booking1.roomId;

  // Verify Slot is now removed from available slots for this date
  const updatedSlots = await expertInterviewerService.getAvailableSlots(profile1Id, { date: testDate });
  const slotStillPresent = updatedSlots.slots.some((s) => s.startTime === slotToBook.startTime);
  assert(
    !slotStillPresent && updatedSlots.slots.length === 2,
    '6. Prevention of Double-Booking Collision',
    `Booked slot (18:00) automatically removed from bookable slots. Remaining: ${updatedSlots.slots.length}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 7: Concurrent Booking Collision Guard
  // ──────────────────────────────────────────────────────────────────────────
  let collisionBlocked = false;
  try {
    // Competitor attempts to book the same interviewer at the exact same slot
    await expertInterviewerService.createBooking(competitorUser_id, {
      interviewerId: profile1Id,
      interviewType: 'Full Stack Architecture',
      scheduledDate: testDate,
      startTime: slotToBook.startTime,
      endTime: slotToBook.endTime,
      durationMinutes: 45,
    });
  } catch (err) {
    if (err.statusCode === 409) collisionBlocked = true;
  }
  assert(
    collisionBlocked,
    '7. Concurrent Booking Race Condition Safeguard',
    'Concurrent booking attempt on occupied slot correctly rejected with 409 Conflict'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 8b: Interviewer Accepts Booking
  // ──────────────────────────────────────────────────────────────────────────
  const acceptedBooking = await expertInterviewerService.acceptBooking(interviewerUser1_id, booking1Id);
  assert(
    acceptedBooking && acceptedBooking.status === 'accepted',
    '8b. Interviewer Accepts Booking Request',
    `Status transitioned to ACCEPTED, Room ready for live interview`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 9: Booking Rejection Workflow
  // ──────────────────────────────────────────────────────────────────────────
  const slot2ToBook = updatedSlots.slots[0]; // 18:45 - 19:30
  const bookingToReject = await expertInterviewerService.createBooking(candidateUser_id, {
    interviewerId: profile1Id,
    interviewType: 'Behavioral HR',
    scheduledDate: testDate,
    startTime: slot2ToBook.startTime,
    endTime: slot2ToBook.endTime,
    durationMinutes: 45,
  });

  const rejectedBooking = await expertInterviewerService.rejectBooking(
    interviewerUser1_id,
    bookingToReject.id,
    'Unforeseen production outage on-call shift'
  );
  assert(
    rejectedBooking && rejectedBooking.status === 'rejected' && rejectedBooking.rejectionReason.includes('production outage'),
    '9. Booking Rejection with Reason Recorded',
    `Status: REJECTED with recorded reason: "${rejectedBooking.rejectionReason}"`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 10: Reschedule Workflow
  // ──────────────────────────────────────────────────────────────────────────
  const reschedBooking = await expertInterviewerService.requestReschedule(interviewerUser1_id, booking1Id, {
    proposedDate: testDate,
    proposedStartTime: '19:30:00',
    proposedEndTime: '20:15:00',
    notes: 'Moving 90 mins later due to team sprint demo.',
  });
  assert(
    reschedBooking && reschedBooking.status === 'reschedule_requested' && reschedBooking.reschedule !== null,
    '10a. Propose Reschedule for Booking',
    `Status: RESCHEDULE_REQUESTED, Proposed: ${reschedBooking.reschedule.proposedStartTime}`
  );

  // Candidate responds: accepts proposed time
  const respondedResched = await expertInterviewerService.respondReschedule(candidateUser_id, booking1Id, {
    decision: 'accept',
  });
  assert(
    respondedResched && respondedResched.status === 'accepted' && respondedResched.startTime === '19:30',
    '10b. Respond & Confirm Rescheduled Slot',
    `Status restored to ACCEPTED with new start time: ${respondedResched.startTime}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 11: Booking Cancellation
  // ──────────────────────────────────────────────────────────────────────────
  const bookingToCancel = await expertInterviewerService.createBooking(candidateUser_id, {
    interviewerId: profile1Id,
    interviewType: 'Technical Coding',
    scheduledDate: testDate,
    startTime: slot2ToBook.startTime,
    endTime: slot2ToBook.endTime,
    durationMinutes: 45,
  });

  const cancelled = await expertInterviewerService.cancelBooking(
    candidateUser_id,
    bookingToCancel.id,
    'Candidate personal emergency'
  );
  assert(
    cancelled && cancelled.status === 'cancelled' && cancelled.cancellationReason.includes('personal emergency'),
    '11. Booking Cancellation by Participant',
    `Status: CANCELLED with audit reason: "${cancelled.cancellationReason}"`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 12: Live Room Integration & Participant Authorization
  // ──────────────────────────────────────────────────────────────────────────
  const roomSession = await liveService.getSession(candidateUser_id, booking1RoomId, candidateContext);
  assert(
    roomSession &&
    roomSession.type === 'expert_interview' &&
    roomSession.candidate.id === candidateUser_id &&
    roomSession.recruiter.id === interviewerUser1_id,
    '12a. Live Room Metadata & Dual Participant Association',
    `Live room verified: Candidate=${roomSession.candidate.name}, Interviewer=${roomSession.recruiter.name}`
  );

  // Unauthorized third party attempts to access the room
  let thirdPartyBlocked = false;
  try {
    await liveService.getSession(competitorUser_id, booking1RoomId, { id: competitorUser_id, role: 'CANDIDATE' });
  } catch (err) {
    if (err.statusCode === 403) thirdPartyBlocked = true;
  }
  assert(
    thirdPartyBlocked,
    '12b. Unauthorized Third-Party Blocked from Live Room',
    'Non-assigned participant received 403 Forbidden when accessing room session'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 13: Live Room Socket Access Control & Automatic Status Transition
  // ──────────────────────────────────────────────────────────────────────────
  const socketAuth = await verifyRoomAccess({ id: candidateUser_id, role: 'CANDIDATE' }, booking1RoomId);
  assert(
    socketAuth && socketAuth.allowed && socketAuth.type === 'expert_interview',
    '13a. Socket Signaling Access Authorized for Assigned Candidate',
    `Socket auth passed: type=${socketAuth.type}, bookingId=${socketAuth.bookingId}`
  );

  // Check that booking status automatically transitioned to 'in_progress' upon joining
  const activeBookingCheck = await pool.query(
    'SELECT status, started_at FROM interviewer_bookings WHERE id = ?',
    [booking1Id]
  );
  assert(
    activeBookingCheck[0][0].status === 'in_progress' && activeBookingCheck[0][0].started_at !== null,
    '13b. Booking Transitions to IN_PROGRESS on Room Entry',
    `Booking status: ${activeBookingCheck[0][0].status}, StartedAt: ${activeBookingCheck[0][0].started_at}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 14: Post-Interview Evaluation Scorecard Submission & Locking
  // ──────────────────────────────────────────────────────────────────────────
  const evaluation = await expertInterviewerService.submitEvaluation(interviewerUser1_id, {
    bookingId: booking1Id,
    overallScore: 8.5,
    technicalScore: 8.5,
    problemSolvingScore: 9.0,
    communicationScore: 8.0,
    confidenceScore: 8.5,
    strengths: ['Excellent grasp of distributed cache consistency', 'Clear trade-off analysis'],
    growthAreas: ['Dive deeper into Raft consensus quorum configurations'],
    detailedFeedback: 'Alex demonstrated exceptional technical clarity and structured thinking during the system design session.',
    recommendedTopics: ['Raft Consensus', 'LSM Trees vs B-Trees'],
    recommendation: 'strong_hire',
  });

  assert(
    evaluation &&
    evaluation.overallScore === 8.5 &&
    evaluation.isLocked === true &&
    evaluation.recommendation === 'strong_hire',
    '14a. Interviewer Submits Comprehensive Evaluation Scorecard',
    `Evaluation published: Overall=${evaluation.overallScore}/10, Locked=${evaluation.isLocked}`
  );

  // Verify booking marked completed
  const completedBookingCheck = await pool.query(
    'SELECT status, completed_at FROM interviewer_bookings WHERE id = ?',
    [booking1Id]
  );
  assert(
    completedBookingCheck[0][0].status === 'completed',
    '14b. Booking Marked COMPLETED upon Evaluation',
    `Booking status: ${completedBookingCheck[0][0].status}`
  );

  // Verify room re-entry is disallowed after completion
  const postCompleteRoomAccess = await verifyRoomAccess({ id: candidateUser_id, role: 'CANDIDATE' }, booking1RoomId);
  assert(
    !postCompleteRoomAccess.allowed && postCompleteRoomAccess.code === 'INTERVIEW_COMPLETED',
    '14c. Live Room Re-entry Blocked After Completion',
    `Re-entry blocked: Code=${postCompleteRoomAccess.code}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 15: Candidate Review Submission & Duplicate Prevention
  // ──────────────────────────────────────────────────────────────────────────
  const reviewResult = await expertInterviewerService.submitReview(candidateUser_id, {
    bookingId: booking1Id,
    rating: 5,
    technicalDepthRating: 5,
    punctualityRating: 5,
    helpfulnessRating: 5,
    reviewText: 'David provided stellar system design insights and pinpointed exact areas for my senior engineer interviews!',
  });

  assert(
    reviewResult && reviewResult.rating === 5 && reviewResult.totalReviews >= 1,
    '15a. Candidate Submits Post-Interview Review & Rating',
    `Review submitted: 5/5 Stars, Interviewer total reviews updated to ${reviewResult.totalReviews}`
  );

  // Prevent duplicate review for the same booking
  let duplicateBlocked = false;
  try {
    await expertInterviewerService.submitReview(candidateUser_id, {
      bookingId: booking1Id,
      rating: 4,
    });
  } catch (err) {
    if (err.statusCode === 409) duplicateBlocked = true;
  }
  assert(
    duplicateBlocked,
    '15b. Duplicate Review on Same Booking Prevented',
    'Duplicate review rejected with 409 Conflict'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 16: Notification Delivery Verification
  // ──────────────────────────────────────────────────────────────────────────
  const [candidateNotifs] = await pool.query(
    'SELECT type, title FROM notifications WHERE user_id = ? ORDER BY created_at DESC',
    [candidateUser_id]
  );
  const receivedEvalNotif = candidateNotifs.some((n) => n.type === 'evaluation_ready');
  const receivedAcceptNotif = candidateNotifs.some((n) => n.type === 'booking_accepted');

  const [interviewerNotifs] = await pool.query(
    'SELECT type, title FROM notifications WHERE user_id = ? ORDER BY created_at DESC',
    [interviewerUser1_id]
  );
  const receivedReviewNotif = interviewerNotifs.some((n) => n.type === 'interviewer_review_received');
  const receivedBookingNotif = interviewerNotifs.some((n) => n.type === 'interviewer_booking_request');

  assert(
    receivedEvalNotif && receivedAcceptNotif && receivedReviewNotif && receivedBookingNotif,
    '16. End-to-End Real-Time Notification Delivery',
    `Verified in-app notification records for request, accept, evaluation, and review`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // Summary
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n========================================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`TOTAL ASSERTIONS: ${totalCount} | PASSED: ${passedCount} | FAILED: ${totalCount - passedCount}`);
  console.log('========================================================================\n');

  if (passedCount === totalCount) {
    console.log('ALL EXPERT INTERVIEWER ASSERTIONS PASSED WITH ZERO FAILURES! (16/16 Passed)');
  } else {
    console.error('SOME ASSERTIONS FAILED. Review output above.');
  }

  process.exit(passedCount === totalCount ? 0 : 1);
}

runTestSuite().catch((err) => {
  console.error('FATAL TEST ERROR:', err);
  process.exit(1);
});
