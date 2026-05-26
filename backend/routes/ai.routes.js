const express = require('express');
const router = express.Router();
const aiController = require('../controllers/ai.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const {
  doubtRules,
  roadmapRules,
  resumeAnalyzeRules,
  interviewQuestionRules,
  interviewEvaluationRules,
} = require('../validators/ai.validator');

/**
 * AI Routes — centralized AI features using Gemini.
 * Prefix: /api/v1/ai
 */

router.use(authenticate);

router.post('/doubt', aiLimiter, doubtRules, validate, aiController.solveDoubt);
router.post('/roadmap', aiLimiter, roadmapRules, validate, aiController.generateRoadmap);
router.post('/resume/analyze', aiLimiter, resumeAnalyzeRules, validate, aiController.analyzeResume);
router.post('/interview/questions', aiLimiter, interviewQuestionRules, validate, aiController.generateInterviewQuestions);
router.post('/interview/evaluate', aiLimiter, interviewEvaluationRules, validate, aiController.evaluateAnswer);

module.exports = router;
