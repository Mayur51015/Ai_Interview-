const express = require('express');
const router = express.Router();
const expertInterviewerController = require('../controllers/expertInterviewer.controller');
const { authenticate, authorize, requireInterviewerCapability } = require('../middleware/auth');

// ─── Public / Open Discovery Endpoints (Optional Auth for Context) ───────
router.get('/', authenticate, expertInterviewerController.listVerifiedInterviewers);
router.get('/profile/me', authenticate, expertInterviewerController.getMyProfile);
router.get('/profile/:id', authenticate, expertInterviewerController.getPublicProfile);
router.get('/availability/:interviewerId/slots', authenticate, expertInterviewerController.getAvailableSlots);
router.get('/reviews/:id', authenticate, expertInterviewerController.getInterviewerReviews);

// ─── Authenticated Interviewer & Candidate Operations ───────────────────
router.use(authenticate);

// Profile Management
router.post('/profile', expertInterviewerController.registerOrUpdateProfile);
router.patch('/profile/availability-status', requireInterviewerCapability('VERIFIED_INTERVIEWER'), expertInterviewerController.setAvailabilityStatus);

// Availability Management (Requires VERIFIED_INTERVIEWER capability)
router.get('/availability/my', expertInterviewerController.getMyAvailability);
router.post('/availability/my', requireInterviewerCapability('VERIFIED_INTERVIEWER'), expertInterviewerController.setAvailability);
router.delete('/availability/my/:id', requireInterviewerCapability('VERIFIED_INTERVIEWER'), expertInterviewerController.deleteAvailabilityRule);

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
router.patch('/bookings/:id/start', expertInterviewerController.startInterviewSession);
router.patch('/bookings/:id/no-show', expertInterviewerController.markNoShow);

// Evaluations & Scorecards
router.post('/evaluations', expertInterviewerController.submitEvaluation);
router.get('/evaluations/booking/:bookingId', expertInterviewerController.getEvaluation);
router.get('/evaluations/booking/:bookingId/dual', expertInterviewerController.getDualScorecard);
router.get('/evaluations/my', expertInterviewerController.getCandidateEvaluations);
router.get('/evaluations/:id/dual', expertInterviewerController.getDualScorecardById);
router.put('/evaluations/:id', expertInterviewerController.updateEvaluation);
router.post('/evaluations/:id/synthesize', expertInterviewerController.synthesizeEvaluation);

// Candidate Reviews & Ratings
router.post('/reviews', expertInterviewerController.submitReview);

// Interviewer Workspace / Dashboard
router.get('/dashboard', expertInterviewerController.getInterviewerDashboard);

// ─── Admin Verification & Moderation (Strictly ADMIN Role) ──────────────
router.get('/admin/all', authorize('ADMIN'), expertInterviewerController.adminListInterviewers);
router.patch('/admin/:id/verify', authorize('ADMIN'), expertInterviewerController.adminVerifyInterviewer);

module.exports = router;
