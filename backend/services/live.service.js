const crypto = require('crypto');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const aiService = require('./ai.service');
const mysqlService = require('./mysql.service');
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

  async getSession(userId, roomId, userContext = {}) {
    if (!roomId) {
      throw ApiError.badRequest('Room ID is required');
    }

    const isAdmin = userContext?.role === 'ADMIN' ||
      (Array.isArray(userContext?.roles) && userContext.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

    // 1. Check MongoDB LiveInterviewSession (AI Practice Session)
    try {
      const session = await LiveInterviewSession.findOne({ roomId });
      if (session) {
        const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
        const sessionOwner = session.userId?.toString();
        const isAuthorized = sessionOwner === userMongoId || sessionOwner === userId?.toString() || isAdmin;

        if (!isAuthorized) {
          throw ApiError.forbidden('You do not have access to this AI live practice session');
        }

        return {
          type: 'ai_practice',
          roomId: session.roomId,
          targetRole: session.role,
          category: session.category,
          difficulty: session.difficulty,
          totalQuestions: session.totalQuestions,
          status: this._mapMongoStatus(session.status),
          rawStatus: session.status,
          currentQuestionIndex: session.currentQuestionIndex,
          startedAt: session.startedAt,
          completedAt: session.completedAt,
          transcript: session.transcript,
          evaluation: session.evaluation,
          otherParticipant: {
            name: 'MaVi AI Interviewer',
            role: 'AI Simulation',
            avatar: 'https://ui-avatars.com/api/?name=AI+Interviewer&background=4F46E5&color=fff&bold=true',
          },
          userRole: 'fresher',
          canReenter: session.status !== INTERVIEW_STATUS.COMPLETED && session.status !== INTERVIEW_STATUS.CANCELLED,
        };
      }
    } catch (err) {
      if (err.statusCode) throw err;
      logger.warn(`Error querying MongoDB LiveInterviewSession for room ${roomId}: ${err.message}`);
    }

    // 2. Check MySQL interview_requests (Human Recruiter - Candidate 1-on-1)
    const liveReq = await mysqlService.queryOne(
      `SELECT ir.*,
              cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar,
              ru.email AS recruiter_email, rp.first_name AS recruiter_first_name, rp.last_name AS recruiter_last_name, rprof.company_name, rp.avatar_url AS recruiter_avatar
       FROM interview_requests ir
       JOIN users cu ON ir.fresher_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       LEFT JOIN users ru ON ir.assigned_recruiter_id = ru.id
       LEFT JOIN user_profiles rp ON ru.id = rp.user_id
       LEFT JOIN recruiter_profiles rprof ON ru.id = rprof.user_id
       WHERE ir.room_id = ?`,
      [roomId]
    );

    const currentUserId = userContext?.id || userId;

    if (!liveReq) {
      // 2b. Check MySQL interviewer_bookings (Expert Interviewer - Candidate 1-on-1)
      const expertBooking = await mysqlService.queryOne(
        `SELECT b.*,
                cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar,
                iu.email AS interviewer_email, iprof.user_id AS interviewer_user_id, iprof.company_name, iprof.designation,
                iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name, iup.avatar_url AS interviewer_avatar
         FROM interviewer_bookings b
         JOIN users cu ON b.candidate_id = cu.id
         LEFT JOIN user_profiles cp ON cu.id = cp.user_id
         JOIN interviewer_profiles iprof ON b.interviewer_id = iprof.id
         JOIN users iu ON iprof.user_id = iu.id
         LEFT JOIN user_profiles iup ON iu.id = iup.user_id
         WHERE b.room_id = ?`,
        [roomId]
      );

      if (!expertBooking) {
        throw ApiError.notFound('Live interview room not found or session has expired');
      }

      const isCandidate = expertBooking.candidate_id === currentUserId;
      const isInterviewer = expertBooking.interviewer_user_id === currentUserId;

      if (!isCandidate && !isInterviewer && !isAdmin) {
        throw ApiError.forbidden('Unauthorized: You are not an assigned participant for this interview room');
      }

      const candidateName = `${expertBooking.candidate_first_name || ''} ${expertBooking.candidate_last_name || ''}`.trim() || expertBooking.candidate_email?.split('@')[0] || 'Candidate';
      const interviewerName = `${expertBooking.interviewer_first_name || ''} ${expertBooking.interviewer_last_name || ''}`.trim() || expertBooking.interviewer_email?.split('@')[0] || 'Expert Interviewer';

      const candidateObj = {
        id: expertBooking.candidate_id,
        name: candidateName,
        email: expertBooking.candidate_email,
        role: 'Candidate',
        avatar: expertBooking.candidate_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(candidateName)}&background=2563EB&color=fff&bold=true`,
      };

      const interviewerObj = {
        id: expertBooking.interviewer_user_id,
        name: interviewerName,
        email: expertBooking.interviewer_email,
        role: 'Expert Interviewer',
        company: expertBooking.company_name || 'Independent Expert',
        designation: expertBooking.designation || 'Staff Engineer',
        avatar: expertBooking.interviewer_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(interviewerName)}&background=1E3A5F&color=fff&bold=true`,
      };

      const canonicalStatus = this._mapMysqlStatus(expertBooking.status);

      return {
        type: 'expert_interview',
        roomId: expertBooking.room_id,
        bookingId: expertBooking.id,
        interviewType: expertBooking.interview_type,
        targetRole: expertBooking.interview_type,
        difficulty: 'intermediate',
        status: canonicalStatus,
        rawStatus: expertBooking.status,
        candidate: candidateObj,
        recruiter: interviewerObj,
        otherParticipant: isCandidate ? interviewerObj : candidateObj,
        userRole: isCandidate ? 'fresher' : (isInterviewer ? 'recruiter' : 'admin'),
        scheduledAt: expertBooking.scheduled_at,
        startedAt: expertBooking.started_at || expertBooking.created_at,
        canReenter: ['accepted', 'in_progress'].includes(expertBooking.status),
      };
    }

    const isFresher = liveReq.fresher_id === currentUserId;
    const isRecruiter = liveReq.assigned_recruiter_id === currentUserId;

    if (!isFresher && !isRecruiter && !isAdmin) {
      throw ApiError.forbidden('Unauthorized: You are not an assigned participant for this interview room');
    }

    const candidateName = `${liveReq.candidate_first_name || ''} ${liveReq.candidate_last_name || ''}`.trim() || liveReq.candidate_email?.split('@')[0] || 'Candidate';
    const recruiterName = `${liveReq.recruiter_first_name || ''} ${liveReq.recruiter_last_name || ''}`.trim() || liveReq.recruiter_email?.split('@')[0] || 'Verified Recruiter';

    const candidateObj = {
      id: liveReq.fresher_id,
      name: candidateName,
      email: liveReq.candidate_email,
      role: 'Candidate',
      avatar: liveReq.candidate_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(candidateName)}&background=2563EB&color=fff&bold=true`,
    };

    const recruiterObj = {
      id: liveReq.assigned_recruiter_id,
      name: recruiterName,
      email: liveReq.recruiter_email,
      role: 'Recruiter',
      company: liveReq.company_name || 'Tech Enterprise',
      avatar: liveReq.recruiter_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(recruiterName)}&background=1E3A5F&color=fff&bold=true`,
    };

    const canonicalStatus = this._mapMysqlStatus(liveReq.status);

    return {
      type: 'live_connect',
      roomId: liveReq.room_id,
      requestId: liveReq.id,
      targetRole: liveReq.target_role,
      difficulty: liveReq.difficulty,
      status: canonicalStatus,
      rawStatus: liveReq.status,
      candidate: candidateObj,
      recruiter: recruiterObj,
      otherParticipant: isFresher ? recruiterObj : candidateObj,
      userRole: isFresher ? 'fresher' : (isRecruiter ? 'recruiter' : 'admin'),
      scheduledAt: liveReq.updated_at || liveReq.created_at,
      startedAt: liveReq.created_at,
      canReenter: ['accepted', 'in_progress'].includes(liveReq.status),
    };
  }

  /**
   * Get active ongoing or scheduled interview for the authenticated user to support seamless re-entry.
   */
  async getActiveSession(userId, userContext = {}) {
    const currentUserId = userContext?.id || userId;

    // 1. Check MySQL for live recruiter-candidate session
    const activeReq = await mysqlService.queryOne(
      `SELECT ir.id, ir.room_id, ir.target_role, ir.difficulty, ir.status, ir.created_at, ir.updated_at,
              ir.fresher_id, ir.assigned_recruiter_id,
              cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar,
              ru.email AS recruiter_email, rp.first_name AS recruiter_first_name, rp.last_name AS recruiter_last_name, rprof.company_name, rp.avatar_url AS recruiter_avatar
       FROM interview_requests ir
       JOIN users cu ON ir.fresher_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       LEFT JOIN users ru ON ir.assigned_recruiter_id = ru.id
       LEFT JOIN user_profiles rp ON ru.id = rp.user_id
       LEFT JOIN recruiter_profiles rprof ON ru.id = rprof.user_id
       WHERE (ir.fresher_id = ? OR ir.assigned_recruiter_id = ?)
         AND ir.status IN ('in_progress', 'accepted')
       ORDER BY ir.updated_at DESC
       LIMIT 1`,
      [currentUserId, currentUserId]
    );

    if (activeReq && activeReq.room_id) {
      const isFresher = activeReq.fresher_id === currentUserId;
      const otherName = isFresher
        ? `${activeReq.recruiter_first_name || ''} ${activeReq.recruiter_last_name || ''}`.trim() || activeReq.recruiter_email?.split('@')[0] || 'Technical Recruiter'
        : `${activeReq.candidate_first_name || ''} ${activeReq.candidate_last_name || ''}`.trim() || activeReq.candidate_email?.split('@')[0] || 'Candidate';

      const otherAvatar = isFresher ? activeReq.recruiter_avatar : activeReq.candidate_avatar;

      return {
        hasActive: true,
        activeInterview: {
          roomId: activeReq.room_id,
          requestId: activeReq.id,
          type: 'live_connect',
          targetRole: activeReq.target_role,
          difficulty: activeReq.difficulty,
          status: this._mapMysqlStatus(activeReq.status),
          rawStatus: activeReq.status,
          userRole: isFresher ? 'fresher' : 'recruiter',
          otherParticipant: {
            name: otherName,
            role: isFresher ? 'Recruiter' : 'Candidate',
            company: activeReq.company_name || 'Tech Enterprise',
            avatar: otherAvatar,
          },
          scheduledAt: activeReq.updated_at || activeReq.created_at,
          rejoinUrl: `/live-interview?room=${encodeURIComponent(activeReq.room_id)}`,
        },
      };
    }

    // 1b. Check MySQL interviewer_bookings for active expert interview
    const activeBooking = await mysqlService.queryOne(
      `SELECT b.*,
              cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar,
              iu.email AS interviewer_email, iprof.user_id AS interviewer_user_id, iprof.company_name, iprof.designation,
              iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name, iup.avatar_url AS interviewer_avatar
       FROM interviewer_bookings b
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       JOIN interviewer_profiles iprof ON b.interviewer_id = iprof.id
       JOIN users iu ON iprof.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       WHERE (b.candidate_id = ? OR iprof.user_id = ?)
         AND b.status IN ('in_progress', 'accepted')
       ORDER BY b.updated_at DESC
       LIMIT 1`,
      [currentUserId, currentUserId]
    );

    if (activeBooking && activeBooking.room_id) {
      const isCandidate = activeBooking.candidate_id === currentUserId;
      const otherName = isCandidate
        ? `${activeBooking.interviewer_first_name || ''} ${activeBooking.interviewer_last_name || ''}`.trim() || activeBooking.interviewer_email?.split('@')[0] || 'Expert Interviewer'
        : `${activeBooking.candidate_first_name || ''} ${activeBooking.candidate_last_name || ''}`.trim() || activeBooking.candidate_email?.split('@')[0] || 'Candidate';

      const otherAvatar = isCandidate ? activeBooking.interviewer_avatar : activeBooking.candidate_avatar;

      return {
        hasActive: true,
        activeInterview: {
          roomId: activeBooking.room_id,
          bookingId: activeBooking.id,
          type: 'expert_interview',
          targetRole: activeBooking.interview_type,
          difficulty: 'intermediate',
          status: this._mapMysqlStatus(activeBooking.status),
          rawStatus: activeBooking.status,
          userRole: isCandidate ? 'fresher' : 'recruiter',
          otherParticipant: {
            name: otherName,
            role: isCandidate ? 'Expert Interviewer' : 'Candidate',
            company: activeBooking.company_name || 'Independent Expert',
            avatar: otherAvatar,
          },
          scheduledAt: activeBooking.scheduled_at,
          rejoinUrl: `/live-interview?room=${encodeURIComponent(activeBooking.room_id)}`,
        },
      };
    }

    // 2. Check MongoDB for active AI mock session
    try {
      const userMongoId = userContext?.mongoId?.toString() || currentUserId;
      const aiSession = await LiveInterviewSession.findOne({
        userId: userMongoId,
        status: { $in: [INTERVIEW_STATUS.PENDING, INTERVIEW_STATUS.IN_PROGRESS] },
      }).sort({ updatedAt: -1 });

      if (aiSession) {
        return {
          hasActive: true,
          activeInterview: {
            roomId: aiSession.roomId,
            type: 'ai_practice',
            targetRole: aiSession.role,
            difficulty: aiSession.difficulty,
            status: this._mapMongoStatus(aiSession.status),
            rawStatus: aiSession.status,
            userRole: 'fresher',
            otherParticipant: {
              name: 'MaVi AI Interviewer',
              role: 'AI Simulation',
            },
            scheduledAt: aiSession.createdAt,
            rejoinUrl: `/live-interview?room=${encodeURIComponent(aiSession.roomId)}`,
          },
        };
      }
    } catch (err) {
      logger.warn(`Error querying active AI session: ${err.message}`);
    }

    return {
      hasActive: false,
      activeInterview: null,
    };
  }

  _mapMysqlStatus(status) {
    switch (status) {
      case 'accepted':
      case 'offered':
      case 'pending':
        return 'SCHEDULED';
      case 'in_progress':
        return 'ACTIVE';
      case 'completed':
        return 'COMPLETED';
      case 'cancelled':
      case 'expired':
      case 'no_match':
        return 'CANCELLED';
      default:
        return 'ACTIVE';
    }
  }

  _mapMongoStatus(status) {
    switch (status) {
      case 'pending':
        return 'SCHEDULED';
      case 'in_progress':
        return 'ACTIVE';
      case 'completed':
        return 'COMPLETED';
      case 'cancelled':
        return 'CANCELLED';
      default:
        return 'ACTIVE';
    }
  }

  _average(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    return Math.round((values.reduce((sum, value) => sum + (value || 0), 0) / values.length) * 10) / 10;
  }
}

module.exports = new LiveInterviewService();
