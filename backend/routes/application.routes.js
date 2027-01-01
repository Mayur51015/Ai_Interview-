const express = require('express');
const router = express.Router();
const controller = require('../controllers/application.controller');
const {
  appIdParam,
  createApplicationRules,
  importRecommendationRules,
  updateApplicationRules,
  updateStatusRules,
  scheduleRules,
  checklistRules,
  prepareBlueprintRules,
} = require('../validators/application.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.get('/summary', requirePermission('interview.read.own'), controller.getDashboardSummary);
router.post('/check-reminders', requirePermission('interview.read.own'), controller.checkReminders);
router.get('/', requirePermission('interview.read.own'), controller.listApplications);

router.post(
  '/',
  requirePermission('interview.create'),
  createApplicationRules,
  validate,
  controller.createApplication
);

router.post(
  '/import-recommendation',
  requirePermission('interview.create'),
  importRecommendationRules,
  validate,
  controller.importRecommendation
);

router.get('/:id', requirePermission('interview.read.own'), appIdParam, validate, controller.getApplicationDetail);

router.put(
  '/:id',
  requirePermission('interview.create'),
  updateApplicationRules,
  validate,
  controller.updateApplication
);

router.patch(
  '/:id/status',
  requirePermission('interview.create'),
  updateStatusRules,
  validate,
  controller.updateStatus
);

router.delete('/:id', requirePermission('interview.create'), appIdParam, validate, controller.deleteApplication);

// Schedules & Deadline Reminders
router.post('/:id/schedules', requirePermission('interview.create'), scheduleRules, validate, controller.addSchedule);
router.patch('/:id/schedules/:scheduleId/toggle', requirePermission('interview.create'), appIdParam, validate, controller.toggleSchedule);
router.delete('/:id/schedules/:scheduleId', requirePermission('interview.create'), appIdParam, validate, controller.deleteSchedule);

// Preparation Checklist
router.post('/:id/checklist', requirePermission('interview.create'), checklistRules, validate, controller.addChecklist);
router.patch('/:id/checklist/:itemId/toggle', requirePermission('interview.create'), appIdParam, validate, controller.toggleChecklist);
router.delete('/:id/checklist/:itemId', requirePermission('interview.create'), appIdParam, validate, controller.deleteChecklist);

// Prepare for This Opportunity (Application -> Confirmed JD -> JobBlueprint)
router.post(
  '/:id/prepare-blueprint',
  requirePermission('interview.create'),
  aiLimiter,
  prepareBlueprintRules,
  validate,
  controller.prepareBlueprint
);

module.exports = router;
