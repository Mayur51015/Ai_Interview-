const { body, param, query } = require('express-validator');
const { DIFFICULTY_LEVELS, INTERVIEW_CATEGORIES } = require('../utils/constants');
const interviewConfigEngine = require('../utils/interviewConfigEngine');

/**
 * Interview validation rules.
 * Used as middleware arrays in route definitions.
 */

const startInterviewRules = [
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Interview category is required')
    .custom((val) => {
      if (interviewConfigEngine.isValidCategory(val)) {
        return true;
      }
      throw new Error('Category must be a recognized interview category or valid interview type');
    }),
  body('role')
    .trim()
    .notEmpty()
    .withMessage('Target role is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Role must be between 2 and 100 characters'),
  body('difficulty')
    .optional()
    .isIn(Object.values(DIFFICULTY_LEVELS))
    .withMessage(`Difficulty must be one of: ${Object.values(DIFFICULTY_LEVELS).join(', ')}`),
  body('totalQuestions')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Total questions must be between 1 and 20')
    .toInt(),
  body('configurationId')
    .optional()
    .trim()
    .isLength({ max: 120 }),
  body('interviewType')
    .optional()
    .trim()
    .isLength({ max: 100 }),
  body('competencies')
    .optional()
    .isArray()
    .withMessage('Competencies must be an array of strings'),
  body('durationMinutes')
    .optional()
    .isInt({ min: 10, max: 120 })
    .toInt(),
  body('careerTrack')
    .optional()
    .isIn(['TECHNICAL', 'NON_TECHNICAL', 'UNSPECIFIED']),
  body('experienceLevel')
    .optional()
    .isIn(['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP', 'UNSPECIFIED']),
  body('customQuestion')
    .optional()
    .trim()
    .isLength({ min: 5, max: 1000 })
    .withMessage('Custom resume question must be between 5 and 1000 characters'),
  body('blueprintId')
    .optional({ nullable: true })
    .isMongoId()
    .withMessage('Invalid blueprint ID'),
  body('assessmentMode')
    .optional()
    .isIn(['practice', 'verified'])
    .withMessage('assessmentMode must be practice or verified'),
  body('integrityConsent')
    .optional({ nullable: true })
    .isObject()
    .withMessage('integrityConsent must be an object'),
];

const submitAnswerRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid interview ID'),
  body('answerText')
    .trim()
    .notEmpty()
    .withMessage('Answer text is required')
    .isLength({ min: 5, max: 5000 })
    .withMessage('Answer must be between 5 and 5000 characters'),
  body('inputMethod')
    .optional()
    .isIn(['text', 'voice'])
    .withMessage('Input method must be text or voice'),
  body('questionId')
    .optional()
    .trim()
    .isLength({ min: 1, max: 128 })
    .withMessage('Question ID must be a non-empty string up to 128 characters'),
];

const interviewIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid interview ID'),
];

const listInterviewsRules = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be between 1 and 50')
    .toInt(),
  query('status')
    .optional()
    .isIn(['pending', 'in_progress', 'completed', 'cancelled'])
    .withMessage('Invalid status filter'),
  query('category')
    .optional()
    .trim(),
];

module.exports = {
  startInterviewRules,
  submitAnswerRules,
  interviewIdRules,
  listInterviewsRules,
};
