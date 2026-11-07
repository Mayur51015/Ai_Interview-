const express = require('express');
const router = express.Router();
const expertInterviewerController = require('../controllers/expertInterviewer.controller');
const { authenticate, authorize } = require('../middleware/auth');

// ─── Public / Open Discovery Endpoints (Optional Auth for Context) ───────
router.get('/', authenticate, expertInterviewerController.listVerifiedInterviewers);
router.get('/profile/:id', authenticate, expertInterviewerController.getPublicProfile);
router.get('/availability/:interviewerId/slots', authenticate, expertInterviewerController.getAvailableSlots);
router.get('/reviews/:id', authenticate, expertInterviewerController.getInterviewerReviews);

// ─── Authenticated Interviewer & Candidate Operations ───────────────────
router.use(authenticate);

// Profile Management
router.get('/profile/me', expertInterviewerController.getMyProfile);
router.post('/profile', expertInterviewerController.registerOrUpdateProfile);
router.patch('/profile/availability-status', expertInterviewerController.setAvailabilityStatus);

// Availability Management
router.get('/availability/my', expertInterviewerController.getMyAvailability);
router.post('/availability/my', expertInterviewerController.setAvailability);
router.delete('/availability/my/:id', expertInterviewerController.deleteAvailabilityRule);

// Free Booking Workflow
router.post('/bookings', expertInterviewerController.createBooking);
router.get('/bookings/candidate', expertInterviewerController.getCandidateBookings);
router.get('/bookings/interviewer', expertInterviewerController.getInterviewerBookings);
router.get('/bookings/:id', expertInterviewerController.getBooking);
router.patch('/bookings/:id/accept', expertInterviewerController.acceptBooking);
router.patch('/bookings/:id/reject', expertInterviewerController.rejectBooking);
router.patch('/bookings/:id/reschedule', expertInterviewerController.requestReschedule);
router.patch('/bookings/:id/respond-reschedule', expertInterviewerController.respondReschedule);
router.patch('/bookings/:id/cancel', expertInterviewerController.cancelBooking);

// Evaluations & Scorecards
router.post('/evaluations', expertInterviewerController.submitEvaluation);
router.get('/evaluations/booking/:bookingId', expertInterviewerController.getEvaluation);
router.get('/evaluations/my', expertInterviewerController.getCandidateEvaluations);

// Candidate Reviews & Ratings
router.post('/reviews', expertInterviewerController.submitReview);

// Interviewer Workspace / Dashboard
router.get('/dashboard', expertInterviewerController.getInterviewerDashboard);

// ─── Admin Verification & Moderation (Strictly ADMIN Role) ──────────────
router.get('/admin/all', authorize('ADMIN'), expertInterviewerController.adminListInterviewers);
router.patch('/admin/:id/verify', authorize('ADMIN'), expertInterviewerController.adminVerifyInterviewer);

module.exports = router;
