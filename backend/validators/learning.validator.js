const { body, param } = require('express-validator');

const planIdParam = [
  param('id').isMongoId().withMessage('Invalid learning plan ID'),
];

const createPlanRules = [
  body('skillName').trim().notEmpty().withMessage('Skill name is required').isLength({ min: 2, max: 140 }),
  body('consentAccepted')
    .custom((val) => val === true)
    .withMessage('Explicit consent is required to generate a personalized learning plan.'),
  body('targetRole').optional().isString().trim().isLength({ max: 140 }),
  body('difficultyLevel').optional().isIn(['beginner', 'intermediate', 'advanced']),
  body('sourceType')
    .optional()
    .isIn(['mock_interview', 'interview_debrief', 'skill_gap', 'project_defense', 'technical_assessment', 'manual']),
  body('sourceId').optional().isString().trim().isLength({ max: 120 }),
  body('sourceLabel').optional().isString().trim().isLength({ max: 200 }),
  body('baselineScore').optional({ nullable: true }).isFloat({ min: 0, max: 100 }),
  body('baselineSummary').optional().isString().isLength({ max: 1000 }),
  body('identifiedGaps').optional().isArray(),
  body('applicationId').optional({ nullable: true }).isMongoId(),
  body('debriefId').optional({ nullable: true }).isMongoId(),
  body('intervalConfigDays').optional().isArray(),
];

const taskActionRules = [
  ...planIdParam,
  param('taskId').isMongoId().withMessage('Invalid learning task ID'),
  body('action')
    .isIn(['start', 'complete', 'reopen', 'reschedule', 'skip', 'save_notes', 'request_practice'])
    .withMessage('Invalid learning task action'),
  body('scheduledDate').optional({ nullable: true }).isISO8601(),
  body('skipReason').optional().isString().trim().isLength({ max: 400 }),
  body('personalNotes').optional().isString().isLength({ max: 3000 }),
  body('previousAnswerReview').optional().isString().isLength({ max: 2000 }),
  body('note').optional().isString().isLength({ max: 500 }),
];

const updatePlanRules = [
  ...planIdParam,
  body('status').optional().isIn(['active', 'completed', 'paused', 'archived']),
  body('intervalConfigDays').optional().isArray(),
];

const submitReassessmentRules = [
  ...planIdParam,
  body('answers').isArray({ min: 1 }).withMessage('Answers array is required'),
];

module.exports = {
  planIdParam,
  createPlanRules,
  taskActionRules,
  updatePlanRules,
  submitReassessmentRules,
};
