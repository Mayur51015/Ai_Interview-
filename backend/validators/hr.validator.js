const { body, param, query } = require('express-validator');

const createHRSessionRules = [
  body('role')
    .trim()
    .notEmpty()
    .withMessage('Target role is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Role must be between 2 and 100 characters'),
  body('difficulty')
    .optional()
    .trim()
    .isIn(['beginner', 'intermediate', 'advanced'])
    .withMessage('Difficulty must be beginner, intermediate, or advanced'),
  body('category')
    .optional()
    .trim()
    .isString(),
  body('useResume')
    .optional()
    .isBoolean()
    .withMessage('useResume must be a boolean'),
  body('questionCount')
    .optional()
    .isInt({ min: 2, max: 6 })
    .withMessage('Question count must be between 2 and 6'),
];

const hrSessionIdRules = [
  param('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required')
    .custom((val) => {
      if (val === 'undefined' || val === 'null' || val === '[object Object]') {
        throw new Error('Valid session ID is required');
      }
      return true;
    }),
];

const submitHRAnswerRules = [
  ...hrSessionIdRules,
  body('answerText')
    .trim()
    .notEmpty()
    .withMessage('Answer text is required')
    .isLength({ min: 5 })
    .withMessage('Answer must be at least 5 characters'),
  body('inputMethod')
    .optional()
    .isIn(['voice', 'text'])
    .withMessage('Input method must be voice or text'),
];

const getHistoryRules = [
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be between 1 and 50'),
];

module.exports = {
  createHRSessionRules,
  hrSessionIdRules,
  submitHRAnswerRules,
  getHistoryRules,
};
