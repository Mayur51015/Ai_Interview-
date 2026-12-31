const { body, param } = require('express-validator');

const startDefenseRules = [
  body('projectTitle')
    .trim()
    .notEmpty()
    .withMessage('Project title is required')
    .isLength({ min: 2, max: 200 })
    .withMessage('Project title must be between 2 and 200 characters'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Project description is required')
    .isLength({ min: 15, max: 4000 })
    .withMessage('Project description must be between 15 and 4000 characters'),
  body('technologies')
    .optional()
    .custom((val) => Array.isArray(val) || typeof val === 'string')
    .withMessage('Technologies must be an array or comma-separated string'),
  body('githubUrl')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 300 })
    .withMessage('GitHub URL cannot exceed 300 characters'),
  body('documentation').optional().isString().isLength({ max: 8000 }),
  body('personalContribution').optional().isString().isLength({ max: 4000 }),
  body('implementationDetails').optional().isString().isLength({ max: 6000 }),
  body('sourceProjectRef').optional().isString().isLength({ max: 120 }),
  body('questionCount').optional().isInt({ min: 4, max: 12 }).toInt(),
  body('targetAreas').optional().isArray(),
];

const inspectRepoRules = [
  body('githubUrl')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 300 })
    .withMessage('GitHub URL cannot exceed 300 characters'),
];

const sessionIdRules = [
  param('id').isMongoId().withMessage('Invalid project defense session ID'),
];

const submitDefenseAnswerRules = [
  param('id').isMongoId().withMessage('Invalid project defense session ID'),
  body('answerText')
    .trim()
    .notEmpty()
    .withMessage('Answer text is required')
    .isLength({ min: 5, max: 6000 })
    .withMessage('Answer must be between 5 and 6000 characters'),
  body('inputMethod').optional().isIn(['text', 'voice']),
];

module.exports = {
  startDefenseRules,
  inspectRepoRules,
  sessionIdRules,
  submitDefenseAnswerRules,
};
