const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const aiService = require('./ai.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { INTERVIEW_STATUS, PAGINATION } = require('../utils/constants');

/**
 * Interview Service — manages the full interview lifecycle.
 *
 * Flow: start → answer (repeated) → complete → report generated
 *
 * Also handles listing, fetching, cancellation, and report retrieval.
 */
class InterviewService {
  constructor() {
    this.inFlightStarts = new Set();
  }

  /**
   * Start a new interview session.
   * Generates questions via Gemini AI and creates the Interview document.
   *
   * @param {string} userId
   * @param {object} data - { category, role, difficulty, totalQuestions }
   * @returns {object} - Interview document with generated questions
   */
  async startInterview(userId, { category, role, difficulty = 'beginner', totalQuestions = 5 }) {
    const userKey = userId.toString();
    if (this.inFlightStarts.has(userKey)) {
      throw ApiError.conflict('An interview generation is already in progress for your account. Please wait.');
    }
    this.inFlightStarts.add(userKey);

    try {
      // Check if user has an in-progress interview
      const activeInterview = await Interview.findOne({
        userId,
        status: INTERVIEW_STATUS.IN_PROGRESS,
      });

      if (activeInterview) {
        // If active interview has 0 questions (corrupted), auto-cancel it safely
        if (!Array.isArray(activeInterview.questions) || activeInterview.questions.length === 0) {
          activeInterview.status = INTERVIEW_STATUS.CANCELLED;
          await activeInterview.save();
          logger.warn(`Auto-cancelled corrupted active interview ${activeInterview._id} for user ${userId}`);
        } else {
          throw ApiError.conflict(
            'You already have an active interview. Complete or cancel it before starting a new one.'
          );
        }
      }

      const normalizedDifficulty = (difficulty || 'beginner').toLowerCase().trim();

      // Generate questions via Gemini AI
      const questions = await aiService.generateInterviewQuestions({
        category,
        role,
        difficulty: normalizedDifficulty,
        count: totalQuestions,
      });

      if (!Array.isArray(questions) || questions.length === 0) {
        throw ApiError.internal('Failed to generate interview questions. Please try again.');
      }

      // Number the questions & include idealAnswer and validated difficulty
      const numberedQuestions = questions.map((q, index) => ({
        questionNumber: index + 1,
        questionText: q.questionText,
        expectedTopics: q.expectedTopics || [],
        idealAnswer: q.idealAnswer || '',
        difficulty: (q.difficulty || normalizedDifficulty || 'beginner').toLowerCase(),
      }));

      // Create interview document
      const interview = await Interview.create({
        userId,
        category,
        role,
        difficulty: normalizedDifficulty,
        totalQuestions: numberedQuestions.length,
        questions: numberedQuestions,
        status: INTERVIEW_STATUS.IN_PROGRESS,
        startedAt: new Date(),
        currentQuestionIndex: 0,
      });

      logger.info(`Interview started: ${interview._id} by user ${userId} [${category}/${role}/${normalizedDifficulty}]`);

      return {
        interview: {
          _id: interview._id,
          category: interview.category,
          role: interview.role,
          difficulty: interview.difficulty,
          totalQuestions: interview.totalQuestions,
          status: interview.status,
          startedAt: interview.startedAt,
          currentQuestionIndex: interview.currentQuestionIndex,
        },
        currentQuestion: {
          questionNumber: numberedQuestions[0].questionNumber,
          questionText: numberedQuestions[0].questionText,
          totalQuestions: interview.totalQuestions,
        },
      };
    } finally {
      this.inFlightStarts.delete(userKey);
    }
  }

  /**
   * Submit an answer to the current question.
   * Evaluates via Gemini AI and advances to the next question.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @param {object} data - { answerText, inputMethod }
   * @returns {object} - Evaluation result + next question (or completion signal)
   */
  async submitAnswer(userId, interviewId, { answerText, inputMethod = 'text' }) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status !== INTERVIEW_STATUS.IN_PROGRESS) {
      throw ApiError.badRequest(`Interview is ${interview.status}. Cannot submit answers.`);
    }

    const currentIndex = interview.currentQuestionIndex;
    if (currentIndex >= interview.questions.length) {
      throw ApiError.badRequest('All questions have been answered. Complete the interview.');
    }

    const currentQuestion = interview.questions[currentIndex];

    // Evaluate the answer via Gemini AI
    const evaluation = await aiService.evaluateAnswer({
      questionText: currentQuestion.questionText,
      answerText,
      expectedTopics: currentQuestion.expectedTopics,
      category: interview.category,
      idealAnswer: currentQuestion.idealAnswer,
    });

    // Store the response with follow-up metadata if applicable
    const response = await Response.create({
      interviewId: interview._id,
      userId,
      questionId: currentQuestion._id,
      questionNumber: currentQuestion.questionNumber,
      isFollowUp: Boolean(currentQuestion.isFollowUp),
      parentQuestionNumber: currentQuestion.parentQuestionNumber || null,
      questionText: currentQuestion.questionText,
      answerText,
      inputMethod,
      evaluation,
    });

    // ── ADAPTIVE FOLLOW-UP GENERATION ────────────────────────────────────
    let followUpGenerated = false;
    const followUpCheck = await aiService.shouldGenerateFollowUp({
      interview,
      currentQuestion,
      evaluation,
      candidateAnswer: answerText,
    });

    if (followUpCheck.shouldFollowUp) {
      const followUpQ = await aiService.generateFollowUpQuestion({
        interview,
        currentQuestion,
        candidateAnswer: answerText,
        evaluation,
        strategy: followUpCheck.strategy,
        targetDifficulty: followUpCheck.targetDifficulty,
        reason: followUpCheck.reason,
      });

      if (followUpQ) {
        // Insert the follow-up question immediately after current question
        interview.questions.splice(currentIndex + 1, 0, followUpQ);
        interview.totalQuestions = interview.questions.length;
        interview.followUpsGeneratedCount = (interview.followUpsGeneratedCount || 0) + 1;

        // Re-index questions sequentially
        interview.questions.forEach((q, idx) => {
          q.questionNumber = idx + 1;
        });

        followUpGenerated = true;
        logger.info(
          `Adaptive follow-up inserted for interview ${interviewId}: Q${followUpQ.questionNumber} (Strategy: ${followUpCheck.strategy})`
        );
      }
    }

    // Advance to next question
    interview.currentQuestionIndex = currentIndex + 1;
    await interview.save();

    // Determine if there are more questions
    const isLastQuestion = interview.currentQuestionIndex >= interview.questions.length;

    const result = {
      evaluation: {
        rubricType: evaluation.rubricType,
        score: evaluation.score,
        rawWeightedScore: evaluation.rawWeightedScore !== undefined ? evaluation.rawWeightedScore : evaluation.score,
        criteria: evaluation.criteria,
        supportingEvidence: evaluation.supportingEvidence,
        correctConcepts: evaluation.correctConcepts,
        missingConcepts: evaluation.missingConcepts,
        incorrectConcepts: evaluation.incorrectConcepts,
        strengths: evaluation.strengths,
        improvements: evaluation.improvements,
        suggestedReferenceAnswer: evaluation.suggestedReferenceAnswer,
        confidence: evaluation.confidence,
        confidenceLevel: evaluation.confidenceLevel,
        confidenceExplanation: evaluation.confidenceExplanation,
        evaluationLimitations: evaluation.evaluationLimitations,
        requiresHumanReview: evaluation.requiresHumanReview,
        reviewReason: evaluation.reviewReason,
        overallFeedback: evaluation.overallFeedback,
        relevance: evaluation.relevance,
        clarity: evaluation.clarity,
        completeness: evaluation.completeness,
        feedback: evaluation.feedback,
        suggestions: evaluation.suggestions,
        keyTopicsCovered: evaluation.keyTopicsCovered,
        keyTopicsMissed: evaluation.keyTopicsMissed,
      },
      questionNumber: currentQuestion.questionNumber,
      totalQuestions: interview.totalQuestions,
      isLastQuestion,
      isFollowUpGenerated: followUpGenerated,
      followUpDetails: followUpGenerated ? {
        strategy: followUpCheck.strategy,
        reason: followUpCheck.reason,
        targetDifficulty: followUpCheck.targetDifficulty,
      } : null,
    };

    // Include next question if not the last
    if (!isLastQuestion) {
      const nextQuestion = interview.questions[interview.currentQuestionIndex];
      result.nextQuestion = {
        questionNumber: nextQuestion.questionNumber,
        questionText: nextQuestion.questionText,
        totalQuestions: interview.totalQuestions,
        isFollowUp: Boolean(nextQuestion.isFollowUp),
        parentQuestionNumber: nextQuestion.parentQuestionNumber || null,
        followUpReason: nextQuestion.followUpReason || null,
        followUpType: nextQuestion.followUpType || null,
        difficulty: nextQuestion.difficulty,
      };
    }

    logger.info(
      `Answer submitted: interview ${interviewId}, Q${currentQuestion.questionNumber}, score ${evaluation.score}`
    );

    return result;
  }

  /**
   * Complete an interview and generate the report.
   * Aggregates all response evaluations, generates overall analysis,
   * creates the Report document, and updates PerformanceMetrics.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} - Generated report
   */
  async completeInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      // Return existing report
      const existingReport = await Report.findOne({ interviewId });
      if (existingReport) return existingReport;
      throw ApiError.badRequest('Interview is already completed but report is missing.');
    }

    if (interview.status !== INTERVIEW_STATUS.IN_PROGRESS) {
      throw ApiError.badRequest(`Cannot complete interview with status: ${interview.status}`);
    }

    // Fetch all responses for this interview
    const responses = await Response.find({ interviewId }).sort({ questionNumber: 1 });

    if (responses.length === 0) {
      throw ApiError.badRequest('Cannot complete interview — no answers have been submitted.');
    }

    // Compute aggregate scores
    const scores = {
      overall: this._average(responses.map((r) => r.evaluation.score)),
      relevance: this._average(responses.map((r) => r.evaluation.relevance)),
      clarity: this._average(responses.map((r) => r.evaluation.clarity)),
      completeness: this._average(responses.map((r) => r.evaluation.completeness)),
    };

    // Build per-question summaries
    const questionSummaries = responses.map((r) => {
      const matchingQ = (interview.questions || []).find((q) => q.questionNumber === r.questionNumber);
      return {
        questionNumber: r.questionNumber,
        questionText: r.questionText,
        answerText: r.answerText || '',
        score: r.evaluation.score,
        feedback: r.evaluation.feedback || r.evaluation.overallFeedback || '',
        strengths: r.evaluation.strengths && r.evaluation.strengths.length > 0
          ? r.evaluation.strengths
          : r.evaluation.keyTopicsCovered || [],
        improvements: r.evaluation.improvements && r.evaluation.improvements.length > 0
          ? r.evaluation.improvements
          : r.evaluation.suggestions || [],
        rubricType: r.evaluation.rubricType,
        criteria: r.evaluation.criteria || [],
        supportingEvidence: r.evaluation.supportingEvidence || [],
        correctConcepts: r.evaluation.correctConcepts || r.evaluation.keyTopicsCovered || [],
        missingConcepts: r.evaluation.missingConcepts || r.evaluation.keyTopicsMissed || [],
        incorrectConcepts: r.evaluation.incorrectConcepts || [],
        suggestedReferenceAnswer: r.evaluation.suggestedReferenceAnswer || matchingQ?.idealAnswer || '',
        confidence: r.evaluation.confidence,
        evaluationLimitations: r.evaluation.evaluationLimitations || [],
        requiresHumanReview: Boolean(r.evaluation.requiresHumanReview),
        isFollowUp: Boolean(r.isFollowUp),
        parentQuestionNumber: r.parentQuestionNumber || null,
        followUpType: matchingQ?.followUpType || null,
        followUpReason: matchingQ?.followUpReason || null,
      };
    });

    // Compile adaptive execution summary
    const followUpQuestions = questionSummaries.filter((q) => q.isFollowUp);
    const adaptiveSummary = {
      followUpsTriggered: followUpQuestions.length,
      strategiesUsed: Array.from(new Set(followUpQuestions.map((q) => q.followUpType).filter(Boolean))),
      resolvedGaps: Array.from(new Set(followUpQuestions.flatMap((q) => q.correctConcepts || []))),
    };

    // Calculate completion rate
    const completionRate = interview.totalQuestions > 0
      ? Math.min(100, Math.round((responses.length / interview.totalQuestions) * 100))
      : 100;

    // Generate overall analysis via Gemini AI
    const analysis = await aiService.generateOverallAnalysis({
      category: interview.category,
      role: interview.role,
      difficulty: interview.difficulty,
      questionSummaries,
    });

    // Calculate duration
    const duration = Math.round((Date.now() - interview.startedAt.getTime()) / 1000);

    // Create the report
    const report = await Report.create({
      interviewId: interview._id,
      userId,
      category: interview.category,
      role: interview.role,
      difficulty: interview.difficulty,
      totalQuestions: interview.totalQuestions,
      scores,
      questionSummaries,
      strengths: analysis.strengths || [],
      weaknesses: analysis.weaknesses || [],
      recommendations: analysis.recommendations || [],
      assessmentLimitations: analysis.assessmentLimitations || [],
      adaptiveSummary,
      completionRate,
      overallFeedback: analysis.overallFeedback || '',
      duration,
    });

    // Update interview status
    interview.status = INTERVIEW_STATUS.COMPLETED;
    interview.completedAt = new Date();
    interview.overallScore = scores.overall;
    interview.duration = duration;
    await interview.save();

    // Update performance metrics
    await this._updatePerformanceMetrics(userId, interview, scores.overall);

    logger.info(
      `Interview completed: ${interviewId}, overall score: ${scores.overall.toFixed(1)}`
    );

    return report;
  }

  /**
   * Cancel an active interview.
   *
   * @param {string} userId
   * @param {string} interviewId
   */
  async cancelInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      throw ApiError.badRequest('Cannot cancel a completed interview');
    }

    if (interview.status === INTERVIEW_STATUS.CANCELLED) {
      throw ApiError.badRequest('Interview is already cancelled');
    }

    interview.status = INTERVIEW_STATUS.CANCELLED;
    interview.completedAt = new Date();
    await interview.save();

    logger.info(`Interview cancelled: ${interviewId}`);

    return { message: 'Interview cancelled successfully' };
  }

  /**
   * Get a single interview by ID (with or without questions based on status).
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} Interview document
   */
  async getInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    const result = interview.toObject();

    // If interview is in progress, only return up to current question
    if (interview.status === INTERVIEW_STATUS.IN_PROGRESS) {
      result.questions = result.questions.slice(0, interview.currentQuestionIndex + 1);
    }

    return result;
  }

  /**
   * Get the active in-progress interview for a user, if any.
   *
   * @param {string} userId
   * @returns {object|null} Active interview metadata and current question
   */
  async getActiveInterview(userId) {
    const activeInterview = await Interview.findOne({
      userId,
      status: INTERVIEW_STATUS.IN_PROGRESS,
    }).sort({ createdAt: -1 });

    if (!activeInterview) {
      return null;
    }

    if (!Array.isArray(activeInterview.questions) || activeInterview.questions.length === 0) {
      activeInterview.status = INTERVIEW_STATUS.CANCELLED;
      await activeInterview.save();
      return null;
    }

    const currentIndex = activeInterview.currentQuestionIndex || 0;
    const currentQ = activeInterview.questions[currentIndex] || activeInterview.questions[0];

    return {
      interview: {
        _id: activeInterview._id,
        category: activeInterview.category,
        role: activeInterview.role,
        difficulty: activeInterview.difficulty,
        totalQuestions: activeInterview.totalQuestions,
        status: activeInterview.status,
        startedAt: activeInterview.startedAt,
        currentQuestionIndex: currentIndex,
      },
      currentQuestion: {
        questionNumber: currentQ.questionNumber,
        questionText: currentQ.questionText,
        totalQuestions: activeInterview.totalQuestions,
        isFollowUp: Boolean(currentQ.isFollowUp),
        parentQuestionNumber: currentQ.parentQuestionNumber || null,
        followUpReason: currentQ.followUpReason || null,
        followUpType: currentQ.followUpType || null,
        difficulty: currentQ.difficulty,
      },
    };
  }

  /**
   * List interviews for a user with pagination and filters.
   *
   * @param {string} userId
   * @param {object} options - { page, limit, status, category }
   * @returns {object} - { interviews, pagination }
   */
  async listInterviews(userId, { page = 1, limit = 10, status, category } = {}) {
    const clampedLimit = Math.min(limit, PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * clampedLimit;

    const filter = { userId };
    if (status) filter.status = status;
    if (category) filter.category = category;

    const [interviews, total] = await Promise.all([
      Interview.find(filter)
        .select('-questions') // Don't return full question set in list view
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .lean(),
      Interview.countDocuments(filter),
    ]);

    return {
      interviews,
      pagination: {
        page,
        limit: clampedLimit,
        total,
        totalPages: Math.ceil(total / clampedLimit),
      },
    };
  }

  /**
   * Get the report for a completed interview.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} Report document
   */
  async getReport(userId, interviewId) {
    const report = await Report.findOne({ interviewId });

    if (!report) {
      throw ApiError.notFound('Report not found. The interview may not be completed yet.');
    }

    if (report.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this report');
    }

    return report;
  }

  /**
   * Get all responses for an interview (detailed Q&A view).
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {Array} Response documents
   */
  async getResponses(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    const responses = await Response.find({ interviewId }).sort({ questionNumber: 1 });
    return responses;
  }

  // ─── Private Helpers ──────────────────────────────────

  /**
   * Update the user's PerformanceMetrics after an interview completion.
   */
  async _updatePerformanceMetrics(userId, interview, score) {
    try {
      let metrics = await PerformanceMetrics.findOne({ userId });

      if (!metrics) {
        metrics = await PerformanceMetrics.create({ userId });
      }

      // Update core metrics
      metrics.totalInterviews += 1;
      metrics.averageScore =
        (metrics.averageScore * (metrics.totalInterviews - 1) + score) /
        metrics.totalInterviews;
      metrics.highestScore = Math.max(metrics.highestScore, score);
      metrics.lowestScore = Math.min(metrics.lowestScore, score);

      // Update recent scores (keep last 20)
      metrics.recentScores.push({
        interviewId: interview._id,
        score,
        category: interview.category,
        date: new Date(),
      });
      if (metrics.recentScores.length > 20) {
        metrics.recentScores = metrics.recentScores.slice(-20);
      }

      // Update category performance
      const categoryEntry = metrics.categoryPerformance.find(
        (c) => c.category === interview.category
      );
      if (categoryEntry) {
        categoryEntry.totalAttempts += 1;
        categoryEntry.averageScore =
          (categoryEntry.averageScore * (categoryEntry.totalAttempts - 1) + score) /
          categoryEntry.totalAttempts;
        categoryEntry.highestScore = Math.max(categoryEntry.highestScore, score);
        categoryEntry.lastAttemptDate = new Date();
      } else {
        metrics.categoryPerformance.push({
          category: interview.category,
          totalAttempts: 1,
          averageScore: score,
          highestScore: score,
          lastAttemptDate: new Date(),
        });
      }

      // Update streak
      const now = new Date();
      const lastDate = metrics.lastInterviewDate;
      if (lastDate) {
        const diffHours = (now - lastDate) / (1000 * 60 * 60);
        if (diffHours <= 48) {
          // Within 2 days = continues the streak
          metrics.currentStreak += 1;
        } else {
          metrics.currentStreak = 1;
        }
      } else {
        metrics.currentStreak = 1;
      }
      metrics.longestStreak = Math.max(metrics.longestStreak, metrics.currentStreak);
      metrics.lastInterviewDate = now;

      // Update total duration
      if (interview.duration) {
        metrics.totalDuration += interview.duration;
      }

      // Update strengths/weaknesses based on category performance
      const sorted = [...metrics.categoryPerformance].sort(
        (a, b) => b.averageScore - a.averageScore
      );
      metrics.strengths = sorted
        .filter((c) => c.averageScore >= 7 && c.totalAttempts >= 2)
        .map((c) => c.category)
        .slice(0, 5);
      metrics.weaknesses = sorted
        .filter((c) => c.averageScore < 5 && c.totalAttempts >= 2)
        .map((c) => c.category)
        .slice(0, 5);

      await metrics.save();
      logger.info(`Performance metrics updated for user ${userId}`);
    } catch (error) {
      // Don't fail the interview completion if metrics update fails
      logger.error(`Failed to update performance metrics: ${error.message}`);
    }
  }

  /**
   * Compute the average of an array of numbers, rounded to 1 decimal.
   */
  _average(arr) {
    if (arr.length === 0) return 0;
    const sum = arr.reduce((a, b) => a + (b || 0), 0);
    return Math.round((sum / arr.length) * 10) / 10;
  }
}

module.exports = new InterviewService();
