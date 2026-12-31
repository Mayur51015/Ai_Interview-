const { body, param } = require('express-validator');

const extractBlueprintRules = [
  body('sourceType')
    .optional()
    .isIn(['pasted_jd', 'role_recommendation'])
    .withMessage('sourceType must be pasted_jd or role_recommendation'),
  body('targetRole').optional().isString().trim().isLength({ max: 140 }),
  body('companyName').optional().isString().trim().isLength({ max: 140 }),
  body('roleId').optional().isString().trim().isLength({ max: 120 }),
  body('jobDescriptionText').optional().isString().isLength({ max: 15000 }),
];

const blueprintIdRules = [
  param('id').isMongoId().withMessage('Invalid blueprint ID'),
];

const updateBlueprintRules = [
  param('id').isMongoId().withMessage('Invalid blueprint ID'),
  body('title').optional().isString().trim().isLength({ min: 2, max: 200 }),
  body('targetRole').optional().isString().trim().isLength({ min: 2, max: 140 }),
  body('companyName').optional().isString().trim().isLength({ max: 140 }),
  body('responsibilities').optional().isArray(),
  body('requiredTechnicalSkills').optional().isArray(),
  body('preferredSkills').optional().isArray(),
  body('tools').optional().isArray(),
  body('technicalCompetencies').optional().isArray(),
  body('behavioralCompetencies').optional().isArray(),
  body('communicationRequirements').optional().isArray(),
  body('recommendedQuestions').optional().isArray(),
  body('userNotes').optional().isString().isLength({ max: 4000 }),
];

module.exports = {
  extractBlueprintRules,
  blueprintIdRules,
  updateBlueprintRules,
};
