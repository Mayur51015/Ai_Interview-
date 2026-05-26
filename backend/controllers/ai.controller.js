const aiService = require('../services/ai.service');
const ApiResponse = require('../utils/apiResponse');

class AIController {
  async solveDoubt(req, res, next) {
    try {
      const { question, context } = req.body;
      const result = await aiService.solveDoubt({ question, context, userId: req.user._id });
      return ApiResponse.success(res, 200, 'Doubt solved successfully', { result });
    } catch (error) {
      next(error);
    }
  }

  async generateRoadmap(req, res, next) {
    try {
      const { desiredRole, currentSkills, focusAreas } = req.body;
      const roadmap = await aiService.generateRoadmap({ desiredRole, currentSkills, focusAreas, userId: req.user._id });
      return ApiResponse.success(res, 200, 'Career roadmap generated', { roadmap });
    } catch (error) {
      next(error);
    }
  }

  async analyzeResume(req, res, next) {
    try {
      const { resumeText, targetRole } = req.body;
      const analysis = await aiService.analyzeResume({ resumeText, targetRole, userId: req.user._id });
      return ApiResponse.success(res, 200, 'Resume analyzed successfully', { analysis });
    } catch (error) {
      next(error);
    }
  }

  async generateInterviewQuestions(req, res, next) {
    try {
      const { category, role, difficulty, totalQuestions } = req.body;
      const questions = await aiService.generateInterviewQuestions({ category, role, difficulty, totalQuestions, userId: req.user._id });
      return ApiResponse.success(res, 200, 'Interview questions generated', { questions });
    } catch (error) {
      next(error);
    }
  }

  async evaluateAnswer(req, res, next) {
    try {
      const { questionText, answerText, expectedTopics, category } = req.body;
      const evaluation = await aiService.evaluateAnswer({ questionText, answerText, expectedTopics, category, userId: req.user._id });
      return ApiResponse.success(res, 200, 'Answer evaluated successfully', { evaluation });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AIController();
