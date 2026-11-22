const { body, param } = require('express-validator');
const { DIFFICULTY_LEVELS, INTERVIEW_CATEGORIES } = require('../utils/constants');

const createSessionRules = [
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Interview category is required')
    .isIn(INTERVIEW_CATEGORIES)
    .withMessage(`Category must be one of: ${INTERVIEW_CATEGORIES.join(', ')}`),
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
];

const submitResponseRules = [
  param('roomId')
    .trim()
    .notEmpty()
    .withMessage('Live session room ID is required'),
  body('answerText')
    .trim()
    .notEmpty()
    .withMessage('Answer text is required')
    .isLength({ min: 5, max: 5000 })
    .withMessage('Answer must be between 5 and 5000 characters'),
  body('inputMethod')
    .optional()
    .isIn(['voice', 'text'])
    .withMessage('Input method must be voice or text'),
];

const liveSessionIdRules = [
  param('roomId')
    .trim()
    .notEmpty()
    .withMessage('Live session room ID is required')
    .isUUID(4)
    .withMessage('Room ID must be a valid UUID'),
];

const saveNotesRules = [
  param('roomId')
    .trim()
    .notEmpty()
    .withMessage('Live session room ID is required')
    .isUUID(4)
    .withMessage('Room ID must be a valid UUID'),
  body('notes')
    .optional({ nullable: true })
    .isString()
    .withMessage('Notes must be a string')
    .isLength({ max: 50000 })
    .withMessage('Notes must not exceed 50,000 characters'),
];

module.exports = {
  createSessionRules,
  submitResponseRules,
  liveSessionIdRules,
  saveNotesRules,
};
