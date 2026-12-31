const { body, param } = require('express-validator');
const IntegrityEvent = require('../models/IntegrityEvent');

const attemptParamRules = [
  param('attemptId').isMongoId().withMessage('Invalid assessment attempt ID'),
];

const recordEventRules = [
  param('attemptId').isMongoId().withMessage('Invalid assessment attempt ID'),
  body('eventType')
    .isIn(IntegrityEvent.INTEGRITY_EVENT_TYPES)
    .withMessage('Invalid integrity event type'),
  body('idempotencyKey').optional({ nullable: true }).isString().trim().isLength({ max: 128 }),
  body('clientTimestamp').optional({ nullable: true }).isISO8601(),
  body('metadata').optional().isObject(),
];

const acknowledgeRules = [
  param('attemptId').isMongoId().withMessage('Invalid assessment attempt ID'),
  body('eventId').optional({ nullable: true }).isString().trim().isLength({ max: 128 }),
];

const requestReassessmentRules = [
  param('attemptId').isMongoId().withMessage('Invalid assessment attempt ID'),
  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Reassessment reason is required')
    .isLength({ min: 5, max: 300 }),
  body('candidateExplanation').optional().isString().isLength({ max: 1500 }),
];

const startReassessmentRules = [
  param('attemptId').isMongoId().withMessage('Invalid source attempt ID'),
  body('consentAccepted')
    .equals('true')
    .optional()
    .custom((val, { req }) => req.body.consentAccepted === true)
    .withMessage('Consent is required'),
  body('consentAccepted').custom((val) => val === true).withMessage('Explicit candidate consent is required'),
  body('recordingConsentAccepted').optional().isBoolean(),
  body('preflightPassed').optional().isBoolean(),
  body('capabilitiesSnapshot').optional().isObject(),
];

const adminDecisionRules = [
  param('attemptId').isMongoId().withMessage('Invalid assessment attempt ID'),
  body('decision')
    .isIn(['UNDER_REVIEW', 'VERIFIED', 'REASSESSMENT_APPROVED', 'REASSESSMENT_REQUIRED', 'INVALIDATED'])
    .withMessage('Invalid decision status'),
  body('explanation')
    .trim()
    .notEmpty()
    .withMessage('Explanation is required for administrator integrity decisions')
    .isLength({ min: 5, max: 2000 }),
];

const updatePolicyRules = [
  body('name').optional().isString().trim().isLength({ min: 3, max: 120 }),
  body('requireScreenShare').optional().isBoolean(),
  body('requireSystemAudio').optional().isBoolean(),
  body('requireFullscreen').optional().isBoolean(),
  body('monitorTabVisibility').optional().isBoolean(),
  body('monitorCameraPermission').optional().isBoolean(),
  body('monitorMicrophonePermission').optional().isBoolean(),
  body('monitorNetwork').optional().isBoolean(),
  body('pauseOnMandatoryScreenShareStop').optional().isBoolean(),
  body('recordingEnabled').optional().isBoolean(),
  body('softWarningThreshold').optional().isInt({ min: 1, max: 20 }).toInt(),
  body('strongWarningThreshold').optional().isInt({ min: 1, max: 30 }).toInt(),
  body('adminReviewFlagThreshold').optional().isInt({ min: 2, max: 50 }).toInt(),
  body('maxAllowedPauseSeconds').optional().isInt({ min: 60, max: 3600 }).toInt(),
  body('dataRetentionDays').optional().isInt({ min: 1, max: 365 }).toInt(),
  body('purposeNotice').optional().isString().isLength({ max: 1000 }),
  body('retentionNotice').optional().isString().isLength({ max: 1000 }),
];

module.exports = {
  attemptParamRules,
  recordEventRules,
  acknowledgeRules,
  requestReassessmentRules,
  startReassessmentRules,
  adminDecisionRules,
  updatePolicyRules,
};
