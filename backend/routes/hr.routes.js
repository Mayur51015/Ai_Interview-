const express = require('express');
const router = express.Router();
const hrController = require('../controllers/hr.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const {
  createHRSessionRules,
  hrSessionIdRules,
  submitHRAnswerRules,
  getHistoryRules,
} = require('../validators/hr.validator');

router.use(authenticate);

// List user's previous sessions
router.get('/history', getHistoryRules, validate, hrController.getHistory);

// Session lifecycle
router.post('/session', aiLimiter, createHRSessionRules, validate, hrController.createSession);
router.post('/session/:sessionId/start', hrSessionIdRules, validate, hrController.startSession);
router.post('/session/:sessionId/answer', aiLimiter, submitHRAnswerRules, validate, hrController.submitAnswer);
router.post('/session/:sessionId/complete', hrSessionIdRules, validate, hrController.completeSession);
router.get('/session/:sessionId', hrSessionIdRules, validate, hrController.getSession);

module.exports = router;
