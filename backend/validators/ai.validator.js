const { body } = require('express-validator');

const doubtRules = [
  body('question').trim().notEmpty().withMessage('Question is required'),
  body('context').optional().trim(),
];

const roadmapRules = [
  body('desiredRole').trim().notEmpty().withMessage('Desired role is required'),
  body('currentSkills').optional().isArray().withMessage('Current skills must be an array'),
  body('focusAreas').optional().isArray().withMessage('Focus areas must be an array'),
];

const resumeAnalyzeRules = [
  body('resumeText').trim().notEmpty().withMessage('Resume text is required'),
  body('targetRole').trim().notEmpty().withMessage('Target role is required'),
];

const interviewQuestionRules = [
  body('category').trim().notEmpty().withMessage('Category is required'),
  body('role').trim().notEmpty().withMessage('Role is required'),
  body('difficulty').trim().notEmpty().withMessage('Difficulty is required'),
  body('totalQuestions')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('totalQuestions must be an integer between 1 and 20'),
];

const interviewEvaluationRules = [
  body('questionText').trim().notEmpty().withMessage('Question text is required'),
  body('answerText').trim().notEmpty().withMessage('Answer text is required'),
  body('expectedTopics').optional().isArray().withMessage('Expected topics must be an array'),
  body('category').trim().notEmpty().withMessage('Category is required'),
];

module.exports = {
  doubtRules,
  roadmapRules,
  resumeAnalyzeRules,
  interviewQuestionRules,
  interviewEvaluationRules,
};
