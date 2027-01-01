const { body, param, query } = require('express-validator');

const objectIdParam = [param('id').isMongoId().withMessage('Invalid opportunity ID')];
const sourceIdParam = [param('sourceId').isMongoId().withMessage('Invalid opportunity source ID')];

const listOpportunitiesRules = [
  query('feed')
    .optional()
    .isIn([
      'best_matches',
      'all',
      'jobs',
      'internships',
      'matching_internships',
      'recently_added',
      'closing_soon',
      'entry_level',
      'based_on_projects',
      'based_on_skills',
      'manual_imports',
      'saved',
    ]),
  query('opportunityType').optional().isIn(['job', 'internship', '']),
  query('workMode').optional().isIn(['remote', 'hybrid', 'onsite', 'flexible', '']),
  query('sourceCategory').optional().isIn(['internal', 'external', '']),
  query('experienceLevel').optional().isIn(['fresher', 'entry', 'junior', 'mid', 'senior', 'any', 'unspecified', '']),
  query('eligibilityStatus').optional().isIn(['eligible', 'potentially_eligible_missing_info', 'not_eligible', '']),
  query('minScore').optional().isInt({ min: 0, max: 100 }),
  query('sort').optional().isIn(['match_desc', 'newest', 'deadline_asc']),
  query('page').optional().isInt({ min: 1, max: 500 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
];

const updatePreferencesRules = [
  body('preferredRoles').optional().isArray({ max: 10 }),
  body('preferredTracks').optional().isArray({ max: 5 }),
  body('preferredOpportunityTypes').optional().isArray({ max: 2 }),
  body('preferredLocations').optional().isArray({ max: 10 }),
  body('workModes').optional().isArray({ max: 4 }),
  body('preferredIndustries').optional().isArray({ max: 10 }),
  body('desiredSkills').optional().isArray({ max: 40 }),
  body('preferredExperienceLevel').optional().isIn(['fresher', 'entry', 'junior', 'mid', 'senior', 'any']),
  body('internshipDurationMonths').optional({ nullable: true }).isInt({ min: 1, max: 24 }),
  body('graduationYear').optional({ nullable: true }).isInt({ min: 1990, max: 2040 }),
  body('highestEducation').optional().isString().isLength({ max: 140 }),
  body('notificationPreferences').optional().isObject(),
];

const saveOpportunityRules = [
  ...objectIdParam,
  body('notes').optional().isString().isLength({ max: 1500 }),
  body('intention').optional().isIn(['interested', 'preparing', 'applying_soon', 'applied']),
];

const feedbackRules = [
  ...objectIdParam,
  body('action').isIn(['dismiss', 'not_interested', 'restore']).withMessage('Invalid feedback action'),
  body('reason').optional().isString().isLength({ max: 200 }),
];

const applyRules = [
  ...objectIdParam,
  body('notes').optional().isString().isLength({ max: 2000 }),
  body('resumeVersionLabel').optional().isString().isLength({ max: 140 }),
  body('trackExternalOnly').optional().isBoolean(),
];

const createInternalListingRules = [
  body('title').trim().notEmpty().withMessage('Job or internship title is required').isLength({ min: 2, max: 180 }),
  body('companyName').optional().trim().isLength({ max: 160 }),
  body('opportunityType').optional().isIn(['job', 'internship']),
  body('description').trim().notEmpty().withMessage('Description is required').isLength({ min: 20, max: 15000 }),
  body('location').optional().trim().isLength({ max: 160 }),
  body('workMode').optional().isIn(['remote', 'hybrid', 'onsite', 'flexible', 'unspecified']),
  body('experienceLevel').optional().isIn(['fresher', 'entry', 'junior', 'mid', 'senior', 'any', 'unspecified']),
  body('minExperienceYears').optional({ nullable: true }).isFloat({ min: 0, max: 50 }),
  body('maxExperienceYears').optional({ nullable: true }).isFloat({ min: 0, max: 50 }),
  body('internshipDurationMonths').optional({ nullable: true }).isInt({ min: 1, max: 24 }),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
  body('requiredSkills').optional().isArray({ max: 40 }),
  body('preferredSkills').optional().isArray({ max: 40 }),
  body('eligibleDegrees').optional().isArray({ max: 15 }),
  body('eligibleGraduationYears').optional().isArray({ max: 10 }),
  body('mandatorySkills').optional().isArray({ max: 20 }),
  body('compensation').optional(),
  body('status').optional().isIn(['active', 'draft']),
];

const updateInternalListingRules = [
  ...objectIdParam,
  body('title').optional().trim().isLength({ min: 2, max: 180 }),
  body('companyName').optional().trim().isLength({ max: 160 }),
  body('opportunityType').optional().isIn(['job', 'internship']),
  body('description').optional().trim().isLength({ min: 20, max: 15000 }),
  body('location').optional().trim().isLength({ max: 160 }),
  body('workMode').optional().isIn(['remote', 'hybrid', 'onsite', 'flexible', 'unspecified']),
  body('experienceLevel').optional().isIn(['fresher', 'entry', 'junior', 'mid', 'senior', 'any', 'unspecified']),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
  body('status').optional().isIn(['active', 'closed', 'draft', 'expired']),
];

const createSourceRules = [
  body('name').trim().notEmpty().withMessage('Source name is required').isLength({ min: 2, max: 140 }),
  body('providerKey')
    .trim()
    .notEmpty()
    .withMessage('Provider key is required')
    .matches(/^[a-z0-9-_]+$/)
    .isLength({ min: 2, max: 80 }),
  body('adapterType').isIn([
    'official_api',
    'partner_feed',
    'rss_feed',
    'approved_import',
    'greenhouse',
    'lever',
    'ashby',
    'jooble',
    'adzuna',
    'linkedin_partner',
    'unstop_partner',
  ]),
  body('providerPlatform').optional().trim().isLength({ max: 80 }),
  body('integrationMode')
    .optional()
    .isIn([
      'official_public_board_api',
      'official_search_api',
      'partner_api_gated',
      'manual_link_only',
      'rss_feed',
      'approved_import',
      'webhook_realtime',
    ]),
  body('dailyQuotaLimit').optional().isInt({ min: 1, max: 50000 }),
  body('endpointUrl').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('providerConfig').optional().isObject(),
  body('dataUsagePermissions').optional().isObject(),
  body('approvalStatus')
    .optional()
    .isIn(['approved', 'pending_authorization', 'partner_approval_required', 'not_applicable', 'revoked']),
  body('authorizationStatus')
    .optional()
    .isIn(['approved', 'pending_authorization', 'partner_approval_required', 'not_applicable', 'revoked']),
  body('authEnvKeyName')
    .optional({ nullable: true })
    .isString()
    .trim()
    .matches(/^$|^[A-Z][A-Z0-9_]{1,99}$/)
    .withMessage('authEnvKeyName must be an uppercase environment variable identifier (never paste a raw secret)'),
  body('authHeaderName').optional().isString().trim().isLength({ max: 80 }),
  body('authScheme').optional().isString().trim().isLength({ max: 40 }),
  body('enabled').optional().isBoolean(),
  body('autoSyncEnabled').optional().isBoolean(),
  body('pollIntervalMinutes').optional().isInt({ min: 15, max: 10080 }),
  body('rateLimitPerHour').optional().isInt({ min: 1, max: 1000 }),
  body('dailyQuotaLimit').optional().isInt({ min: 1, max: 50000 }),
];

const updateSourceRules = [
  ...sourceIdParam,
  body('name').optional().trim().isLength({ min: 2, max: 140 }),
  body('endpointUrl').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('providerConfig').optional().isObject(),
  body('dataUsagePermissions').optional().isObject(),
  body('approvalStatus')
    .optional()
    .isIn(['approved', 'pending_authorization', 'partner_approval_required', 'not_applicable', 'revoked']),
  body('authorizationStatus')
    .optional()
    .isIn(['approved', 'pending_authorization', 'partner_approval_required', 'not_applicable', 'revoked']),
  body('authEnvKeyName')
    .optional({ nullable: true })
    .isString()
    .trim()
    .matches(/^$|^[A-Z][A-Z0-9_]{1,99}$/),
  body('enabled').optional().isBoolean(),
  body('autoSyncEnabled').optional().isBoolean(),
  body('pollIntervalMinutes').optional().isInt({ min: 15, max: 10080 }),
  body('rateLimitPerHour').optional().isInt({ min: 1, max: 1000 }),
  body('dailyQuotaLimit').optional().isInt({ min: 1, max: 50000 }),
];

const manualExternalImportRules = [
  body('originalUrl').trim().notEmpty().withMessage('Original opportunity URL is required').isLength({ max: 1000 }),
  body('sourcePlatform')
    .optional()
    .isIn(['LinkedIn', 'Unstop', 'Greenhouse', 'Lever', 'Ashby', 'Company Career Site', 'Other']),
  body('title').trim().notEmpty().withMessage('Job or internship title is required').isLength({ min: 2, max: 180 }),
  body('companyName').trim().notEmpty().withMessage('Company name is required').isLength({ min: 2, max: 160 }),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Job description is required for accurate matching')
    .isLength({ min: 15, max: 15000 }),
  body('location').optional().isString().trim().isLength({ max: 160 }),
  body('workMode').optional().isIn(['remote', 'hybrid', 'onsite', 'flexible', 'unspecified']),
  body('opportunityType').optional().isIn(['job', 'internship']),
  body('requiredSkills').optional(),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
  body('saveBookmark').optional().isBoolean(),
  body('notes').optional().isString().isLength({ max: 1500 }),
];

const adminImportRules = [
  body('sourceName').optional().trim().isLength({ min: 2, max: 140 }),
  body('sourceId').optional({ nullable: true }).isMongoId(),
  body('records').isArray({ min: 1, max: 250 }).withMessage('records array (1-250 items) is required'),
];

const duplicateResolveRules = [
  ...objectIdParam,
  body('resolution').isIn(['merge_into_primary', 'confirm_distinct']).withMessage('Invalid resolution action'),
];

const adminGovernanceRules = [
  ...objectIdParam,
  body('status').optional().isIn(['active', 'expired', 'removed', 'unavailable', 'pending_verification', 'closed', 'draft']),
  body('verificationStatus').optional().isIn(['verified', 'pending_verification', 'flagged', 'rejected']),
  body('moderationNotes').optional().isString().isLength({ max: 1000 }),
];

module.exports = {
  objectIdParam,
  sourceIdParam,
  listOpportunitiesRules,
  updatePreferencesRules,
  saveOpportunityRules,
  feedbackRules,
  applyRules,
  manualExternalImportRules,
  createInternalListingRules,
  updateInternalListingRules,
  createSourceRules,
  updateSourceRules,
  adminImportRules,
  duplicateResolveRules,
  adminGovernanceRules,
};
