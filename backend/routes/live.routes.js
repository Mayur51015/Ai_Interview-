const express = require('express');
const router = express.Router();
const liveController = require('../controllers/live.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter, iceServersLimiter } = require('../middleware/rateLimiter');
const {
  createSessionRules,
  liveSessionIdRules,
  submitResponseRules,
  saveNotesRules,
} = require('../validators/live.validator');

router.use(authenticate);

router.get('/active', liveController.getActiveSession);
router.get('/ice-servers', iceServersLimiter, liveController.getIceServers);
router.post('/session', aiLimiter, createSessionRules, validate, liveController.createSession);
router.post('/session/:roomId/start', liveSessionIdRules, validate, liveController.startSession);
router.post('/session/:roomId/response', aiLimiter, submitResponseRules, validate, liveController.submitResponse);
router.post('/session/:roomId/complete', liveSessionIdRules, validate, liveController.completeSession);
router.post('/session/:roomId/cancel', liveSessionIdRules, validate, liveController.cancelSession);
router.post('/session/:roomId/notes', saveNotesRules, validate, liveController.saveNotes);
router.post('/session/:roomId/notes/reconcile', liveSessionIdRules, validate, liveController.reconcileNotes);
router.get('/session/:roomId/notes', liveSessionIdRules, validate, liveController.getNotes);
router.get('/session/:roomId/suggested-questions', liveSessionIdRules, validate, liveController.getSuggestedQuestions);
router.post('/session/:roomId/validate-join', liveSessionIdRules, validate, liveController.validateJoin);
router.get('/session/:roomId', liveSessionIdRules, validate, liveController.getSession);

module.exports = router;
