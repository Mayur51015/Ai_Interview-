const questionGenerator = require('../src/ai/questionGenerator');
const answerEvaluator = require('../src/ai/answerEvaluator');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const chatbotEngine = require('../src/ai/chatbotEngine');
const roadmapGenerator = require('../src/ai/roadmapGenerator');

/**
 * AI Service — consolidates Gemini-backed AI functionality.
 * Controllers remain thin and delegate all Gemini orchestration here.
 */
class AIService {
  async solveDoubt({ question, context }) {
    return chatbotEngine.solveDoubt({ question, context });
  }

  async generateRoadmap({ desiredRole, currentSkills = [], focusAreas = [] }) {
    return roadmapGenerator.createRoadmap({ desiredRole, currentSkills, focusAreas });
  }

  async analyzeResume({ resumeText, targetRole }) {
    return resumeAnalyzer.analyzeResume({ resumeText, targetRole });
  }

  async generateInterviewQuestions({ category, role, difficulty, totalQuestions = 5 }) {
    return questionGenerator.generateInterviewQuestions({ category, role, difficulty, count: totalQuestions });
  }

  async evaluateAnswer({ questionText, answerText, expectedTopics = [], category, idealAnswer = '' }) {
    return answerEvaluator.evaluateAnswer({ questionText, answerText, expectedTopics, category, idealAnswer });
  }

  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    return answerEvaluator.generateOverallAnalysis({ category, role, difficulty, questionSummaries });
  }
}

module.exports = new AIService();
