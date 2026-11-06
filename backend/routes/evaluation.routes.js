const express = require('express');
const router = express.Router();
const evaluationController = require('../controllers/evaluation.controller');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  evaluateRules,
  reviewRules,
  reportParamsRules,
} = require('../validators/evaluation.validator');

router.use(authenticate);

// 1. Recruiter submits structured evaluation rubric for candidate (AC-REP-1)
router.post(
  '/requests/:requestId/evaluate',
  authorize('Recruiter', 'Interviewer', 'Admin'),
  evaluateRules,
  validate,
  evaluationController.submitEvaluation
);

// 2. Fresher submits rating & review for recruiter (AC-REP-2)
router.post(
  '/requests/:requestId/review',
  authorize('Fresher', 'Candidate', 'Admin'),
  reviewRules,
  validate,
  evaluationController.submitReview
);

// 3. View consolidated evaluation report (AC-REP-1, AC-REP-2, AC-REP-3)
router.get(
  '/requests/:requestId/report',
  reportParamsRules,
  validate,
  evaluationController.getReport
);

// 4. Candidate list of evaluations
router.get(
  '/my-evaluations',
  authorize('Fresher', 'Candidate', 'Admin'),
  evaluationController.listMyEvaluations
);

module.exports = router;

