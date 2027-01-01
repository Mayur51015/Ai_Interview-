const { body, param } = require('express-validator');
const JobApplication = require('../models/JobApplication');

const appIdParam = [
  param('id').isMongoId().withMessage('Invalid job application ID'),
];

const createApplicationRules = [
  body('companyName')
    .trim()
    .notEmpty()
    .withMessage('Company name is required')
    .isLength({ max: 160 }),
  body('jobTitle')
    .trim()
    .notEmpty()
    .withMessage('Job title is required')
    .isLength({ min: 2, max: 160 }),
  body('jobDescription').optional().isString().isLength({ max: 15000 }),
  body('jobLocation').optional().isString().trim().isLength({ max: 140 }),
  body('employmentType').optional().isIn(JobApplication.EMPLOYMENT_TYPES),
  body('jobSourceUrl').optional({ nullable: true }).isString().trim().isLength({ max: 500 }),
  body('applicationDate').optional({ nullable: true }).isISO8601(),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
  body('status').optional().isIn(JobApplication.APPLICATION_STATUSES),
  body('resumeVersionId').optional({ nullable: true }).isString().trim().isLength({ max: 120 }),
  body('expectedSalary').optional().isString().trim().isLength({ max: 80 }),
  body('personalNotes').optional().isString().isLength({ max: 5000 }),
  body('nextActionText').optional().isString().trim().isLength({ max: 240 }),
  body('nextActionDueAt').optional({ nullable: true }).isISO8601(),
  body('recruiterContact').optional().isObject(),
];

const importRecommendationRules = [
  body('companyName').trim().notEmpty().withMessage('Company name is required').isLength({ max: 160 }),
  body('jobTitle').optional().isString().trim().isLength({ max: 160 }),
  body('roleId').optional().isString().trim().isLength({ max: 120 }),
  body('jobDescription').optional().isString().isLength({ max: 15000 }),
  body('jobLocation').optional().isString().trim().isLength({ max: 140 }),
  body('employmentType').optional().isIn(JobApplication.EMPLOYMENT_TYPES),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
];

const updateApplicationRules = [
  ...appIdParam,
  body('companyName').optional().isString().trim().notEmpty().isLength({ max: 160 }),
  body('jobTitle').optional().isString().trim().isLength({ min: 2, max: 160 }),
  body('jobDescription').optional().isString().isLength({ max: 15000 }),
  body('jobLocation').optional().isString().trim().isLength({ max: 140 }),
  body('employmentType').optional().isIn(JobApplication.EMPLOYMENT_TYPES),
  body('jobSourceUrl').optional({ nullable: true }).isString().trim().isLength({ max: 500 }),
  body('applicationDate').optional({ nullable: true }).isISO8601(),
  body('applicationDeadline').optional({ nullable: true }).isISO8601(),
  body('status').optional().isIn(JobApplication.APPLICATION_STATUSES),
  body('statusNote').optional().isString().trim().isLength({ max: 500 }),
  body('resumeVersionId').optional({ nullable: true }).isString().trim().isLength({ max: 120 }),
  body('expectedSalary').optional().isString().trim().isLength({ max: 80 }),
  body('personalNotes').optional().isString().isLength({ max: 5000 }),
  body('nextActionText').optional().isString().trim().isLength({ max: 240 }),
  body('nextActionDueAt').optional({ nullable: true }).isISO8601(),
  body('recruiterContact').optional().isObject(),
];

const updateStatusRules = [
  ...appIdParam,
  body('status')
    .isIn(JobApplication.APPLICATION_STATUSES)
    .withMessage('Valid application status is required'),
  body('note').optional().isString().trim().isLength({ max: 500 }),
];

const scheduleRules = [
  ...appIdParam,
  body('title').trim().notEmpty().withMessage('Schedule title is required').isLength({ max: 200 }),
  body('scheduleType')
    .optional()
    .isIn(['deadline', 'assessment', 'interview', 'followup', 'prep_task']),
  body('scheduledAt').isISO8601().withMessage('Valid scheduled date/time is required'),
  body('notes').optional().isString().trim().isLength({ max: 1000 }),
  body('reminderMinutesBefore').optional().isInt({ min: 0, max: 10080 }).toInt(),
  body('reminderEnabled').optional().isBoolean(),
];

const checklistRules = [
  ...appIdParam,
  body('label').trim().notEmpty().withMessage('Checklist label is required').isLength({ min: 2, max: 240 }),
];

const prepareBlueprintRules = [
  ...appIdParam,
  body('confirmDescription')
    .custom((val) => val === true)
    .withMessage('Please confirm the job description before generating a preparation blueprint.'),
  body('jobDescriptionText').optional().isString().isLength({ max: 15000 }),
  body('targetRole').optional().isString().trim().isLength({ max: 140 }),
  body('companyName').optional().isString().trim().isLength({ max: 160 }),
];

module.exports = {
  appIdParam,
  createApplicationRules,
  importRecommendationRules,
  updateApplicationRules,
  updateStatusRules,
  scheduleRules,
  checklistRules,
  prepareBlueprintRules,
};
