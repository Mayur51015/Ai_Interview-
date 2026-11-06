const express = require('express');
const router = express.Router();
const matchingController = require('../controllers/matching.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize, requireVerifiedRecruiter } = require('../middleware/auth');
const {
  createRequestRules,
  requestIdRules,
  assignmentIdRules,
} = require('../validators/matching.validator');

router.use(authenticate);

// Candidate / Fresher request endpoints (Role-scoped to Candidate & Admin governance)
router.get('/my-requests', authorize('CANDIDATE', 'ADMIN'), matchingController.getMyRequests);
router.post('/request', authorize('CANDIDATE', 'ADMIN'), createRequestRules, validate, matchingController.createRequest);
router.get('/request/:requestId', requestIdRules, validate, matchingController.getRequestStatus);
router.post('/request/:requestId/cancel', authorize('CANDIDATE', 'ADMIN'), requestIdRules, validate, matchingController.cancelRequest);

// Recruiter offer endpoints (Strictly scoped to Verified Recruiters)
router.get('/offers/active', requireVerifiedRecruiter, matchingController.getActiveOffer);
router.post('/offers/:assignmentId/respond', requireVerifiedRecruiter, assignmentIdRules, validate, matchingController.respondToOffer);

module.exports = router;

