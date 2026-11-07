const express = require('express');
const router = express.Router();
const liveController = require('../controllers/live.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const {
  createSessionRules,
  liveSessionIdRules,
  submitResponseRules,
} = require('../validators/live.validator');

router.use(authenticate);

router.get('/active', liveController.getActiveSession);
router.get('/ice-servers', liveController.getIceServers);
router.post('/session', aiLimiter, createSessionRules, validate, liveController.createSession);
router.post('/session/:roomId/start', liveSessionIdRules, validate, liveController.startSession);
router.post('/session/:roomId/response', aiLimiter, submitResponseRules, validate, liveController.submitResponse);
router.post('/session/:roomId/complete', liveSessionIdRules, validate, liveController.completeSession);
router.post('/session/:roomId/cancel', liveSessionIdRules, validate, liveController.cancelSession);
router.get('/session/:roomId', liveSessionIdRules, validate, liveController.getSession);

module.exports = router;
