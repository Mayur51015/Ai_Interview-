const express = require('express');
const router = express.Router();
const recruiterController = require('../controllers/recruiter.controller');
const { authenticate, authorize, requirePermission, requireVerifiedRecruiter } = require('../middleware/auth');
const { candidateDiscoveryLimiter, invitationLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

// Submit recruiter application (open to any authenticated user who wants to onboard as a recruiter)
router.post('/apply', recruiterController.apply);

// Get own recruiter profile
router.get('/profile', recruiterController.getProfile);

// Update recruiter profile and skills
router.put('/profile', requirePermission('recruiter.profile.update'), recruiterController.updateProfile);

// Toggle availability (ONLINE, OFFLINE, BUSY) - requires verified status enforced in service
router.post('/availability', requirePermission('recruiter.availability.manage'), recruiterController.setAvailability);

// Heartbeat ping
router.post('/heartbeat', requirePermission('recruiter.availability.manage'), recruiterController.heartbeat);

// Candidate Pipeline for Recruiter Hub (Enforces Verified Recruiter role & rate limit)
router.get('/pipeline', requireVerifiedRecruiter, candidateDiscoveryLimiter, recruiterController.getPipeline);

// Candidate Stage Transition & Scheduling
router.post('/candidates/:candidateId/stage', requireVerifiedRecruiter, recruiterController.updateCandidateStage);
router.post('/candidates/:candidateId/schedule', requireVerifiedRecruiter, invitationLimiter, recruiterController.scheduleInterview);

// Verified Recruiters listing (for Freshers and Platform)
router.get('/verified', recruiterController.listVerified);

// Operational Dashboard Routes (Restricted to Recruiter and Admin governance)
router.get('/stats', authorize('RECRUITER', 'ADMIN'), recruiterController.getDashboardStats);
router.get('/interviews/scheduled', authorize('RECRUITER', 'ADMIN'), recruiterController.getScheduledInterviews);
router.get('/activity', authorize('RECRUITER', 'ADMIN'), recruiterController.getRecentActivity);

module.exports = router;

