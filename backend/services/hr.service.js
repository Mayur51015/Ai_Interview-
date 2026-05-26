const crypto = require('crypto');
const HRSession = require('../models/HRSession');
const aiService = require('./ai.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const HR_QUESTION_BANK = [
  {
    questionText: 'Tell me about yourself and why you are excited about this role.',
    expectedTopics: ['background', 'motivation', 'career goals'],
    category: 'Tell me about yourself',
  },
  {
    questionText: 'Why should we hire you for this position?',
    expectedTopics: ['strengths', 'fit', 'value'],
    category: 'Why should we hire you',
  },
  {
    questionText: 'Describe a time you resolved a conflict with a teammate.',
    expectedTopics: ['conflict resolution', 'communication', 'collaboration'],
    category: 'Conflict resolution',
  },
  {
    questionText: 'Tell me about a leadership experience where you guided a team.',
    expectedTopics: ['leadership', 'decision making', 'ownership'],
    category: 'Leadership',
  },
  {
    questionText: 'How do you work effectively with team members from different backgrounds?',
    expectedTopics: ['teamwork', 'empathy', 'adaptability'],
    category: 'Teamwork',
  },
  {
    questionText: 'Where do you see yourself in the next two years?',
    expectedTopics: ['career goals', 'growth', 'planning'],
    category: 'Career goals',
  },
];

class HRService {
  async createSession(userId, { role, difficulty = 'beginner' }) {
    const sessionId = crypto.randomUUID();
    const questions = HR_QUESTION_BANK.map((question, index) => ({
      questionNumber: index + 1,
      questionText: question.questionText,
      expectedTopics: question.expectedTopics,
      category: question.category,
    }));

    const session = await HRSession.create({
      userId,
      sessionId,
      role,
      difficulty,
      questions,
      status: 'pending',
      currentQuestionIndex: 0,
      transcript: [
        {
          speaker: 'system',
          text: 'The AI HR round simulator is ready. Answer naturally and use the STAR method when appropriate.',
          timestamp: new Date(),
        },
      ],
    });

    logger.info(`HR session created for user ${userId}: ${sessionId}`);

    return {
      sessionId: session.sessionId,
      role: session.role,
      difficulty: session.difficulty,
      totalQuestions: questions.length,
      currentQuestion: {
        questionNumber: questions[0].questionNumber,
        questionText: questions[0].questionText,
      },
    };
  }

  async startSession(userId, sessionId) {
    const session = await HRSession.findOne({ sessionId });
    if (!session) throw ApiError.notFound('HR session not found');
    if (session.userId.toString() !== userId) throw ApiError.forbidden('Access denied');
    if (session.status !== 'pending') throw ApiError.badRequest('Session already started or completed');

    session.status = 'in_progress';
    await session.save();

    const currentQuestion = session.questions[session.currentQuestionIndex];
    return {
      sessionId: session.sessionId,
      currentQuestion: {
        questionNumber: currentQuestion.questionNumber,
        questionText: currentQuestion.questionText,
      },
      totalQuestions: session.questions.length,
    };
  }

  async submitAnswer(userId, sessionId, { answerText, inputMethod = 'text' }) {
    const session = await HRSession.findOne({ sessionId });
    if (!session) throw ApiError.notFound('HR session not found');
    if (session.userId.toString() !== userId) throw ApiError.forbidden('Access denied');
    if (session.status !== 'in_progress') throw ApiError.badRequest('Session is not active');

    const currentQuestion = session.questions[session.currentQuestionIndex];
    if (!currentQuestion) throw ApiError.badRequest('No active question available');

    const evaluation = await aiService.evaluateAnswer({
      questionText: currentQuestion.questionText,
      answerText,
      expectedTopics: currentQuestion.expectedTopics,
      category: 'Human Resources',
      idealAnswer: '',
    });

    session.transcript.push({
      speaker: 'candidate',
      text: answerText,
      timestamp: new Date(),
      metadata: {
        inputMethod,
        evaluation,
      },
    });

    session.currentQuestionIndex += 1;

    let nextQuestion = null;
    let isComplete = session.currentQuestionIndex >= session.questions.length;

    if (!isComplete) {
      const upcoming = session.questions[session.currentQuestionIndex];
      session.transcript.push({
        speaker: 'interviewer',
        text: upcoming.questionText,
        timestamp: new Date(),
      });
      nextQuestion = {
        questionNumber: upcoming.questionNumber,
        questionText: upcoming.questionText,
      };
    }

    await session.save();

    return {
      evaluation,
      questionNumber: currentQuestion.questionNumber,
      totalQuestions: session.questions.length,
      isComplete,
      nextQuestion,
    };
  }

  async completeSession(userId, sessionId) {
    const session = await HRSession.findOne({ sessionId });
    if (!session) throw ApiError.notFound('HR session not found');
    if (session.userId.toString() !== userId) throw ApiError.forbidden('Access denied');
    if (session.status !== 'in_progress') throw ApiError.badRequest('Session must be active to complete');

    const evaluations = session.transcript
      .filter((entry) => entry.speaker === 'candidate' && entry.metadata?.evaluation)
      .map((entry) => entry.metadata.evaluation);

    if (!evaluations.length) throw ApiError.badRequest('No candidate responses recorded');

    const averageScore = this.average(evaluations.map((item) => item.score));
    const averageClarity = this.average(evaluations.map((item) => item.clarity));
    const averageRelevance = this.average(evaluations.map((item) => item.relevance));
    const averageCompleteness = this.average(evaluations.map((item) => item.completeness));

    const strengths = [];
    const weaknesses = [];

    evaluations.forEach((item) => {
      if (item.score >= 8) strengths.push(item.feedback);
      if (item.score <= 5) weaknesses.push(item.feedback);
    });

    const recommendations = [
      'Use the STAR method to structure behavioral answers clearly.',
      'Practice speaking with specific examples that highlight teamwork and leadership.',
      'Keep your responses concise and directly aligned to the question asked.',
    ];

    session.status = 'completed';
    session.summary = {
      strengths: strengths.slice(0, 3),
      weaknesses: weaknesses.slice(0, 3),
      recommendations,
      overallScore: averageScore,
    };

    await session.save();

    return {
      sessionId: session.sessionId,
      overallScore: averageScore,
      clarityScore: averageClarity,
      relevanceScore: averageRelevance,
      completenessScore: averageCompleteness,
      strengths: session.summary.strengths,
      weaknesses: session.summary.weaknesses,
      recommendations: session.summary.recommendations,
    };
  }

  async getSession(userId, sessionId) {
    const session = await HRSession.findOne({ sessionId });
    if (!session) throw ApiError.notFound('HR session not found');
    if (session.userId.toString() !== userId) throw ApiError.forbidden('Access denied');
    return session;
  }

  average(nums) {
    if (!Array.isArray(nums) || nums.length === 0) return 0;
    return Math.round((nums.reduce((sum, value) => sum + (value || 0), 0) / nums.length) * 10) / 10;
  }
}

module.exports = new HRService();
