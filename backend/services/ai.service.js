const questionGenerator = require('../src/ai/questionGenerator');
const interviewQuestionGenerationService = require('./interviewQuestionGeneration.service');
const interviewConfigurationService = require('./interviewConfiguration.service');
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

  async generateInterviewQuestions({ category, role, difficulty, totalQuestions, count = 5, userId = null }) {
    const finalCount = count || totalQuestions || 5;
    let candidateProfile = null;
    if (userId) {
      try {
        candidateProfile = await interviewConfigurationService.getCandidateProfile(userId);
      } catch {
        candidateProfile = null;
      }
    }
    return questionGenerator.generateInterviewQuestions({
      category,
      role,
      difficulty,
      count: finalCount,
      totalQuestions: finalCount,
      candidateProfile,
    });
  }

  async generateRoleAwareInterviewQuestions({ validatedConfig = null, candidateProfile = null, requestParams = {} } = {}) {
    return interviewQuestionGenerationService.generateQuestionsForInterview({
      validatedConfig,
      candidateProfile,
      requestParams,
    });
  }

  async evaluateAnswer({
    questionText,
    answerText,
    expectedTopics = [],
    expectedAnswerSignals = [],
    category = 'General',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    role = 'Professional',
    interviewType = null,
    competency = '',
    questionType = 'AUDIO_VIDEO_TEXT',
    idealAnswer = '',
    rubricType = null,
    questionId = null,
    difficulty = 'beginner',
  }) {
    return answerEvaluator.evaluateAnswer({
      questionText,
      answerText,
      expectedTopics,
      expectedAnswerSignals,
      category,
      careerTrack,
      experienceLevel,
      role,
      interviewType,
      competency,
      questionType,
      idealAnswer,
      rubricType,
      questionId,
      difficulty,
    });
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
