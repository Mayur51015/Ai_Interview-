const { body } = require('express-validator');

const allowedLanguages = [
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'c',
  'sql',
  'go',
  'csharp',
  'r',
];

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
    .isLength({ min: 1, max: 50000 })
    .withMessage('Source code must be between 1 and 50000 characters'),
  body('problemTitle')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Problem title must be between 1 and 200 characters'),
  body('input')
    .optional()
    .isString()
    .withMessage('Standard input must be a string'),
  body('tests')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Tests must be an array of up to 10 test cases'),
  body('tests.*.input').optional().isString().withMessage('Test input must be a string'),
  body('tests.*.expectedOutput').optional().isString().withMessage('Test expected output must be a string'),
  body('tests.*.hidden').optional().isBoolean().withMessage('Test hidden flag must be a boolean'),
];

module.exports = { codeRunRules };
