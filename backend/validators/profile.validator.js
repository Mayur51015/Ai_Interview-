const { body, param } = require('express-validator');

/**
 * Profile validation rules supporting both technical and non-technical
 * career attributes, work history, and certifications.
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
  body('careerTrack')
    .optional()
    .trim()
    .isString()
    .withMessage('Career track must be a valid string'),
  body('experienceLevel')
    .optional()
    .trim()
    .isString()
    .withMessage('Experience level must be a valid string'),
  body('yearsOfExperience')
    .optional({ nullable: true })
    .custom((val) => {
      if (val === null || val === undefined || val === '') return true;
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0 || num > 60) {
        throw new Error('Years of experience must be between 0 and 60');
      }
      return true;
    }),
  body('targetRoleId')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('targetRole')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('customRoleTitle')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('currentStatus')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('functionalDomain')
    .optional()
    .trim()
    .isString(),
  body('onboardingStatus')
    .optional()
    .isIn(['pending', 'completed'])
    .withMessage('Onboarding status must be pending or completed'),
  body('education')
    .optional(),
  body('skills')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Skills must be an array with max 50 items'),
  body('skills.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 80 }),
  body('professionalSkills')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Professional skills must be an array with max 50 items'),
  body('professionalSkills.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 80 }),
  body('workExperience')
    .optional()
    .isArray({ max: 30 })
    .withMessage('Work experience must be an array with max 30 entries'),
  body('certifications')
    .optional()
    .isArray({ max: 30 })
    .withMessage('Certifications must be an array with max 30 entries'),
  body('projects')
    .optional()
    .isArray({ max: 20 })
    .withMessage('Projects must be an array with max 20 items'),
  body('socialLinks')
    .optional()
    .isObject()
    .withMessage('Social links must be an object'),
  body('avatar')
    .optional()
    .isString()
    .withMessage('Avatar must be a valid URL or data string'),
  body('avatarUrl')
    .optional()
    .isString()
    .withMessage('Avatar URL must be a valid string'),
  body('location')
    .optional()
    .isString(),
];

const profileIdRules = [
  param('userId')
    .isMongoId()
    .withMessage('Invalid user ID'),
];

const onboardingRules = [
  body('careerTrack')
    .notEmpty()
    .withMessage('Career track is required')
    .isIn(['TECHNICAL', 'NON_TECHNICAL'])
    .withMessage('Career track must be TECHNICAL or NON_TECHNICAL'),
  body('experienceLevel')
    .notEmpty()
    .withMessage('Experience level is required')
    .isIn(['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'])
    .withMessage('Experience level must be a valid canonical level'),
  body('yearsOfExperience')
    .optional({ nullable: true })
    .custom((val) => {
      if (val === null || val === undefined || val === '') return true;
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0 || num > 60) {
        throw new Error('Years of experience must be between 0 and 60');
      }
      return true;
    }),
  body('targetRole')
    .trim()
    .notEmpty()
    .withMessage('Target role is required'),
  body('targetRoleId')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('customRoleTitle')
    .optional({ nullable: true })
    .trim()
    .isString(),
  body('jobFamily')
    .optional()
    .trim()
    .isString(),
  body('functionalDomain')
    .optional()
    .trim()
    .isString(),
  body('currentStatus')
    .optional()
    .trim()
    .isString(),
  body('skills')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Skills must be an array with max 50 items'),
  body('skills.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 80 }),
  body('professionalSkills')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Professional skills must be an array with max 50 items'),
  body('professionalSkills.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 80 }),
  body('workExperience')
    .optional()
    .isArray({ max: 30 })
    .withMessage('Work experience must be an array with max 30 entries'),
  body('certifications')
    .optional()
    .isArray({ max: 30 })
    .withMessage('Certifications must be an array with max 30 entries'),
  body('projects')
    .optional()
    .isArray({ max: 20 })
    .withMessage('Projects must be an array with max 20 items'),
  body('education')
    .optional(),
  body('socialLinks')
    .optional()
    .isObject()
    .withMessage('Social links must be an object'),
  body('headline')
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage('Headline must be under 150 characters'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be under 500 characters'),
];

module.exports = { updateProfileRules, profileIdRules, onboardingRules };
