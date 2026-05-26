const express = require('express');
const router = express.Router();
const codeController = require('../controllers/code.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const { codeRunRules } = require('../validators/code.validator');

router.use(authenticate);

router.post('/run', aiLimiter, codeRunRules, validate, codeController.runCode);

module.exports = router;
