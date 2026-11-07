const crypto = require('crypto');
const HRSession = require('../models/HRSession');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const hrCoach = require('../src/ai/hrCoach');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

class HRService {
  /**
   * Helper to verify session ownership across multiple identity formats (ObjectId, Supabase UUID).
   */
  checkOwnership(sessionUserId, userContext) {
    if (!sessionUserId || !userContext) return false;
    const sessionStr = sessionUserId.toString();
    const candidateIds = [
      userContext.mongoId?.toString(),
      userContext._id?.toString(),
      userContext.id?.toString(),
      userContext.uuid?.toString(),
    ].filter(Boolean);

    return candidateIds.includes(sessionStr);
  }

  /**
   * Extracts primary user storage ID for MongoDB session creation.
   */
  resolveUserId(userContext) {
    return userContext.mongoId || userContext._id || userContext.uuid || userContext.id;
  }

  /**
   * Helper to retrieve a session by UUID sessionId or MongoDB _id, validating ID presence.
   */
  async findSessionById(sessionId) {
    if (!sessionId || sessionId === 'undefined' || sessionId === 'null') {
      throw ApiError.badRequest('Valid session ID is required');
    }
    const isObjectId = typeof sessionId === 'string' && /^[0-9a-fA-F]{24}$/.test(sessionId);
    return HRSession.findOne({
      $or: [
        { sessionId },
        ...(isObjectId ? [{ _id: sessionId }] : []),
      ],
    });
  }

  /**
   * Create a dynamic HR practice session with AI-generated STAR questions.
   */
  async createSession(userContext, {
    role = 'Software Engineer',
    difficulty = 'beginner',
    category = 'comprehensive',
    useResume = false,
    questionCount = 4,
  }) {
    const userId = this.resolveUserId(userContext);
    const sessionId = crypto.randomUUID();

    // 1. Optionally fetch candidate profile from latest resume analysis
    let candidateProfile = null;
    if (useResume) {
      try {
        const userIdentifiers = [
          userContext.uuid,
          userContext.id,
          userContext.mongoId?.toString(),
          userContext._id?.toString(),
        ].filter(Boolean);

        const latestResume = await ResumeAnalysis.findOne({
          userId: { $in: userIdentifiers },
        }).sort({ createdAt: -1 });

        if (latestResume) {
          candidateProfile = {
            skills: [
              ...(latestResume.skills?.technical || []),
              ...(latestResume.skills?.soft || []),
            ],
            summary: latestResume.summary || latestResume.targetRole,
          };
        }
      } catch (err) {
        logger.warn(`Could not load resume profile for HR session: ${err.message}`);
      }
    }

    // 2. Dynamically generate STAR-focused behavioral questions
    const dynamicQuestions = await hrCoach.generateDynamicQuestions({
      role,
      difficulty,
      category,
      candidateProfile,
      questionCount: Math.max(2, Math.min(6, Number(questionCount) || 4)),
    });

    const session = await HRSession.create({
      userId,
      sessionId,
      role,
      difficulty,
      category,
      questions: dynamicQuestions,
      status: 'pending',
      currentQuestionIndex: 0,
      isAwaitingFollowUp: false,
      transcript: [
        {
          speaker: 'system',
          text: `AI HR Interview simulator initialized for ${role} (${difficulty} level). Questions are structured on the STAR method. Answer thoughtfully with real experiences.`,
          timestamp: new Date(),
        },
      ],
    });

    logger.info(`Dynamic HR session created [${sessionId}] for user [${userId}] with ${dynamicQuestions.length} STAR questions`);

    return {
      sessionId: session.sessionId,
      role: session.role,
      difficulty: session.difficulty,
      category: session.category,
      totalQuestions: dynamicQuestions.length,
      currentQuestion: {
        questionNumber: dynamicQuestions[0].questionNumber,
        questionText: dynamicQuestions[0].questionText,
        category: dynamicQuestions[0].category,
        starFocus: dynamicQuestions[0].starFocus,
        expectedTopics: dynamicQuestions[0].expectedTopics,
      },
    };
  }

  /**
   * Start an existing HR session.
   */
  async startSession(userContext, sessionId) {
    const session = await this.findSessionById(sessionId);
    if (!session) throw ApiError.notFound('HR session not found');
    if (!this.checkOwnership(session.userId, userContext)) throw ApiError.forbidden('Access denied');
    if (session.status === 'completed') throw ApiError.badRequest('Session is already completed');

    session.status = 'in_progress';

    const currentQuestion = session.questions[session.currentQuestionIndex];
    if (currentQuestion) {
      session.transcript.push({
        speaker: 'interviewer',
        text: currentQuestion.questionText,
        timestamp: new Date(),
        metadata: {
          questionNumber: currentQuestion.questionNumber,
          isFollowUp: false,
        },
      });
    }

    await session.save();

    return {
      sessionId: session.sessionId,
      currentQuestion: {
        questionNumber: currentQuestion.questionNumber,
        questionText: currentQuestion.questionText,
        category: currentQuestion.category,
        starFocus: currentQuestion.starFocus,
        expectedTopics: currentQuestion.expectedTopics,
      },
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      isAwaitingFollowUp: false,
    };
  }

  /**
   * Submit an answer with real-time STAR evaluation and adaptive follow-up handling.
   */
  async submitAnswer(userContext, sessionId, { answerText, inputMethod = 'text' }) {
    const session = await this.findSessionById(sessionId);
    if (!session) throw ApiError.notFound('HR session not found');
    if (!this.checkOwnership(session.userId, userContext)) throw ApiError.forbidden('Access denied');
    if (session.status !== 'in_progress') throw ApiError.badRequest('Session is not active');

    const currentQuestion = session.questions[session.currentQuestionIndex];
    if (!currentQuestion) throw ApiError.badRequest('No active question in this session');

    // Case A: Candidate is responding to an Adaptive Follow-Up Question
    if (session.isAwaitingFollowUp && session.activeFollowUpQuestion) {
      const followUpText = session.activeFollowUpQuestion;

      const evaluation = await hrCoach.evaluateAnswerSTAR({
        questionText: followUpText,
        answerText,
        category: currentQuestion.category,
        expectedTopics: currentQuestion.expectedTopics,
        idealAnswer: currentQuestion.idealAnswer,
        isFollowUp: true,
        followUpCount: 1,
      });

      // Record candidate follow-up answer in transcript
      session.transcript.push({
        speaker: 'candidate',
        text: answerText,
        timestamp: new Date(),
        metadata: {
          inputMethod,
          isFollowUp: true,
          questionNumber: currentQuestion.questionNumber,
          evaluation,
        },
      });

      // Clear follow-up state and increment counter
      session.isAwaitingFollowUp = false;
      session.activeFollowUpQuestion = null;
      currentQuestion.followUpCount = (currentQuestion.followUpCount || 0) + 1;

      // Move to next core question
      session.currentQuestionIndex += 1;
      const isComplete = session.currentQuestionIndex >= session.questions.length;
      let nextQuestion = null;

      if (!isComplete) {
        const upcoming = session.questions[session.currentQuestionIndex];
        session.transcript.push({
          speaker: 'interviewer',
          text: upcoming.questionText,
          timestamp: new Date(),
          metadata: {
            questionNumber: upcoming.questionNumber,
            isFollowUp: false,
          },
        });
        nextQuestion = {
          questionNumber: upcoming.questionNumber,
          questionText: upcoming.questionText,
          category: upcoming.category,
          starFocus: upcoming.starFocus,
          isFollowUp: false,
        };
      }

      await session.save();

      return {
        evaluation,
        isFollowUpResponse: true,
        needsFollowUp: false,
        followUpQuestion: null,
        questionNumber: currentQuestion.questionNumber,
        currentQuestionIndex: session.currentQuestionIndex,
        totalQuestions: session.questions.length,
        isComplete,
        nextQuestion,
      };
    }

    // Case B: Candidate is answering a Primary Core Question
    const evaluation = await hrCoach.evaluateAnswerSTAR({
      questionText: currentQuestion.questionText,
      answerText,
      category: currentQuestion.category,
      expectedTopics: currentQuestion.expectedTopics,
      idealAnswer: currentQuestion.idealAnswer,
      isFollowUp: false,
      followUpCount: currentQuestion.followUpCount || 0,
    });

    session.transcript.push({
      speaker: 'candidate',
      text: answerText,
      timestamp: new Date(),
      metadata: {
        inputMethod,
        isFollowUp: false,
        questionNumber: currentQuestion.questionNumber,
        evaluation,
      },
    });

    // Check if adaptive follow-up is triggered
    if (evaluation.needsFollowUp && evaluation.followUpQuestion && (currentQuestion.followUpCount || 0) === 0) {
      session.isAwaitingFollowUp = true;
      session.activeFollowUpQuestion = evaluation.followUpQuestion;

      session.transcript.push({
        speaker: 'interviewer',
        text: evaluation.followUpQuestion,
        timestamp: new Date(),
        metadata: {
          questionNumber: currentQuestion.questionNumber,
          isFollowUp: true,
        },
      });

      await session.save();

      return {
        evaluation,
        isFollowUpResponse: false,
        needsFollowUp: true,
        followUpQuestion: evaluation.followUpQuestion,
        questionNumber: currentQuestion.questionNumber,
        currentQuestionIndex: session.currentQuestionIndex,
        totalQuestions: session.questions.length,
        isComplete: false,
        nextQuestion: {
          questionNumber: currentQuestion.questionNumber,
          questionText: evaluation.followUpQuestion,
          category: currentQuestion.category,
          isFollowUp: true,
        },
      };
    }

    // No follow up required; advance to next core question
    session.currentQuestionIndex += 1;
    const isComplete = session.currentQuestionIndex >= session.questions.length;
    let nextQuestion = null;

    if (!isComplete) {
      const upcoming = session.questions[session.currentQuestionIndex];
      session.transcript.push({
        speaker: 'interviewer',
        text: upcoming.questionText,
        timestamp: new Date(),
        metadata: {
          questionNumber: upcoming.questionNumber,
          isFollowUp: false,
        },
      });
      nextQuestion = {
        questionNumber: upcoming.questionNumber,
        questionText: upcoming.questionText,
        category: upcoming.category,
        starFocus: upcoming.starFocus,
        isFollowUp: false,
      };
    }

    await session.save();

    return {
      evaluation,
      isFollowUpResponse: false,
      needsFollowUp: false,
      followUpQuestion: null,
      questionNumber: currentQuestion.questionNumber,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      isComplete,
      nextQuestion,
    };
  }

  /**
   * Finalize the HR session and synthesize the full behavioral scorecard.
   */
  async completeSession(userContext, sessionId) {
    const session = await this.findSessionById(sessionId);
    if (!session) throw ApiError.notFound('HR session not found');
    if (!this.checkOwnership(session.userId, userContext)) throw ApiError.forbidden('Access denied');

    if (session.status === 'completed' && session.summary) {
      return {
        sessionId: session.sessionId,
        status: session.status,
        summary: session.summary,
      };
    }

    const candidateEntries = session.transcript.filter(
      (entry) => entry.speaker === 'candidate' && entry.metadata?.evaluation
    );

    if (candidateEntries.length === 0) {
      throw ApiError.badRequest('No candidate responses recorded in this session to evaluate');
    }

    const evaluations = candidateEntries.map((e) => e.metadata.evaluation);

    // Synthesize final behavioral scorecard using hrCoach
    const scorecard = await hrCoach.synthesizeFinalScorecard({
      role: session.role,
      difficulty: session.difficulty,
      questions: session.questions,
      evaluations,
    });

    session.status = 'completed';
    session.summary = scorecard;
    session.isAwaitingFollowUp = false;
    session.activeFollowUpQuestion = null;

    // Calculate and persist session duration from transcript timestamps
    if (Array.isArray(session.transcript) && session.transcript.length >= 2) {
      const firstTime = new Date(session.transcript[0].timestamp || session.createdAt).getTime();
      const lastTime = new Date(session.transcript[session.transcript.length - 1].timestamp || Date.now()).getTime();
      const diffSec = Math.round((lastTime - firstTime) / 1000);
      session.duration = diffSec > 10 && diffSec < 7200 ? diffSec : (session.questions?.length || 3) * 120;
    } else {
      session.duration = (session.questions?.length || 3) * 120;
    }

    await session.save();

    logger.info(`HR session [${sessionId}] completed with score ${scorecard.overallScore}/100`);

    return {
      sessionId: session.sessionId,
      status: session.status,
      role: session.role,
      difficulty: session.difficulty,
      category: session.category,
      summary: scorecard,
    };
  }

  /**
   * Retrieve full session details by ID.
   */
  async getSession(userContext, sessionId) {
    const session = await this.findSessionById(sessionId);
    if (!session) throw ApiError.notFound('HR session not found');
    if (!this.checkOwnership(session.userId, userContext)) throw ApiError.forbidden('Access denied');
    const sessionObj = session.toObject ? session.toObject() : session;
    return {
      ...sessionObj,
      sessionId: sessionObj.sessionId,
      id: sessionObj.sessionId || sessionObj._id?.toString(),
    };
  }

  /**
   * List recent HR practice sessions for candidate history.
   */
  async getUserSessions(userContext, { limit = 10 } = {}) {
    const userIdentifiers = [
      userContext.mongoId,
      userContext._id,
      userContext.uuid,
      userContext.id,
    ].filter(Boolean);

    const sessions = await HRSession.find({
      userId: { $in: userIdentifiers },
    })
      .sort({ createdAt: -1 })
      .limit(Math.min(50, Number(limit) || 10))
      .select('sessionId _id role difficulty category status summary createdAt updatedAt');

    return sessions.map((s) => ({
      id: s.sessionId || s._id?.toString(),
      sessionId: s.sessionId || s._id?.toString(),
      _id: s._id?.toString(),
      role: s.role,
      difficulty: s.difficulty,
      category: s.category,
      status: s.status,
      summary: s.summary,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
  }
}

module.exports = new HRService();
