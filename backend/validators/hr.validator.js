const { body, param } = require('express-validator');

const createHRSessionRules = [
  body('role').trim().notEmpty().withMessage('Target role is required').isLength({ min: 3, max: 100 }).withMessage('Role must be between 3 and 100 characters'),
  body('difficulty').optional().trim().isIn(['beginner', 'intermediate', 'advanced']).withMessage('Difficulty must be beginner, intermediate or advanced'),
];

const hrSessionIdRules = [
  param('sessionId').trim().notEmpty().withMessage('Session ID is required'),
];

const submitHRAnswerRules = [
  ...hrSessionIdRules,
  body('answerText').trim().notEmpty().withMessage('Answer text is required').isLength({ min: 5 }).withMessage('Answer must be at least 5 characters'),
  body('inputMethod').optional().isIn(['voice', 'text']).withMessage('Input method must be voice or text'),
];

module.exports = {
  createHRSessionRules,
  hrSessionIdRules,
  submitHRAnswerRules,
};
