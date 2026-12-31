const express = require('express');
const router = express.Router();
const controller = require('../controllers/integrity.controller');
const {
  attemptParamRules,
  recordEventRules,
  acknowledgeRules,
  requestReassessmentRules,
  startReassessmentRules,
  adminDecisionRules,
  updatePolicyRules,
} = require('../validators/integrity.validator');
const validate = require('../middleware/validate');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

// ── Shared Policy Inspection ────────────────────────────────────
router.get('/policy', controller.getPolicy);

// ── Candidate Integrity Lifecycle Routes ────────────────────────
router.get('/my-attempts', requirePermission('interview.read.own'), controller.listMyAttempts);

router.get(
  '/attempts/:attemptId/state',
  requirePermission('interview.read.own'),
  attemptParamRules,
  validate,
  controller.getAttemptState
);

router.post(
  '/attempts/:attemptId/events',
  requirePermission('interview.create'),
  recordEventRules,
  validate,
  controller.recordEvent
);

router.post(
  '/attempts/:attemptId/acknowledge',
  requirePermission('interview.create'),
  acknowledgeRules,
  validate,
  controller.acknowledgeWarning
);

router.post(
  '/attempts/:attemptId/request-reassessment',
  requirePermission('interview.create'),
  requestReassessmentRules,
  validate,
  controller.requestReassessment
);

router.post(
  '/attempts/:attemptId/start-reassessment',
  requirePermission('interview.create'),
  aiLimiter,
  startReassessmentRules,
  validate,
  controller.startApprovedReassessment
);

// ── Admin Governance & Review Routes ────────────────────────────
router.put(
  '/admin/policy',
  authorize('ADMIN'),
  updatePolicyRules,
  validate,
  controller.updatePolicy
);

router.get('/admin/attempts', authorize('ADMIN'), controller.listAdminAttempts);

router.get(
  '/admin/attempts/:attemptId',
  authorize('ADMIN'),
  attemptParamRules,
  validate,
  controller.getAdminAttemptDetail
);

router.post(
  '/admin/attempts/:attemptId/decision',
  authorize('ADMIN'),
  adminDecisionRules,
  validate,
  controller.submitAdminDecision
);

router.delete(
  '/admin/attempts/:attemptId/evidence',
  authorize('ADMIN'),
  attemptParamRules,
  validate,
  controller.purgeAttemptEvidence
);

router.post('/admin/retention/purge', authorize('ADMIN'), controller.purgeExpiredEvidence);

module.exports = router;
