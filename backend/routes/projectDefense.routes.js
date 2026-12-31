const express = require('express');
const router = express.Router();
const controller = require('../controllers/projectDefense.controller');
const {
  startDefenseRules,
  inspectRepoRules,
  sessionIdRules,
  submitDefenseAnswerRules,
} = require('../validators/projectDefense.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.get(
  '/importable-projects',
  requirePermission('interview.read.own'),
  controller.getImportableProjects
);

router.post(
  '/inspect-repo',
  requirePermission('interview.create'),
  inspectRepoRules,
  validate,
  controller.inspectRepository
);

router.get(
  '/sessions',
  requirePermission('interview.read.own'),
  controller.listSessions
);

router.post(
  '/sessions',
  requirePermission('interview.create'),
  aiLimiter,
  startDefenseRules,
  validate,
  controller.startSession
);

router.get(
  '/sessions/:id',
  requirePermission('interview.read.own'),
  sessionIdRules,
  validate,
  controller.getSession
);

router.post(
  '/sessions/:id/answer',
  requirePermission('interview.create'),
  aiLimiter,
  submitDefenseAnswerRules,
  validate,
  controller.submitAnswer
);

router.post(
  '/sessions/:id/complete',
  requirePermission('interview.create'),
  aiLimiter,
  sessionIdRules,
  validate,
  controller.completeSession
);

router.delete(
  '/sessions/:id',
  requirePermission('interview.create'),
  sessionIdRules,
  validate,
  controller.deleteSession
);

module.exports = router;
