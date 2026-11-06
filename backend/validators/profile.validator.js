const { body, param } = require('express-validator');

/**
 * Profile validation rules.
 */

const updateProfileRules = [
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be under 500 characters'),
  body('headline')
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage('Headline must be under 150 characters'),
  body('education')
    .optional()
    .isArray()
    .withMessage('Education must be an array'),
  body('education.*.institution')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Institution name is required'),
  body('education.*.degree')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Degree is required'),
  body('skills')
    .optional()
    .isArray({ max: 30 })
    .withMessage('Skills must be an array with max 30 items'),
  body('skills.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 }),
  body('projects')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Projects must be an array with max 10 items'),
  body('socialLinks')
    .optional()
    .isObject()
    .withMessage('Social links must be an object'),
  body('socialLinks.github')
    .optional()
    .trim()
    .isURL()
    .withMessage('Invalid GitHub URL'),
  body('socialLinks.linkedin')
    .optional()
    .trim()
    .isURL()
    .withMessage('Invalid LinkedIn URL'),
  body('socialLinks.portfolio')
    .optional()
    .trim()
    .isURL()
    .withMessage('Invalid portfolio URL'),
  body('avatar')
    .optional()
    .isString()
    .withMessage('Avatar must be a valid URL or data string'),
  body('avatarUrl')
    .optional()
    .isString()
    .withMessage('Avatar URL must be a valid string'),
  body('targetRole')
    .optional()
    .isString(),
  body('location')
    .optional()
    .isString(),
];

const profileIdRules = [
  param('userId')
    .isMongoId()
    .withMessage('Invalid user ID'),
];

module.exports = { updateProfileRules, profileIdRules };
