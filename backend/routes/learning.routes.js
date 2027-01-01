const express = require('express');
const router = express.Router();
const controller = require('../controllers/learning.controller');
const {
  planIdParam,
  createPlanRules,
  taskActionRules,
  updatePlanRules,
  submitReassessmentRules,
} = require('../validators/learning.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.get('/dashboard', requirePermission('interview.read.own'), controller.getDashboard);
router.get('/gap-candidates', requirePermission('interview.read.own'), controller.discoverGaps);
router.get('/plans', requirePermission('interview.read.own'), controller.listPlans);
router.get('/plans/:id', requirePermission('interview.read.own'), planIdParam, validate, controller.getPlan);

router.post(
  '/plans',
  requirePermission('interview.create'),
  aiLimiter,
  createPlanRules,
  validate,
  controller.createPlan
);

router.patch('/plans/:id', requirePermission('interview.create'), updatePlanRules, validate, controller.updatePlan);
router.patch(
  '/plans/:id/tasks/:taskId',
  requirePermission('interview.create'),
  taskActionRules,
  validate,
  controller.updateTask
);
router.patch(
  '/plans/:id/reviews/:stageKey',
  requirePermission('interview.create'),
  planIdParam,
  validate,
  controller.completeReviewStage
);

router.post(
  '/plans/:id/reassess',
  requirePermission('interview.create'),
  aiLimiter,
  planIdParam,
  validate,
  controller.createReassessment
);
router.post(
  '/plans/:id/reassess/:reassessmentId/submit',
  requirePermission('interview.create'),
  aiLimiter,
  submitReassessmentRules,
  validate,
  controller.submitReassessment
);

router.delete('/plans/:id', requirePermission('interview.create'), planIdParam, validate, controller.deletePlan);

module.exports = router;
