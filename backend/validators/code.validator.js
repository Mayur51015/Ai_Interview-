const { body } = require('express-validator');

const allowedLanguages = ['javascript', 'python', 'java', 'cpp'];

const codeRunRules = [
  body('language')
    .trim()
    .notEmpty()
    .withMessage('Language is required')
    .isIn(allowedLanguages)
    .withMessage(`Language must be one of: ${allowedLanguages.join(', ')}`),
  body('source')
    .trim()
    .notEmpty()
    .withMessage('Source code is required')
    .isLength({ min: 5, max: 20000 })
    .withMessage('Source code must be between 5 and 20000 characters'),
  body('problemTitle')
    .trim()
    .notEmpty()
    .withMessage('Problem title is required')
    .isLength({ min: 3, max: 200 })
    .withMessage('Problem title must be between 3 and 200 characters'),
  body('tests')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Tests must be an array of up to 10 test cases'),
  body('tests.*.input').optional().isString().withMessage('Test input must be a string'),
  body('tests.*.expectedOutput').optional().isString().withMessage('Test expected output must be a string'),
  body('tests.*.hidden').optional().isBoolean().withMessage('Test hidden flag must be a boolean'),
];

module.exports = { codeRunRules };
