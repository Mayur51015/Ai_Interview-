const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interview.controller');
const {
  startInterviewRules,
  submitAnswerRules,
  interviewIdRules,
  listInterviewsRules,
} = require('../validators/interview.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

/**
 * Interview Routes
 * All routes require authentication and specific RBAC permissions.
 *
 * Prefix: /api/v1/interviews
 */

router.use(authenticate);

// ── Session Lifecycle ────────────────────────────────────

// Start a new interview session (generates questions via Gemini AI)
router.post(
  '/start',
  requirePermission('interview.create'),
  aiLimiter,
  startInterviewRules,
  validate,
  interviewController.startInterview
);

// Submit an answer to the current question (evaluates via Gemini AI)
router.post(
  '/:id/answer',
  requirePermission('interview.create'),
  aiLimiter,
  submitAnswerRules,
  validate,
  interviewController.submitAnswer
);

// Complete the interview and generate report
router.post(
  '/:id/complete',
  requirePermission('interview.create'),
  interviewIdRules,
  validate,
  interviewController.completeInterview
);

// Cancel an active interview
router.post(
  '/:id/cancel',
  requirePermission('interview.create'),
  interviewIdRules,
  validate,
  interviewController.cancelInterview
);

// ── Read Operations ──────────────────────────────────────

// List user's interviews (with pagination and filters)
router.get(
  '/',
  requirePermission('interview.read.own'),
  listInterviewsRules,
  validate,
  interviewController.listInterviews
);

// Get active in-progress interview session (if any)
router.get(
  '/active',
  requirePermission('interview.read.own'),
  interviewController.getActiveInterview
);

// Get a single interview by ID
router.get(
  '/:id',
  requirePermission('interview.read.own'),
  interviewIdRules,
  validate,
  interviewController.getInterview
);

// Get the generated report for a completed interview
router.get(
  '/:id/report',
  requirePermission('interview.read.own'),
  interviewIdRules,
  validate,
  interviewController.getReport
);

// Get all Q&A responses for an interview
router.get(
  '/:id/responses',
  requirePermission('interview.read.own'),
  interviewIdRules,
  validate,
  interviewController.getResponses
);

module.exports = router;
