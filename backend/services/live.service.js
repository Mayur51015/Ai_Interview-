const crypto = require('crypto');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const aiService = require('./ai.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { INTERVIEW_STATUS } = require('../utils/constants');

class LiveInterviewService {
  async createSession(userId, { category, role, difficulty = 'beginner', totalQuestions = 5 }) {
    const activeSession = await LiveInterviewSession.findOne({
      userId,
      status: { $in: [INTERVIEW_STATUS.PENDING, INTERVIEW_STATUS.IN_PROGRESS] },
    });

    if (activeSession) {
      throw ApiError.conflict('You already have an active live interview session.');
    }

    const questions = await aiService.generateInterviewQuestions({
      category,
      role,
      difficulty,
      count: totalQuestions,
    });

    const numberedQuestions = questions.map((question, index) => ({
      questionNumber: index + 1,
      questionText: question.questionText,
      expectedTopics: question.expectedTopics || [],
      idealAnswer: question.idealAnswer || '',
      difficulty: question.difficulty || difficulty,
    }));

    const roomId = crypto.randomUUID();

    const session = await LiveInterviewSession.create({
      userId,
      roomId,
      category,
      role,
      difficulty,
      totalQuestions,
      questions: numberedQuestions,
      transcript: [
        {
          speaker: 'system',
          text: 'Live interview session has been created. When you start the session, the AI interviewer will begin asking questions.',
          timestamp: new Date(),
        },
      ],
      status: INTERVIEW_STATUS.PENDING,
      currentQuestionIndex: 0,
    });

    logger.info(`Live interview room created: ${roomId} for user ${userId}`);

    return {
      session: {
        roomId: session.roomId,
        category: session.category,
        role: session.role,
        difficulty: session.difficulty,
        totalQuestions: session.totalQuestions,
        status: session.status,
      },
    };
  }

  async startSession(userId, roomId) {
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this session');
    }
    if (session.status !== INTERVIEW_STATUS.PENDING) {
      throw ApiError.badRequest('Session is already started or completed');
    }

    session.status = INTERVIEW_STATUS.IN_PROGRESS;
    session.startedAt = new Date();

    const firstQuestion = session.questions[0];
    if (!firstQuestion) {
      throw ApiError.badRequest('No questions were generated for this live session.');
    }

    session.transcript.push({
      speaker: 'interviewer',
      text: firstQuestion.questionText,
      timestamp: new Date(),
      metadata: {
        questionNumber: firstQuestion.questionNumber,
        inputMethod: 'voice',
      },
    });

    await session.save();

    logger.info(`Live interview started: ${roomId}`);

    return {
      roomId: session.roomId,
      category: session.category,
      role: session.role,
      difficulty: session.difficulty,
      totalQuestions: session.totalQuestions,
      currentQuestion: {
        questionNumber: firstQuestion.questionNumber,
        questionText: firstQuestion.questionText,
        totalQuestions: session.totalQuestions,
      },
    };
  }

  async submitResponse(userId, roomId, { answerText, inputMethod = 'voice' }) {
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this session');
    }
    if (session.status !== INTERVIEW_STATUS.IN_PROGRESS) {
      throw ApiError.badRequest('Session is not active');
    }

    const currentIndex = session.currentQuestionIndex;
    const currentQuestion = session.questions[currentIndex];
    if (!currentQuestion) {
      throw ApiError.badRequest('All questions have already been answered or the session has no active question');
    }

    const evaluation = await aiService.evaluateAnswer({
      questionText: currentQuestion.questionText,
      answerText,
      expectedTopics: currentQuestion.expectedTopics,
      category: session.category,
      idealAnswer: currentQuestion.idealAnswer,
    });

    session.transcript.push({
      speaker: 'candidate',
      text: answerText,
      timestamp: new Date(),
      metadata: {
        questionNumber: currentQuestion.questionNumber,
        inputMethod,
        evaluation,
      },
    });

    session.currentQuestionIndex += 1;

    const isLastQuestion = session.currentQuestionIndex >= session.questions.length;
    let nextQuestion = null;

    if (!isLastQuestion) {
      const upcomingQuestion = session.questions[session.currentQuestionIndex];
      session.transcript.push({
        speaker: 'interviewer',
        text: upcomingQuestion.questionText,
        timestamp: new Date(),
        metadata: {
          questionNumber: upcomingQuestion.questionNumber,
          inputMethod: 'voice',
        },
      });
      nextQuestion = {
        questionNumber: upcomingQuestion.questionNumber,
        questionText: upcomingQuestion.questionText,
        totalQuestions: session.totalQuestions,
      };
    }

    await session.save();

    logger.info(`Live response saved for room ${roomId}, Q${currentQuestion.questionNumber}`);

    return {
      evaluation,
      questionNumber: currentQuestion.questionNumber,
      totalQuestions: session.totalQuestions,
      isLastQuestion,
      nextQuestion,
    };
  }

  async completeSession(userId, roomId) {
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this session');
    }
    if (session.status !== INTERVIEW_STATUS.IN_PROGRESS) {
      throw ApiError.badRequest('Session must be active to complete it');
    }

    const evaluations = session.transcript
      .filter((item) => item.speaker === 'candidate' && item.metadata?.evaluation)
      .map((item) => item.metadata.evaluation);

    if (evaluations.length === 0) {
      throw ApiError.badRequest('No candidate answers have been recorded yet.');
    }

    const scores = {
      overall: this._average(evaluations.map((evalItem) => evalItem.score)),
      relevance: this._average(evaluations.map((evalItem) => evalItem.relevance)),
      clarity: this._average(evaluations.map((evalItem) => evalItem.clarity)),
      completeness: this._average(evaluations.map((evalItem) => evalItem.completeness)),
    };

    const questionSummaries = evaluations.map((evaluation, index) => ({
      questionNumber: index + 1,
      score: evaluation.score,
      feedback: evaluation.feedback,
      strengths: evaluation.keyTopicsCovered || [],
      improvements: evaluation.suggestions || [],
    }));

    const analysis = await aiService.generateOverallAnalysis({
      category: session.category,
      role: session.role,
      difficulty: session.difficulty,
      questionSummaries,
    });

    session.status = INTERVIEW_STATUS.COMPLETED;
    session.completedAt = new Date();
    session.mediaMetadata.duration = Math.round((session.completedAt - session.startedAt) / 1000);
    session.evaluation = {
      score: scores.overall,
      confidence: Math.round((scores.relevance + scores.clarity + scores.completeness) / 3),
      feedback: analysis.overallFeedback || 'Your live interview has been completed successfully.',
    };

    await session.save();

    logger.info(`Live interview completed: ${roomId}`);

    return {
      roomId: session.roomId,
      status: session.status,
      scores,
      strengths: analysis.strengths || [],
      weaknesses: analysis.weaknesses || [],
      recommendations: analysis.recommendations || [],
      overallFeedback: analysis.overallFeedback || '',
    };
  }

  async cancelSession(userId, roomId) {
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this session');
    }
    if (session.status === INTERVIEW_STATUS.COMPLETED) {
      throw ApiError.badRequest('Cannot cancel a completed session');
    }

    session.status = INTERVIEW_STATUS.CANCELLED;
    session.completedAt = new Date();
    await session.save();

    logger.info(`Live interview cancelled: ${roomId}`);

    return { message: 'Live interview session cancelled successfully' };
  }

  async getSession(userId, roomId) {
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this session');
    }

    return {
      roomId: session.roomId,
      category: session.category,
      role: session.role,
      difficulty: session.difficulty,
      totalQuestions: session.totalQuestions,
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      transcript: session.transcript,
      evaluation: session.evaluation,
    };
  }

  _average(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    return Math.round((values.reduce((sum, value) => sum + (value || 0), 0) / values.length) * 10) / 10;
  }
}

module.exports = new LiveInterviewService();
