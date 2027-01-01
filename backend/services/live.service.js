const crypto = require('crypto');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const aiService = require('./ai.service');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { INTERVIEW_STATUS } = require('../utils/constants');
const { evaluateLiveAccess } = require('./liveAccess.service');

function applyDecisionToResult(result, decision) {
  if (!result || !decision) return result;
  if (decision.status) result.status = decision.status;
  if (decision.sessionStatus) result.sessionStatus = decision.sessionStatus;
  if (decision.scheduleStatus) result.scheduleStatus = decision.scheduleStatus;
  if (decision.connectionStatus) result.connectionStatus = decision.connectionStatus;
  if (decision.reentryStatus) result.reentryStatus = decision.reentryStatus;
  if (decision.rawStatus) result.rawStatus = decision.rawStatus;
  if (decision.type) result.type = decision.type;
  if (decision.referenceId) {
    if (result.type === 'expert_interview') result.bookingId = decision.referenceId;
    if (result.type === 'live_connect') result.requestId = decision.referenceId;
  }
  result.canReenter = decision.allowed === true && decision.reentry?.authorized === true;
  result.reentry = decision.reentry;
  result.joinEligibility = decision.joinEligibility;
  result.windowValidity = decision.windowValidity;
  result.sessionWindow = decision.window;
  return result;
}

async function decorateLiveSessionResult(result, userId, userContext) {
  if (!result || !result.roomId) return result;

  try {
    const decision = await evaluateLiveAccess({ userId, userContext, roomId: result.roomId });
    applyDecisionToResult(result, decision);
  } catch (err) {
    logger.warn(`Failed to evaluate live access for room ${result.roomId}: ${err.message}`);
  }

  return result;
}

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

  async completeSession(userId, roomId, userContext = {}) {
    const currentUserId = userContext?.id || userId;
    const isAdmin = userContext?.role === 'ADMIN' ||
      (Array.isArray(userContext?.roles) && userContext.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

    // 1. Check MySQL interviewer_bookings (Expert Interviewer mock session)
    const expertBooking = await mysqlService.queryOne(
      `SELECT b.id, b.room_id, b.candidate_id, b.interviewer_id, b.status, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );

    if (expertBooking) {
      const isCandidate = expertBooking.candidate_id === currentUserId;
      const isInterviewer = expertBooking.interviewer_user_id === currentUserId;
      if (!isCandidate && !isInterviewer && !isAdmin) {
        throw ApiError.forbidden('Unauthorized: You are not an assigned participant for this interview');
      }

      // Explicitly prevent candidates from completing expert interviews
      if (isCandidate && !isAdmin) {
        throw ApiError.forbidden('Only the assigned interviewer or an administrator can end this interview');
      }

      // Idempotent completion: return 200 if already completed without corrupting timestamp
      if (expertBooking.status === 'completed') {
        return {
          message: 'Live interview completed successfully',
          roomId,
          bookingId: expertBooking.id,
          status: 'completed',
          alreadyCompleted: true,
        };
      }

      await mysqlService.query(
        "UPDATE interviewer_bookings SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?",
        [expertBooking.id]
      );

      // Persist durable room lifecycle
      try {
        await mysqlService.query(
          `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, completed_at)
           VALUES (?, 'expert_interview', ?, 'COMPLETED', CURRENT_TIMESTAMP)
           ON DUPLICATE KEY UPDATE lifecycle_status = 'COMPLETED', completed_at = IF(completed_at IS NULL, CURRENT_TIMESTAMP, completed_at)`,
          [roomId, expertBooking.id]
        );
      } catch (stateErr) {
        logger.warn(`Failed to update live_room_states for ${roomId}: ${stateErr.message}`);
      }

      logger.info(`Expert interview booking ${expertBooking.id} completed via room ${roomId}`);
      return {
        message: 'Live interview completed successfully',
        roomId,
        bookingId: expertBooking.id,
        status: 'completed',
        alreadyCompleted: false,
      };
    }

    // 2. Check MySQL interview_requests (On-Demand Recruiter session)
    const liveReq = await mysqlService.queryOne(
      'SELECT id, room_id, fresher_id, assigned_recruiter_id, status FROM interview_requests WHERE room_id = ?',
      [roomId]
    );

    if (liveReq) {
      const isFresher = liveReq.fresher_id === currentUserId;
      const isRecruiter = liveReq.assigned_recruiter_id === currentUserId;
      if (!isFresher && !isRecruiter && !isAdmin) {
        throw ApiError.forbidden('Unauthorized: You are not an assigned participant for this interview');
      }

      // Explicitly prevent candidates from completing recruiter live connect sessions
      if (isFresher && !isAdmin) {
        throw ApiError.forbidden('Only the assigned recruiter or an administrator can end this interview');
      }

      // Idempotent completion: return 200 if already completed
      if (liveReq.status === 'completed') {
        return {
          message: 'Live interview completed successfully',
          roomId,
          requestId: liveReq.id,
          status: 'completed',
          alreadyCompleted: true,
        };
      }

      await mysqlService.query(
        "UPDATE interview_requests SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [liveReq.id]
      );

      // Persist durable room lifecycle
      try {
        await mysqlService.query(
          `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, completed_at)
           VALUES (?, 'live_connect', ?, 'COMPLETED', CURRENT_TIMESTAMP)
           ON DUPLICATE KEY UPDATE lifecycle_status = 'COMPLETED', completed_at = IF(completed_at IS NULL, CURRENT_TIMESTAMP, completed_at)`,
          [roomId, liveReq.id]
        );
      } catch (stateErr) {
        logger.warn(`Failed to update live_room_states for ${roomId}: ${stateErr.message}`);
      }

      logger.info(`Live connect request ${liveReq.id} completed via room ${roomId}`);
      return {
        message: 'Live interview completed successfully',
        roomId,
        requestId: liveReq.id,
        status: 'completed',
        alreadyCompleted: false,
      };
    }

    // 3. Check MongoDB LiveInterviewSession (AI practice session)
    const session = await LiveInterviewSession.findOne({ roomId });
    if (!session) {
      throw ApiError.notFound('Live interview session not found');
    }
    const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
    const sessionOwner = session.userId?.toString();
    if (sessionOwner !== userMongoId && sessionOwner !== userId?.toString() && !isAdmin) {
      throw ApiError.forbidden('You do not have access to this session');
    }

    // Idempotent completion for AI session
    if (session.status === INTERVIEW_STATUS.COMPLETED) {
      return {
        message: 'Live interview completed successfully',
        roomId: session.roomId,
        status: session.status,
        alreadyCompleted: true,
      };
    }

    const evaluations = session.transcript
      .filter((item) => item.speaker === 'candidate' && item.metadata?.evaluation)
      .map((item) => item.metadata.evaluation);

    if (evaluations.length > 0) {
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

      session.evaluation = {
        score: scores.overall,
        confidence: Math.round((scores.relevance + scores.clarity + scores.completeness) / 3),
        feedback: analysis.overallFeedback || 'Your live interview has been completed successfully.',
      };
    }

    session.status = INTERVIEW_STATUS.COMPLETED;
    session.completedAt = new Date();
    if (session.startedAt) {
      session.mediaMetadata.duration = Math.round((session.completedAt - session.startedAt) / 1000);
    }

    await session.save();

    // Persist durable room lifecycle
    try {
      await mysqlService.query(
        `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, completed_at)
         VALUES (?, 'ai_practice', ?, 'COMPLETED', CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE lifecycle_status = 'COMPLETED', completed_at = IF(completed_at IS NULL, CURRENT_TIMESTAMP, completed_at)`,
        [roomId, session._id.toString()]
      );
    } catch (stateErr) {
      logger.warn(`Failed to update live_room_states for ${roomId}: ${stateErr.message}`);
    }

    logger.info(`Live interview completed: ${roomId}`);

    return {
      message: 'Live interview completed successfully',
      roomId: session.roomId,
      status: session.status,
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

        return decorateLiveSessionResult({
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
          privateNotes: session.privateNotes || '',
          otherParticipant: {
            name: 'MaVi AI Interviewer',
            role: 'AI Simulation',
            avatar: 'https://ui-avatars.com/api/?name=AI+Interviewer&background=4F46E5&color=fff&bold=true',
          },
          userRole: 'fresher',
          canReenter: session.status !== INTERVIEW_STATUS.COMPLETED && session.status !== INTERVIEW_STATUS.CANCELLED,
        }, userId, userContext);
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

      const expertResult = {
        type: 'expert_interview',
        roomId: expertBooking.room_id,
        bookingId: expertBooking.id,
        interviewType: expertBooking.interview_type,
        targetRole: expertBooking.interview_type,
        difficulty: 'intermediate',
        durationMinutes: expertBooking.duration_minutes || 45,
        scheduledDate: expertBooking.scheduled_date ? (expertBooking.scheduled_date.toISOString ? expertBooking.scheduled_date.toISOString().split('T')[0] : String(expertBooking.scheduled_date).split('T')[0]) : null,
        startTime: expertBooking.start_time,
        endTime: expertBooking.end_time,
        preparationNotes: expertBooking.preparation_notes || null,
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

      // Private live notes are ONLY returned to the assigned interviewer or admin (never to candidate)
      if (isInterviewer || isAdmin) {
        expertResult.sessionNotes = expertBooking.session_notes || '';
      }

      return decorateLiveSessionResult(expertResult, userId, userContext);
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

    const liveReqResult = {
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

    if (isRecruiter || isAdmin) {
      liveReqResult.recruiterNotes = liveReq.recruiter_notes || '';
    }

    return decorateLiveSessionResult(liveReqResult, userId, userContext);
  }

  /**
   * Save private live notes for an in-progress interview session.
   * Only the assigned interviewer/recruiter or an admin is authorized to persist private notes.
   * Authoritative store is updated first. If authoritative store write fails, the operation throws.
   * Mirror live_room_states is synced with status 'SYNCED' and incremented notes_version.
   */
  async saveNotes(userId, roomId, notes, userContext = {}) {
    const currentUserId = userContext?.id || userId;
    const isAdmin = userContext?.role === 'ADMIN' ||
      (Array.isArray(userContext?.roles) && userContext.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

    const noteContent = typeof notes === 'string' ? notes : '';

    // 1. Check interviewer_bookings (Expert Interview)
    const expertBooking = await mysqlService.queryOne(
      `SELECT b.id, b.room_id, b.candidate_id, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );

    if (expertBooking) {
      const isInterviewer = expertBooking.interviewer_user_id === currentUserId;
      if (!isInterviewer && !isAdmin) {
        throw ApiError.forbidden('Only the assigned interviewer can record private notes for this session');
      }

      // Write strictly to authoritative store first
      await mysqlService.query(
        'UPDATE interviewer_bookings SET session_notes = ? WHERE id = ?',
        [noteContent, expertBooking.id]
      );

      // Sync mirror live_room_states
      try {
        await mysqlService.query(
          `UPDATE live_room_states
           SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
           WHERE room_id = ?`,
          [noteContent, roomId]
        );
      } catch (mirrorErr) {
        logger.warn(`Failed to update mirror live_room_states notes for room ${roomId}: ${mirrorErr.message}`);
      }

      return {
        message: 'Private notes saved successfully',
        notes: noteContent,
        syncStatus: 'SYNCED',
        updatedAt: new Date().toISOString(),
      };
    }

    // 2. Check interview_requests (On-Demand Recruiter Connect)
    const liveReq = await mysqlService.queryOne(
      'SELECT id, room_id, fresher_id, assigned_recruiter_id FROM interview_requests WHERE room_id = ?',
      [roomId]
    );

    if (liveReq) {
      const isRecruiter = liveReq.assigned_recruiter_id === currentUserId;
      if (!isRecruiter && !isAdmin) {
        throw ApiError.forbidden('Only the assigned recruiter can record private notes for this session');
      }

      // Write strictly to authoritative store first
      await mysqlService.query(
        'UPDATE interview_requests SET recruiter_notes = ? WHERE id = ?',
        [noteContent, liveReq.id]
      );

      // Sync mirror live_room_states
      try {
        await mysqlService.query(
          `UPDATE live_room_states
           SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
           WHERE room_id = ?`,
          [noteContent, roomId]
        );
      } catch (mirrorErr) {
        logger.warn(`Failed to update mirror live_room_states notes for room ${roomId}: ${mirrorErr.message}`);
      }

      return {
        message: 'Private notes saved successfully',
        notes: noteContent,
        syncStatus: 'SYNCED',
        updatedAt: new Date().toISOString(),
      };
    }

    // 3. Check MongoDB LiveInterviewSession (AI Practice Interview)
    const session = await LiveInterviewSession.findOne({ roomId });
    if (session) {
      const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
      const sessionOwner = session.userId?.toString();
      if (sessionOwner !== userMongoId && sessionOwner !== userId?.toString() && !isAdmin) {
        throw ApiError.forbidden('Only the session participant can record private notes');
      }

      // Write strictly to authoritative store first
      session.privateNotes = noteContent;
      await session.save();

      // Sync mirror live_room_states
      try {
        await mysqlService.query(
          `UPDATE live_room_states
           SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
           WHERE room_id = ?`,
          [noteContent, roomId]
        );
      } catch (mirrorErr) {
        logger.warn(`Failed to update mirror live_room_states notes for room ${roomId}: ${mirrorErr.message}`);
      }

      return {
        message: 'Private notes saved successfully',
        notes: noteContent,
        syncStatus: 'SYNCED',
        updatedAt: new Date().toISOString(),
      };
    }

    throw ApiError.notFound('Live interview room not found');
  }

  /**
   * Reconciles private notes by reading from the authoritative store
   * and synchronizing the mirror live_room_states.
   */
  async reconcileNotes(userId, roomId, userContext = {}) {
    const currentUserId = userContext?.id || userId;
    const isAdmin = userContext?.role === 'ADMIN' ||
      (Array.isArray(userContext?.roles) && userContext.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

    // 1. Expert Interview
    const expertBooking = await mysqlService.queryOne(
      `SELECT b.id, b.room_id, b.session_notes, b.candidate_id, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );

    if (expertBooking) {
      const isInterviewer = expertBooking.interviewer_user_id === currentUserId;
      if (!isInterviewer && !isAdmin) {
        throw ApiError.forbidden('Only the assigned interviewer can reconcile notes for this session');
      }

      const authoritativeNotes = expertBooking.session_notes || '';
      await mysqlService.query(
        `UPDATE live_room_states
         SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
         WHERE room_id = ?`,
        [authoritativeNotes, roomId]
      );

      return {
        roomId,
        sessionType: 'expert_interview',
        notes: authoritativeNotes,
        syncStatus: 'SYNCED',
        reconciled: true,
      };
    }

    // 2. Live Connect
    const liveReq = await mysqlService.queryOne(
      'SELECT id, room_id, recruiter_notes, fresher_id, assigned_recruiter_id FROM interview_requests WHERE room_id = ?',
      [roomId]
    );

    if (liveReq) {
      const isRecruiter = liveReq.assigned_recruiter_id === currentUserId;
      if (!isRecruiter && !isAdmin) {
        throw ApiError.forbidden('Only the assigned recruiter can reconcile notes for this session');
      }

      const authoritativeNotes = liveReq.recruiter_notes || '';
      await mysqlService.query(
        `UPDATE live_room_states
         SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
         WHERE room_id = ?`,
        [authoritativeNotes, roomId]
      );

      return {
        roomId,
        sessionType: 'live_connect',
        notes: authoritativeNotes,
        syncStatus: 'SYNCED',
        reconciled: true,
      };
    }

    // 3. AI Practice
    const session = await LiveInterviewSession.findOne({ roomId });
    if (session) {
      const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
      const sessionOwner = session.userId?.toString();
      if (sessionOwner !== userMongoId && sessionOwner !== userId?.toString() && !isAdmin) {
        throw ApiError.forbidden('Only the session participant can reconcile notes');
      }

      const authoritativeNotes = session.privateNotes || '';
      await mysqlService.query(
        `UPDATE live_room_states
         SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
         WHERE room_id = ?`,
        [authoritativeNotes, roomId]
      );

      return {
        roomId,
        sessionType: 'ai_practice',
        notes: authoritativeNotes,
        syncStatus: 'SYNCED',
        reconciled: true,
      };
    }

    throw ApiError.notFound('Live interview room not found');
  }

  /**
   * Retrieve private notes for an in-progress or completed interview session.
   * Access is strictly forbidden to candidates.
   */
  async getNotes(userId, roomId, userContext = {}) {
    const currentUserId = userContext?.id || userId;
    const isAdmin = userContext?.role === 'ADMIN' ||
      (Array.isArray(userContext?.roles) && userContext.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

    // 1. Check interviewer_bookings
    const expertBooking = await mysqlService.queryOne(
      `SELECT b.id, b.room_id, b.session_notes, b.candidate_id, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );

    if (expertBooking) {
      const isInterviewer = expertBooking.interviewer_user_id === currentUserId;
      if (!isInterviewer && !isAdmin) {
        throw ApiError.forbidden('Candidates cannot access interviewer private notes');
      }

      return {
        notes: expertBooking.session_notes || '',
        bookingId: expertBooking.id,
      };
    }

    // 2. Check interview_requests
    const liveReq = await mysqlService.queryOne(
      'SELECT id, room_id, recruiter_notes, fresher_id, assigned_recruiter_id FROM interview_requests WHERE room_id = ?',
      [roomId]
    );

    if (liveReq) {
      const isRecruiter = liveReq.assigned_recruiter_id === currentUserId;
      if (!isRecruiter && !isAdmin) {
        throw ApiError.forbidden('Candidates cannot access recruiter private notes');
      }

      return {
        notes: liveReq.recruiter_notes || '',
        requestId: liveReq.id,
      };
    }

    // 3. Check MongoDB LiveInterviewSession
    const session = await LiveInterviewSession.findOne({ roomId });
    if (session) {
      const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
      const sessionOwner = session.userId?.toString();
      if (sessionOwner !== userMongoId && sessionOwner !== userId?.toString() && !isAdmin) {
        throw ApiError.forbidden('Access denied to private session notes');
      }

      return {
        notes: session.privateNotes || '',
        roomId: session.roomId,
      };
    }

    throw ApiError.notFound('Live interview room not found');
  }

  /**
   * Returns curated suggested questions for the In-Room Interviewer Console.
   */
  async getSuggestedQuestions(userId, roomId, userContext = {}) {
    const sessionData = await this.getSession(userId, roomId, userContext);
    const targetRole = sessionData.targetRole || sessionData.interviewType || 'Software Engineer';
    const difficulty = sessionData.difficulty || 'intermediate';
    const type = sessionData.interviewType || sessionData.category || 'General';

    const questions = this._getCuratedQuestionBank(type, targetRole, difficulty);

    return {
      roomId,
      targetRole,
      difficulty,
      questions,
    };
  }

  /**
   * Curated question bank generator tailored to interview modality and target role.
   */
  _getCuratedQuestionBank(type = '', targetRole = '', difficulty = 'intermediate') {
    const normalizedType = String(type).toLowerCase();
    const normalizedRole = String(targetRole).toLowerCase();

    // 1. System Design / Architecture
    if (normalizedType.includes('system') || normalizedType.includes('design') || normalizedRole.includes('architect') || normalizedRole.includes('system')) {
      return [
        {
          id: 'sd-1',
          questionNumber: 1,
          questionText: 'How would you design a distributed real-time collaborative document editing platform (like Google Docs) with conflict resolution?',
          category: 'System Design',
          topic: 'Operational Transformation / CRDT',
          difficulty: 'advanced',
        },
        {
          id: 'sd-2',
          questionNumber: 2,
          questionText: 'Design a high-throughput, multi-region distributed rate limiter capable of handling 100,000 requests per second with minimal latency.',
          category: 'System Design',
          topic: 'Distributed Systems & Caching',
          difficulty: 'intermediate',
        },
        {
          id: 'sd-3',
          questionNumber: 3,
          questionText: 'How would you architect a fault-tolerant notification delivery pipeline supporting push notifications, SMS, and email with strict ordering guarantees?',
          category: 'System Design',
          topic: 'Event-Driven Architecture',
          difficulty: 'intermediate',
        },
        {
          id: 'sd-4',
          questionNumber: 4,
          questionText: 'Explain how you would handle data partitioning, active-passive replication, and zero-downtime failover in a financial ledger database.',
          category: 'System Design',
          topic: 'Database Reliability & Sharding',
          difficulty: 'advanced',
        },
        {
          id: 'sd-5',
          questionNumber: 5,
          questionText: 'Design an API gateway layer with token bucket rate limiting, JWT validation at the edge, and dynamic circuit breaking.',
          category: 'System Design',
          topic: 'API Gateway & Security',
          difficulty: 'intermediate',
        },
      ];
    }

    // 2. Behavioral / Leadership / HR
    if (normalizedType.includes('behavioral') || normalizedType.includes('leadership') || normalizedType.includes('hr') || normalizedType.includes('cultural')) {
      return [
        {
          id: 'beh-1',
          questionNumber: 1,
          questionText: 'Tell me about a time you strongly disagreed with a critical technical or architectural decision made by leadership. How did you handle the situation and what was the outcome?',
          category: 'Behavioral',
          topic: 'Conflict Resolution & Influence',
          difficulty: 'intermediate',
        },
        {
          id: 'beh-2',
          questionNumber: 2,
          questionText: 'Describe a project where requirements shifted drastically midway through implementation. How did you adapt the team timeline and manage stakeholder expectations?',
          category: 'Behavioral',
          topic: 'Adaptability & Communication',
          difficulty: 'intermediate',
        },
        {
          id: 'beh-3',
          questionNumber: 3,
          questionText: 'Give an example of a high-severity production incident you owned. How did you coordinate triage, communicate with stakeholders, and prevent recurrence?',
          category: 'Behavioral',
          topic: 'Crisis Management & Post-Mortem',
          difficulty: 'advanced',
        },
        {
          id: 'beh-4',
          questionNumber: 4,
          questionText: 'How do you prioritize competing deadlines when multiple key business stakeholders classify their deliverables as P0 priority?',
          category: 'Behavioral',
          topic: 'Prioritization & Trade-offs',
          difficulty: 'intermediate',
        },
        {
          id: 'beh-5',
          questionNumber: 5,
          questionText: 'Tell me about a time you coached or mentored a colleague who was struggling with their deliverables. How did you support their growth?',
          category: 'Behavioral',
          topic: 'Mentorship & Team Building',
          difficulty: 'intermediate',
        },
      ];
    }

    // 3. Non-Technical / Product / Sales / Business
    if (normalizedType.includes('sales') || normalizedType.includes('marketing') || normalizedType.includes('finance') || normalizedType.includes('product') || normalizedType.includes('business')) {
      return [
        {
          id: 'biz-1',
          questionNumber: 1,
          questionText: 'How do you establish and prioritize key performance metrics (KPIs/OKRs) for a high-uncertainty product or market initiative?',
          category: 'Strategy & Execution',
          topic: 'Metrics & Performance',
          difficulty: 'intermediate',
        },
        {
          id: 'biz-2',
          questionNumber: 2,
          questionText: 'Walk me through how you conduct discovery interviews with enterprise customers to distinguish between superficial feature requests and fundamental pain points.',
          category: 'Customer Discovery',
          topic: 'User Research & Needs Analysis',
          difficulty: 'intermediate',
        },
        {
          id: 'biz-3',
          questionNumber: 3,
          questionText: 'Describe a scenario where you had to push back on an executive proposal that lacked sufficient data or customer demand. How did you frame your rationale?',
          category: 'Stakeholder Management',
          topic: 'Executive Alignment',
          difficulty: 'advanced',
        },
        {
          id: 'biz-4',
          questionNumber: 4,
          questionText: 'How do you handle cross-functional friction between sales commitments, product roadmaps, and delivery timelines?',
          category: 'Operations',
          topic: 'Cross-Functional Collaboration',
          difficulty: 'intermediate',
        },
        {
          id: 'biz-5',
          questionNumber: 5,
          questionText: 'What is your methodology for assessing market risk, customer churn drivers, and unit economics in a growth-stage business unit?',
          category: 'Business Analysis',
          topic: 'Financial & Market Modeling',
          difficulty: 'advanced',
        },
      ];
    }

    // 4. Default Technical / Core Engineering
    return [
      {
        id: 'tech-1',
        questionNumber: 1,
        questionText: `Walk me through how you identify and remediate latency bottlenecks in a production ${targetRole} application.`,
        category: 'Technical Competence',
        topic: 'Performance Optimization & Profiling',
        difficulty,
      },
      {
        id: 'tech-2',
        questionNumber: 2,
        questionText: 'Explain the fundamental differences between optimistic concurrency control and pessimistic locking in relational database transactions, highlighting when each is appropriate.',
        category: 'Technical Competence',
        topic: 'Database Concurrency & Isolation',
        difficulty,
      },
      {
        id: 'tech-3',
        questionNumber: 3,
        questionText: 'How do you maintain data consistency across decoupled services without relying on distributed two-phase commit transactions?',
        category: 'Technical Competence',
        topic: 'Eventual Consistency & Saga Pattern',
        difficulty,
      },
      {
        id: 'tech-4',
        questionNumber: 4,
        questionText: 'Describe how you structure automated testing suites (unit, integration, end-to-end) to achieve high deployment confidence while maintaining rapid CI/CD build speeds.',
        category: 'Engineering Best Practices',
        topic: 'Testing & Continuous Delivery',
        difficulty,
      },
      {
        id: 'tech-5',
        questionNumber: 5,
        questionText: 'How do you design multi-layered caching with cache-aside and write-through strategies while guarding against cache penetration, avalanche, and stampedes?',
        category: 'Technical Competence',
        topic: 'Caching Strategies & Fault Tolerance',
        difficulty,
      },
    ];
  }

  /**
   * Get active ongoing or scheduled interview for the authenticated user to support seamless re-entry.
   */
async getActiveSession(userId, userContext = {}) {
    const currentUserId = userContext?.id || userId;
    const candidates = [];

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

      candidates.push({
        roomId: activeReq.room_id,
        payload: {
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
      });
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

      candidates.push({
        roomId: activeBooking.room_id,
        payload: {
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
      });
    }

    // 2. Check MongoDB for active AI mock session
    try {
      const userMongoId = userContext?.mongoId?.toString() || currentUserId;
      const aiSession = await LiveInterviewSession.findOne({
        userId: userMongoId,
        status: { $in: [INTERVIEW_STATUS.PENDING, INTERVIEW_STATUS.IN_PROGRESS] },
      }).sort({ updatedAt: -1 });

      if (aiSession) {
        candidates.push({
          roomId: aiSession.roomId,
          payload: {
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
        });
      }
    } catch (err) {
      logger.warn(`Error querying active AI session: ${err.message}`);
    }

    // Prioritize genuinely ACTIVE sessions ahead of SCHEDULED ones before checking
    // re-entry authorization. Expired/terminal records must not masquerade as active.
    const prioritized = [...candidates].sort((a, b) => {
      const aActive = a.payload?.status === 'ACTIVE' ? 0 : 1;
      const bActive = b.payload?.status === 'ACTIVE' ? 0 : 1;
      return aActive - bActive;
    });

    for (const candidate of prioritized) {
      const decision = await evaluateLiveAccess({
        userId: currentUserId,
        userContext,
        roomId: candidate.roomId,
      });

      if (decision.allowed && decision.reentry?.authorized) {
        return {
          hasActive: true,
          activeInterview: applyDecisionToResult({ ...candidate.payload }, decision),
        };
      }
    }

    return {
      hasActive: false,
      activeInterview: null,
    };
  }

  async validateJoin(userId, roomId, userContext = {}) {
    const decision = await evaluateLiveAccess({ userId, userContext, roomId });

    if (!decision.allowed && decision.code === 'NOT_FOUND') {
      throw ApiError.notFound(decision.reason);
    }
    if (!decision.allowed && decision.code === 'FORBIDDEN') {
      throw ApiError.forbidden(decision.reason);
    }

    const session = await this.getSession(userId, roomId, userContext);

    return {
      allowed: Boolean(decision.allowed),
      code: decision.code,
      reason: decision.reason,
      decision,
      session,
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
