const { body, param } = require('express-validator');
const InterviewDebrief = require('../models/InterviewDebrief');

const debriefIdParam = [
  param('id').isMongoId().withMessage('Invalid interview debrief ID'),
];

const appIdParam = [
  param('applicationId').isMongoId().withMessage('Invalid application ID'),
];

const createDebriefRules = [
  body('companyName').trim().notEmpty().withMessage('Company name is required').isLength({ max: 160 }),
  body('jobRole').trim().notEmpty().withMessage('Job role is required').isLength({ min: 2, max: 160 }),
  body('applicationId').optional({ nullable: true }).isMongoId().withMessage('Invalid application ID'),
  body('interviewDate').optional({ nullable: true }).isISO8601(),
  body('roundNumber').optional().isInt({ min: 1, max: 20 }).toInt(),
  body('roundName').optional().isIn(InterviewDebrief.ROUND_CATEGORIES),
  body('interviewType').optional().isIn(InterviewDebrief.INTERVIEW_TYPES),
  body('interviewMode').optional().isIn(InterviewDebrief.INTERVIEW_MODES),
  body('questionsAsked').optional().isArray(),
  body('difficultTopics').optional().isArray(),
  body('confidentAreas').optional().isArray(),
  body('interviewerFeedbackReceived').optional().isString().isLength({ max: 3000 }),
  body('outcome').optional().isIn(InterviewDebrief.OUTCOMES),
  body('personalReflections').optional().isString().isLength({ max: 5000 }),
];

const updateDebriefRules = [
  ...debriefIdParam,
  body('companyName').optional().isString().trim().notEmpty().isLength({ max: 160 }),
  body('jobRole').optional().isString().trim().isLength({ min: 2, max: 160 }),
  body('applicationId').optional({ nullable: true }).custom((v) => v === null || v === '' || /^[a-f\d]{24}$/i.test(String(v))),
  body('interviewDate').optional({ nullable: true }).isISO8601(),
  body('roundNumber').optional().isInt({ min: 1, max: 20 }).toInt(),
  body('roundName').optional().isIn(InterviewDebrief.ROUND_CATEGORIES),
  body('interviewType').optional().isIn(InterviewDebrief.INTERVIEW_TYPES),
  body('interviewMode').optional().isIn(InterviewDebrief.INTERVIEW_MODES),
  body('questionsAsked').optional().isArray(),
  body('difficultTopics').optional().isArray(),
  body('confidentAreas').optional().isArray(),
  body('interviewerFeedbackReceived').optional().isString().isLength({ max: 3000 }),
  body('outcome').optional().isIn(InterviewDebrief.OUTCOMES),
  body('personalReflections').optional().isString().isLength({ max: 5000 }),
];

module.exports = {
  debriefIdParam,
  appIdParam,
  createDebriefRules,
  updateDebriefRules,
};
