const { param, body } = require('express-validator');
const { assertSafeSyncPayload } = require('../utils/resumeExtractionValidator');

/**
 * Resume validation rules.
 * File upload validation is handled by multer in the route.
 */

const resumeIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid resume ID'),
];

const syncVersionParamRule = [
  param('versionId')
    .optional()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('Invalid resume version identifier')
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Invalid resume version format'),
];

const confirmProfileSyncRules = [
  body()
    .isObject()
    .withMessage('Request body must be a JSON object'),
  body('idempotencyKey')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 4, max: 160 })
    .withMessage('Invalid idempotencyKey'),
  body('summary')
    .optional()
    .isObject()
    .withMessage('summary must be an object'),
  body('summary.decision')
    .optional()
    .isIn(['keep_existing', 'apply_extracted', 'custom', 'reject'])
    .withMessage('Invalid summary decision'),
  body('skills')
    .optional()
    .isObject()
    .withMessage('skills must be an object'),
  body('skills.approved')
    .optional()
    .isArray()
    .withMessage('skills.approved must be an array'),
  body('skills.rejected')
    .optional()
    .isArray()
    .withMessage('skills.rejected must be an array'),
  body('workExperience')
    .optional()
    .isArray()
    .withMessage('workExperience must be an array'),
  body('projects')
    .optional()
    .isArray()
    .withMessage('projects must be an array'),
  body('education')
    .optional()
    .isArray()
    .withMessage('education must be an array'),
  body('certifications')
    .optional()
    .isArray()
    .withMessage('certifications must be an array'),
  body('achievements')
    .optional()
    .isObject()
    .withMessage('achievements must be an object'),
  body('spokenLanguages')
    .optional()
    .isObject()
    .withMessage('spokenLanguages must be an object'),
  body('relevantDomains')
    .optional()
    .isObject()
    .withMessage('relevantDomains must be an object'),
  body('socialLinks')
    .optional()
    .isObject()
    .withMessage('socialLinks must be an object'),
];

/**
 * Hard security guard enforcing PII exclusion (400) and privilege/taxonomy
 * tamper protection (403) before express-validator runs.
 */
const enforceSyncSecurityGuard = (req, res, next) => {
  try {
    assertSafeSyncPayload(req.body || {});
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  resumeIdRules,
  syncVersionParamRule,
  confirmProfileSyncRules,
  enforceSyncSecurityGuard,
};
