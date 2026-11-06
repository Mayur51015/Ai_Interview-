const { body, param, query } = require('express-validator');

const evaluateRules = [
  param('requestId')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('requestId parameter is required'),
  body('technicalScore')
    .isFloat({ min: 0, max: 10 })
    .withMessage('technicalScore must be a number between 0 and 10'),
  body('communicationScore')
    .isFloat({ min: 0, max: 10 })
    .withMessage('communicationScore must be a number between 0 and 10'),
  body('problemSolvingScore')
    .isFloat({ min: 0, max: 10 })
    .withMessage('problemSolvingScore must be a number between 0 and 10'),
  body('actionableFeedback')
    .isString()
    .trim()
    .isLength({ min: 5 })
    .withMessage('actionableFeedback must be at least 5 characters long'),
  body('recommendation')
    .optional()
    .isIn(['strong_hire', 'hire', 'leaning_hire', 'no_hire'])
    .withMessage('recommendation must be one of: strong_hire, hire, leaning_hire, no_hire'),
  body('strengths')
    .optional()
    .isArray()
    .withMessage('strengths must be an array of strings'),
  body('growthAreas')
    .optional()
    .isArray()
    .withMessage('growthAreas must be an array of strings'),
];

const reviewRules = [
  param('requestId')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('requestId parameter is required'),
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('rating must be an integer between 1 and 5'),
  body('punctualityRating')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('punctualityRating must be between 1 and 5'),
  body('helpfulnessRating')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('helpfulnessRating must be between 1 and 5'),
  body('feedbackQualityRating')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('feedbackQualityRating must be between 1 and 5'),
  body('reviewText')
    .optional({ checkFalsy: true })
    .isString()
    .trim()
    .withMessage('reviewText must be a string'),
];

const reportParamsRules = [
  param('requestId')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('requestId parameter is required'),
];

module.exports = {
  evaluateRules,
  reviewRules,
  reportParamsRules,
};

