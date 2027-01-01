const env = require('../config/env');
const mysqlService = require('./mysql.service');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const logger = require('../utils/logger');

const EARLY_BUFFER_MINUTES = () => Number.parseInt(env.INTERVIEW_EARLY_JOIN_BUFFER_MINUTES, 10) || 15;
const LATE_BUFFER_MINUTES = () => Number.parseInt(env.INTERVIEW_LATE_JOIN_BUFFER_MINUTES, 10) || 60;
const SESSION_GRACE_MINUTES = () => Number.parseInt(process.env.INTERVIEW_SESSION_GRACE_MINUTES, 10) || 15;

function isAdminUser(user) {
  if (!user) return false;
  return user.role === 'ADMIN' || (Array.isArray(user.roles) && user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));
}

function toTime(value) {
  if (value === null || value === undefined || value === '') return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function deriveConnectionStatus(durable) {
  if (!durable) return 'DISCONNECTED';
  if (durable.lifecycle_status === 'TEMPORARILY_DISCONNECTED') {
    const graceMs = toTime(durable.grace_expires_at);
    return graceMs !== null && graceMs > Date.now() ? 'RECONNECTING' : 'DISCONNECTED';
  }
  if (durable.lifecycle_status === 'ACTIVE') return 'CONNECTED';
  return 'DISCONNECTED';
}

function deriveScheduleStatus(rawStatus) {
  if (!rawStatus) return 'UNKNOWN';
  return String(rawStatus).trim().toUpperCase();
}

function buildWindow(scheduledAt, durationMinutes, extensionMinutes, sessionStart = null, sessionDeadlineMs = null) {
  const scheduled = toTime(scheduledAt);
  const startMs = toTime(sessionStart);
  const duration = Number(durationMinutes) || 45;
  const extension = Number(extensionMinutes) || 0;
  const early = EARLY_BUFFER_MINUTES();
  const late = LATE_BUFFER_MINUTES();
  const grace = SESSION_GRACE_MINUTES();

  const resolvedDeadlineMs = sessionDeadlineMs !== null && Number.isFinite(sessionDeadlineMs)
    ? sessionDeadlineMs
    : (startMs === null
      ? null
      : (scheduled !== null ? Math.max(scheduled, startMs) : startMs) + (duration + extension + grace) * 60 * 1000);

  return {
    scheduledAt: scheduled === null ? null : new Date(scheduled).toISOString(),
    durationMinutes: duration,
    earlyBufferMinutes: early,
    lateBufferMinutes: late,
    extensionMinutes: extension,
    graceMinutes: grace,
    windowStart: scheduled === null ? null : new Date(scheduled - early * 60 * 1000).toISOString(),
    windowEnd: scheduled === null ? null : new Date(scheduled + (duration + late) * 60 * 1000).toISOString(),
    sessionStart: startMs === null ? null : new Date(startMs).toISOString(),
    sessionDeadline: resolvedDeadlineMs === null ? null : new Date(resolvedDeadlineMs).toISOString(),
  };
}

function buildDecision({
  allowed,
  code,
  reason,
  status,
  sessionStatus,
  scheduleStatus,
  connectionStatus = 'DISCONNECTED',
  reentryStatus,
  windowState = 'NOT_APPLICABLE',
  type = null,
  role = null,
  referenceId = null,
  sessionType = null,
  rawStatus = null,
  window = null,
}) {
  return {
    allowed,
    code,
    reason,
    status,
    sessionStatus: sessionStatus || status,
    scheduleStatus: scheduleStatus || deriveScheduleStatus(rawStatus),
    connectionStatus,
    reentryStatus,
    rawStatus,
    type,
    role,
    referenceId,
    ...(type === 'expert_interview' && referenceId ? { bookingId: referenceId } : {}),
    ...(type === 'live_connect' && referenceId ? { requestId: referenceId } : {}),
    ...(type === 'ai_practice' && referenceId ? { sessionId: referenceId } : {}),
    sessionType,
    joinEligibility: {
      eligible: Boolean(allowed),
      code,
      reason,
    },
    reentry: {
      authorized: Boolean(allowed),
      status: reentryStatus,
      code,
      reason,
    },
    windowValidity: {
      valid: Boolean(allowed),
      state: windowState,
      ...(window || {}),
    },
    window,
  };
}

function denyDecision({
  code,
  reason,
  status = 'EXPIRED',
  sessionStatus = null,
  scheduleStatus = null,
  connectionStatus = 'DISCONNECTED',
  reentryStatus = null,
  windowState = 'NOT_APPLICABLE',
  type = null,
  role = null,
  referenceId = null,
  sessionType = null,
  rawStatus = null,
  window = null,
}) {
  const resolvedReentryStatus = reentryStatus || (
    ['WINDOW_EXPIRED', 'SESSION_EXPIRED', 'NOT_FOUND'].includes(code)
      ? 'EXPIRED'
      : 'NOT_AUTHORIZED'
  );

  return buildDecision({
    allowed: false,
    code,
    reason,
    status,
    sessionStatus: sessionStatus || (status === 'EXPIRED' ? 'SCHEDULED' : status),
    scheduleStatus,
    connectionStatus,
    reentryStatus: resolvedReentryStatus,
    windowState,
    type,
    role,
    referenceId,
    ...(type === 'expert_interview' && referenceId ? { bookingId: referenceId } : {}),
    ...(type === 'live_connect' && referenceId ? { requestId: referenceId } : {}),
    ...(type === 'ai_practice' && referenceId ? { sessionId: referenceId } : {}),
    sessionType,
    rawStatus,
    window,
  });
}

function allowDecision({
  status,
  sessionStatus = null,
  scheduleStatus = null,
  connectionStatus = 'DISCONNECTED',
  windowState = 'OPEN',
  type = null,
  role = null,
  referenceId = null,
  sessionType = null,
  rawStatus = null,
  window = null,
  reason = 'Re-entry authorized.',
  code = 'AUTHORIZED',
}) {
  return buildDecision({
    allowed: true,
    code,
    reason,
    status,
    sessionStatus: sessionStatus || status,
    scheduleStatus,
    connectionStatus,
    reentryStatus: 'AUTHORIZED',
    windowState,
    type,
    role,
    referenceId,
    ...(type === 'expert_interview' && referenceId ? { bookingId: referenceId } : {}),
    ...(type === 'live_connect' && referenceId ? { requestId: referenceId } : {}),
    ...(type === 'ai_practice' && referenceId ? { sessionId: referenceId } : {}),
    sessionType,
    rawStatus,
    window,
  });
}

async function getDurableRoomState(roomId) {
  try {
    return await mysqlService.queryOne(
      `SELECT room_id, session_type, reference_id, lifecycle_status,
              disconnected_user_id, disconnected_at, grace_expires_at,
              started_at, completed_at, extension_minutes
       FROM live_room_states WHERE room_id = ?`,
      [roomId]
    );
  } catch (err) {
    logger.warn(`Failed to load durable live room state for ${roomId}: ${err.message}`);
    return null;
  }
}

function evaluateInterviewRequest({ liveReq, userId, admin, durable }) {
  const status = liveReq.status;
  const isFresher = liveReq.fresher_id === userId;
  const isRecruiter = liveReq.assigned_recruiter_id === userId;
  const role = isFresher ? 'fresher' : isRecruiter ? 'recruiter' : admin ? 'admin' : null;
  const connectionStatus = deriveConnectionStatus(durable);
  const common = {
    type: 'live_connect',
    role,
    referenceId: liveReq.id,
    sessionType: 'live_connect',
    rawStatus: status,
    scheduleStatus: deriveScheduleStatus(status),
    connectionStatus,
  };

  if (!isFresher && !isRecruiter && !admin) {
    return denyDecision({
      ...common,
      status: 'CANCELLED',
      sessionStatus: status === 'in_progress' ? 'ACTIVE' : 'SCHEDULED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'NOT_APPLICABLE',
      code: 'FORBIDDEN',
      reason: 'Unauthorized: You are not an assigned participant for this interview room',
    });
  }

  if (status === 'completed') {
    return denyDecision({
      ...common,
      status: 'COMPLETED',
      sessionStatus: 'COMPLETED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      code: 'INTERVIEW_COMPLETED',
      reason: 'This live interview has been completed and concluded. Re-entry is no longer permitted.',
    });
  }

  if (['cancelled', 'expired', 'no_match'].includes(status)) {
    return denyDecision({
      ...common,
      status: status === 'expired' ? 'EXPIRED' : 'CANCELLED',
      sessionStatus: 'CANCELLED',
      reentryStatus: status === 'expired' ? 'EXPIRED' : 'NOT_AUTHORIZED',
      windowState: status === 'expired' ? 'EXPIRED' : 'TERMINAL',
      code: status === 'expired' ? 'SESSION_EXPIRED' : 'INTERVIEW_CANCELLED',
      reason: `This interview has been ${status}. Re-entry is not permitted.`,
    });
  }

  if (status === 'accepted' || status === 'in_progress') {
    const active = status === 'in_progress' || Boolean(toTime(durable?.started_at));
    return allowDecision({
      ...common,
      status: active ? 'ACTIVE' : 'SCHEDULED',
      sessionStatus: active ? 'ACTIVE' : 'SCHEDULED',
      windowState: active ? 'ACTIVE_SESSION' : 'OPEN',
      reason: active
        ? 'Re-entry authorized for the active interview.'
        : 'Join authorized within the interview request.',
      window: null,
    });
  }

  return denyDecision({
    ...common,
    status: 'SCHEDULED',
    sessionStatus: 'SCHEDULED',
    reentryStatus: 'NOT_AUTHORIZED',
    windowState: 'NOT_OPEN_YET',
    code: 'INTERVIEW_NOT_READY',
    reason: 'This interview is not ready to join yet.',
  });
}

function evaluateExpertBooking({ booking, userId, admin, durable }) {
  const status = booking.status;
  const isCandidate = booking.candidate_id === userId;
  const isInterviewer = booking.interviewer_user_id === userId;
  const role = isCandidate ? 'fresher' : isInterviewer ? 'recruiter' : admin ? 'admin' : null;
  const connectionStatus = deriveConnectionStatus(durable);
  const common = {
    type: 'expert_interview',
    role,
    referenceId: booking.id,
    sessionType: 'expert_interview',
    rawStatus: status,
    scheduleStatus: deriveScheduleStatus(status),
    connectionStatus,
  };

  if (!isCandidate && !isInterviewer && !admin) {
    return denyDecision({
      ...common,
      status: 'CANCELLED',
      sessionStatus: status === 'in_progress' ? 'ACTIVE' : 'SCHEDULED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'NOT_APPLICABLE',
      code: 'FORBIDDEN',
      reason: 'Unauthorized: You are not an assigned participant for this interview room',
    });
  }

  if (status === 'completed') {
    return denyDecision({
      ...common,
      status: 'COMPLETED',
      sessionStatus: 'COMPLETED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      code: 'INTERVIEW_COMPLETED',
      reason: 'This expert interview has been completed and concluded. Re-entry is no longer permitted.',
    });
  }

  if (['rejected', 'cancelled', 'no_show'].includes(status)) {
    return denyDecision({
      ...common,
      status: 'CANCELLED',
      sessionStatus: 'CANCELLED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      code: 'INTERVIEW_CANCELLED',
      reason: `This interview has been ${status.replace(/_/g, ' ')}. Re-entry is not permitted.`,
    });
  }

  if (status === 'reschedule_requested') {
    return denyDecision({
      ...common,
      status: 'SCHEDULED',
      sessionStatus: 'SCHEDULED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'NOT_OPEN_YET',
      code: 'INTERVIEW_NOT_READY',
      reason: 'This interview is currently being rescheduled. Please refresh once the updated slot is confirmed.',
    });
  }

  const duration = Number(booking.duration_minutes) || 45;
  const extension = Number(durable?.extension_minutes) || 0;
  const scheduledAt = toTime(booking.scheduled_at);
  const durableStart = toTime(durable?.started_at);
  const bookingStart = toTime(booking.started_at);
  const startedAt = bookingStart ?? durableStart;

  // A session with an active status or recorded start timestamp is governed by
  // its active session deadline rather than the initial unstarted join window.
  // We never use booking.updated_at because unrelated writes (e.g. private notes)
  // would otherwise extend the deadline indefinitely.
  const isActive = status === 'in_progress' || (status === 'accepted' && startedAt !== null);

  if (isActive) {
    const effectiveStart = startedAt ?? scheduledAt;
    const deadlineAnchor =
      scheduledAt !== null && effectiveStart !== null
        ? Math.max(scheduledAt, effectiveStart)
        : (effectiveStart ?? scheduledAt);
    const sessionDeadlineMs =
      deadlineAnchor === null
        ? null
        : deadlineAnchor + (duration + extension + SESSION_GRACE_MINUTES()) * 60 * 1000;
    const window = buildWindow(scheduledAt, duration, extension, effectiveStart, sessionDeadlineMs);

    if (admin) {
      return allowDecision({
        ...common,
        status: 'ACTIVE',
        sessionStatus: 'ACTIVE',
        windowState: 'ACTIVE_SESSION',
        reason: 'Supervisory override: re-entry authorized for the active interview.',
        window,
      });
    }

    if (sessionDeadlineMs === null || Date.now() > sessionDeadlineMs) {
      return denyDecision({
        ...common,
        status: 'EXPIRED',
        sessionStatus: 'ACTIVE',
        reentryStatus: 'EXPIRED',
        windowState: 'EXPIRED',
        code: 'SESSION_EXPIRED',
        reason: 'The interview session duration and grace period have expired. Re-entry is no longer permitted.',
        window,
      });
    }

    return allowDecision({
      ...common,
      status: 'ACTIVE',
      sessionStatus: 'ACTIVE',
      windowState: 'ACTIVE_SESSION',
      reason: 'Re-entry authorized for the active interview.',
      window,
    });
  }

  const window = buildWindow(scheduledAt, duration, extension, null, null);

  if (status === 'accepted') {
    if (admin) {
      return allowDecision({
        ...common,
        status: 'SCHEDULED',
        sessionStatus: 'SCHEDULED',
        windowState: 'OPEN',
        reason: 'Supervisory override: join authorized.',
        window,
      });
    }

    const now = Date.now();
    const windowStartMs = window.windowStart ? new Date(window.windowStart).getTime() : null;
    const windowEndMs = window.windowEnd ? new Date(window.windowEnd).getTime() : null;

    if (windowStartMs !== null && now < windowStartMs) {
      return denyDecision({
        ...common,
        status: 'SCHEDULED',
        sessionStatus: 'SCHEDULED',
        reentryStatus: 'NOT_AUTHORIZED',
        windowState: 'NOT_OPEN_YET',
        code: 'INTERVIEW_NOT_STARTED',
        reason: `This interview cannot be started yet. The room opens ${EARLY_BUFFER_MINUTES()} minutes prior to the scheduled start time.`,
        window,
      });
    }

    if (windowEndMs !== null && now > windowEndMs) {
      return denyDecision({
        ...common,
        status: 'EXPIRED',
        sessionStatus: 'SCHEDULED',
        reentryStatus: 'EXPIRED',
        windowState: 'EXPIRED',
        code: 'WINDOW_EXPIRED',
        reason: 'The scheduled window for this interview has expired.',
        window,
      });
    }

    return allowDecision({
      ...common,
      status: 'SCHEDULED',
      sessionStatus: 'SCHEDULED',
      windowState: 'OPEN',
      reason: 'Join authorized within the scheduled window.',
      window,
    });
  }

  return denyDecision({
    ...common,
    status: 'SCHEDULED',
    sessionStatus: 'SCHEDULED',
    reentryStatus: 'NOT_AUTHORIZED',
    windowState: 'NOT_OPEN_YET',
    code: 'INTERVIEW_NOT_READY',
    reason: 'This interview is not ready to join yet.',
    window,
  });
}

function evaluateAISession({ aiSession, userId, userContext, admin, durable }) {
  const status = aiSession.status;
  const userMongoId = userContext?.mongoId?.toString() || userId?.toString();
  const sessionOwner = aiSession.userId?.toString();
  const isOwner = sessionOwner === userMongoId || sessionOwner === userId?.toString();
  const role = isOwner ? 'fresher' : admin ? 'admin' : null;
  const connectionStatus = deriveConnectionStatus(durable);
  const common = {
    type: 'ai_practice',
    role,
    referenceId: aiSession._id.toString(),
    sessionType: 'ai_practice',
    rawStatus: status,
    scheduleStatus: deriveScheduleStatus(status),
    connectionStatus,
  };

  if (!isOwner && !admin) {
    return denyDecision({
      ...common,
      status: 'CANCELLED',
      sessionStatus: status === 'in_progress' ? 'ACTIVE' : 'SCHEDULED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'NOT_APPLICABLE',
      code: 'FORBIDDEN',
      reason: 'Unauthorized: You are not authorized for this practice room',
    });
  }

  if (status === 'completed') {
    return denyDecision({
      ...common,
      status: 'COMPLETED',
      sessionStatus: 'COMPLETED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      code: 'INTERVIEW_COMPLETED',
      reason: 'This AI practice interview has been completed. Re-entry is no longer permitted.',
    });
  }

  if (status === 'cancelled') {
    return denyDecision({
      ...common,
      status: 'CANCELLED',
      sessionStatus: 'CANCELLED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      code: 'INTERVIEW_CANCELLED',
      reason: 'This AI practice interview was cancelled.',
    });
  }

  const active = status === 'in_progress';
  return allowDecision({
    ...common,
    status: active ? 'ACTIVE' : 'SCHEDULED',
    sessionStatus: active ? 'ACTIVE' : 'SCHEDULED',
    windowState: active ? 'ACTIVE_SESSION' : 'OPEN',
    reason: 'Re-entry authorized for this practice session.',
    window: null,
  });
}

/**
 * Single authoritative join and re-entry decision for a live interview room.
 */
async function evaluateLiveAccess({ userId, userContext = {}, roomId }) {
  if (!roomId) {
    return denyDecision({
      code: 'BAD_REQUEST',
      reason: 'roomId is required to join an interview room',
      status: 'EXPIRED',
      sessionStatus: 'CANCELLED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'NOT_APPLICABLE',
    });
  }

  const admin = isAdminUser(userContext);
  const durable = await getDurableRoomState(roomId);
  const connectionStatus = deriveConnectionStatus(durable);

  if (durable && (durable.lifecycle_status === 'COMPLETED' || durable.lifecycle_status === 'CANCELLED')) {
    const status = durable.lifecycle_status === 'COMPLETED' ? 'COMPLETED' : 'CANCELLED';
    return denyDecision({
      code: status === 'COMPLETED' ? 'INTERVIEW_COMPLETED' : 'INTERVIEW_CANCELLED',
      reason: status === 'COMPLETED'
        ? 'This live interview has been completed and concluded. Re-entry is no longer permitted.'
        : 'This interview has been cancelled. Re-entry is not permitted.',
      status,
      sessionStatus: status,
      scheduleStatus: status,
      connectionStatus: 'DISCONNECTED',
      reentryStatus: 'NOT_AUTHORIZED',
      windowState: 'TERMINAL',
      sessionType: durable.session_type,
      referenceId: durable.reference_id,
      rawStatus: status.toLowerCase(),
    });
  }

  try {
    const liveReq = await mysqlService.queryOne(
      `SELECT id, fresher_id, assigned_recruiter_id, status, created_at, updated_at
       FROM interview_requests WHERE room_id = ?`,
      [roomId]
    );
    if (liveReq) return evaluateInterviewRequest({ liveReq, userId, admin, durable });
  } catch (err) {
    logger.warn(`Error evaluating live interview request for room ${roomId}: ${err.message}`);
  }

  try {
    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );
    if (booking) return evaluateExpertBooking({ booking, userId, admin, durable });
  } catch (err) {
    logger.warn(`Error evaluating expert booking for room ${roomId}: ${err.message}`);
  }

  try {
    const aiSession = await LiveInterviewSession.findOne({ roomId });
    if (aiSession) return evaluateAISession({ aiSession, userId, userContext, admin, durable });
  } catch (err) {
    logger.warn(`Error evaluating AI practice session for room ${roomId}: ${err.message}`);
  }

  return denyDecision({
    code: 'NOT_FOUND',
    reason: 'Interview room not found or session has expired',
    status: 'EXPIRED',
    sessionStatus: 'CANCELLED',
    scheduleStatus: 'NOT_FOUND',
    connectionStatus,
    reentryStatus: 'EXPIRED',
    windowState: 'EXPIRED',
  });
}

module.exports = {
  evaluateLiveAccess,
  buildWindow,
  deriveConnectionStatus,
  EARLY_BUFFER_MINUTES,
  LATE_BUFFER_MINUTES,
  SESSION_GRACE_MINUTES,
};
