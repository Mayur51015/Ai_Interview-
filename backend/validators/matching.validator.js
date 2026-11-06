const { body, param } = require('express-validator');

const createRequestRules = [
  body('targetRole')
    .trim()
    .notEmpty()
    .withMessage('Target role is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Target role must be between 2 and 100 characters'),
  body('difficulty')
    .optional()
    .isIn(['beginner', 'intermediate', 'advanced'])
    .withMessage('Difficulty must be beginner, intermediate, or advanced'),
  body('skillsRequired')
    .optional()
    .isArray()
    .withMessage('skillsRequired must be an array of strings'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),
];

const requestIdRules = [
  param('requestId')
    .trim()
    .notEmpty()
    .withMessage('Request ID is required'),
];

const assignmentIdRules = [
  param('assignmentId')
    .trim()
    .notEmpty()
    .withMessage('Assignment ID is required'),
  body('accept')
    .optional()
    .isBoolean()
    .withMessage('accept must be a boolean (true to accept, false to decline)'),
  body('action')
    .optional()
    .isIn(['accept', 'decline'])
    .withMessage('action must be accept or decline'),
  body().custom((value, { req }) => {
    if (req.body.accept === undefined && req.body.action === undefined) {
      throw new Error('Either accept (boolean) or action ("accept" | "decline") is required');
    }
    return true;
  }),
];

module.exports = {
  createRequestRules,
  requestIdRules,
  assignmentIdRules,
};

