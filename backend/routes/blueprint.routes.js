const express = require('express');
const router = express.Router();
const controller = require('../controllers/blueprint.controller');
const {
  extractBlueprintRules,
  blueprintIdRules,
  updateBlueprintRules,
} = require('../validators/blueprint.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(authenticate);

router.get(
  '/',
  requirePermission('interview.read.own'),
  controller.listBlueprints
);

router.post(
  '/extract',
  requirePermission('interview.create'),
  aiLimiter,
  extractBlueprintRules,
  validate,
  controller.extractBlueprint
);

router.get(
  '/:id',
  requirePermission('interview.read.own'),
  blueprintIdRules,
  validate,
  controller.getBlueprint
);

router.put(
  '/:id',
  requirePermission('interview.create'),
  updateBlueprintRules,
  validate,
  controller.updateBlueprint
);

router.delete(
  '/:id',
  requirePermission('interview.create'),
  blueprintIdRules,
  validate,
  controller.deleteBlueprint
);

module.exports = router;
