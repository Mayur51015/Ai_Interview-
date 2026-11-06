const express = require('express');
const router = express.Router();
const codeController = require('../controllers/code.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { codeExecutionLimiter } = require('../middleware/rateLimiter');
const { codeRunRules } = require('../validators/code.validator');

router.use(authenticate);

router.post('/run', codeExecutionLimiter, codeRunRules, validate, codeController.runCode);
router.get('/submissions', codeController.getSubmissions);
router.get('/submissions/:id', codeController.getSubmissionById);

module.exports = router;
