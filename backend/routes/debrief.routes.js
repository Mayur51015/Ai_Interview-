const express = require('express');
const router = express.Router();
const controller = require('../controllers/debrief.controller');
const {
  debriefIdParam,
  appIdParam,
  createDebriefRules,
  updateDebriefRules,
} = require('../validators/debrief.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.get('/', requirePermission('interview.read.own'), controller.listDebriefs);
router.get('/application/:applicationId', requirePermission('interview.read.own'), appIdParam, validate, controller.getApplicationRounds);
router.get('/:id', requirePermission('interview.read.own'), debriefIdParam, validate, controller.getDebrief);

router.post('/', requirePermission('interview.create'), createDebriefRules, validate, controller.createDebrief);
router.put('/:id', requirePermission('interview.create'), updateDebriefRules, validate, controller.updateDebrief);
router.post('/:id/analyze', requirePermission('interview.create'), aiLimiter, debriefIdParam, validate, controller.analyzeDebrief);
router.delete('/:id', requirePermission('interview.create'), debriefIdParam, validate, controller.deleteDebrief);

module.exports = router;
