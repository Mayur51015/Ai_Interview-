const questionGenerator = require('../src/ai/questionGenerator');
const answerEvaluator = require('../src/ai/answerEvaluator');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const chatbotEngine = require('../src/ai/chatbotEngine');
const roadmapGenerator = require('../src/ai/roadmapGenerator');
const adaptiveEngine = require('../src/ai/adaptiveEngine');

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

  async generateInterviewQuestions({ category, role, difficulty, totalQuestions, count = 5 }) {
    const finalCount = count || totalQuestions || 5;
    return questionGenerator.generateInterviewQuestions({ category, role, difficulty, count: finalCount });
  }

  async evaluateAnswer({ questionText, answerText, expectedTopics = [], category, idealAnswer = '', rubricType = null }) {
    return answerEvaluator.evaluateAnswer({ questionText, answerText, expectedTopics, category, idealAnswer, rubricType });
  }

  shouldGenerateFollowUp({ interview, currentQuestion, evaluation, candidateAnswer }) {
    return adaptiveEngine.shouldGenerateFollowUp({ interview, currentQuestion, evaluation, candidateAnswer });
  }

  async generateFollowUpQuestion(params) {
    return adaptiveEngine.generateFollowUpQuestion(params);
  }

  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    return answerEvaluator.generateOverallAnalysis({ category, role, difficulty, questionSummaries });
  }
}

module.exports = new AIService();
