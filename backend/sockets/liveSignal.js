const { Server } = require('socket.io');
const crypto = require('crypto');
const env = require('../config/env');
const { validateOrigin } = require('../config/cors');
const supabaseService = require('../services/supabase.service');
const userSyncService = require('../services/userSync.service');
const mysqlService = require('../services/mysql.service');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const { INTERVIEW_STATUS } = require('../utils/constants');
const logger = require('../utils/logger');

// Disconnect grace timers: map of `${roomId}:${userId}` -> NodeJS.Timeout
const disconnectTimers = new Map();
// Room lifecycles: map of `roomId` -> { status: 'SCHEDULED' | 'ACTIVE' | 'TEMPORARILY_DISCONNECTED' | 'DISCONNECTED' | 'COMPLETED' | 'CANCELLED', updatedAt: Date }
const roomLifecycles = new Map();
let ioInstance = null;

/**
 * Canonical Room Lifecycle States
 */
const ROOM_LIFECYCLE = {
  SCHEDULED: 'SCHEDULED',
  ACTIVE: 'ACTIVE',
  TEMPORARILY_DISCONNECTED: 'TEMPORARILY_DISCONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

/**
 * Helper to get durable room state from MySQL live_room_states
 */
async function getDurableRoomState(roomId) {
  try {
    const row = await mysqlService.queryOne(
      `SELECT room_id, session_type, reference_id, lifecycle_status,
              disconnected_user_id, disconnected_at, grace_expires_at,
              started_at, completed_at, extension_minutes, session_notes,
              notes_sync_status, notes_version
       FROM live_room_states WHERE room_id = ?`,
      [roomId]
    );
    if (!row) return null;
    const is_grace_active = row.grace_expires_at
      ? (new Date(row.grace_expires_at).getTime() > Date.now() ? 1 : 0)
      : 0;
    return { ...row, is_grace_active };
  } catch (err) {
    logger.warn(`Failed to query live_room_states for room ${roomId}: ${err.message}`);
    return null;
  }
}

/**
 * Sweeps and marks expired grace periods atomically across all instances.
 * Uses atomic conditional updates (affectedRows === 1) so only one instance
 * can successfully claim the expiration transition and emit peer-left.
 */
async function cleanExpiredGracePeriods() {
  try {
    const now = new Date();
    const expiredRooms = await mysqlService.query(
      `SELECT room_id, disconnected_user_id
       FROM live_room_states
       WHERE lifecycle_status = 'TEMPORARILY_DISCONNECTED'
         AND grace_expires_at <= ?`,
      [now]
    );

    let claimedCount = 0;
    if (expiredRooms && expiredRooms.length > 0) {
      for (const row of expiredRooms) {
        // Atomic conditional update: only the instance that affects 1 row wins
        const updateRes = await mysqlService.query(
          `UPDATE live_room_states
           SET lifecycle_status = 'DISCONNECTED'
           WHERE room_id = ?
             AND lifecycle_status = 'TEMPORARILY_DISCONNECTED'
             AND grace_expires_at <= ?`,
          [row.room_id, now]
        );

        if (updateRes && updateRes.affectedRows === 1) {
          claimedCount++;
          roomLifecycles.set(row.room_id, {
            status: ROOM_LIFECYCLE.DISCONNECTED,
            updatedAt: new Date(),
          });

          if (ioInstance) {
            ioInstance.to(row.room_id).emit('peer-left', {
              userId: row.disconnected_user_id,
              reason: 'grace_period_expired',
              roomStatus: ROOM_LIFECYCLE.DISCONNECTED,
            });
          }
        }
      }
    }
    return claimedCount;
  } catch (err) {
    logger.warn(`Failed to clean expired grace periods: ${err.message}`);
    return 0;
  }
}

/**
 * Verifies if the connecting user is an authorized participant for the given roomId.
 * Checks durable room states, on-demand recruiter requests (MySQL),
 * expert bookings (MySQL), and AI practice sessions (MongoDB).
 * Enforces scheduling windows for future bookings and admin supervisory overrides.
 */
async function verifyRoomAccess(user, roomId) {
  if (!roomId) {
    return { allowed: false, reason: 'roomId is required to join an interview room', code: 'BAD_REQUEST' };
  }

  const isAdmin = user.role === 'ADMIN' || (user.roles && user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

  // 0. Pre-flight check against durable live_room_states
  try {
    const durableState = await mysqlService.queryOne(
      'SELECT lifecycle_status FROM live_room_states WHERE room_id = ?',
      [roomId]
    );
    if (durableState) {
      if (durableState.lifecycle_status === ROOM_LIFECYCLE.COMPLETED) {
        return {
          allowed: false,
          reason: 'This live interview has been completed and concluded. Re-entry is no longer permitted.',
          code: 'INTERVIEW_COMPLETED',
        };
      }
      if (durableState.lifecycle_status === ROOM_LIFECYCLE.CANCELLED) {
        return {
          allowed: false,
          reason: 'This interview has been cancelled. Re-entry is not permitted.',
          code: 'INTERVIEW_CANCELLED',
        };
      }
    }
  } catch (err) {
    logger.warn(`Pre-flight check error in live_room_states: ${err.message}`);
  }

  // 1. Check MySQL interview_requests (On-Demand Recruiter - Fresher live interview)
  try {
    const liveReq = await mysqlService.queryOne(
      'SELECT id, fresher_id, assigned_recruiter_id, status FROM interview_requests WHERE room_id = ?',
      [roomId]
    );

    if (liveReq) {
      // Re-entry authorization: verify status is still eligible
      if (liveReq.status === 'completed') {
        return {
          allowed: false,
          reason: 'This live interview has been completed and concluded. Re-entry is no longer permitted.',
          code: 'INTERVIEW_COMPLETED',
        };
      }

      if (['cancelled', 'expired', 'no_match'].includes(liveReq.status)) {
        return {
          allowed: false,
          reason: `This interview has been ${liveReq.status}. Re-entry is not permitted.`,
          code: 'INTERVIEW_CANCELLED',
        };
      }

      const isFresher = liveReq.fresher_id === user.id;
      const isRecruiter = liveReq.assigned_recruiter_id === user.id;

      if (isFresher || isRecruiter || isAdmin) {
        // Automatically transition 'accepted' request to 'in_progress'
        if (liveReq.status === 'accepted') {
          await mysqlService.query(
            "UPDATE interview_requests SET status = 'in_progress' WHERE id = ?",
            [liveReq.id]
          );
        }

        // Persist ACTIVE state to live_room_states
        try {
          await mysqlService.query(
            `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
             VALUES (?, 'live_connect', ?, 'ACTIVE', CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
               lifecycle_status = IF(lifecycle_status = 'COMPLETED', 'COMPLETED', 'ACTIVE'),
               started_at = IF(started_at IS NULL, CURRENT_TIMESTAMP, started_at)`,
            [roomId, liveReq.id]
          );
        } catch (dbErr) {
          logger.warn(`Failed to record active live_room_state for connect room ${roomId}: ${dbErr.message}`);
        }

        return {
          allowed: true,
          type: 'live_connect',
          role: isFresher ? 'fresher' : (isRecruiter ? 'recruiter' : 'admin'),
          requestId: liveReq.id,
        };
      } else {
        return {
          allowed: false,
          reason: 'Unauthorized: You are not an assigned participant for this interview room',
          code: 'FORBIDDEN',
        };
      }
    }
  } catch (err) {
    logger.warn(`Error verifying room access in MySQL: ${err.message}`);
  }

  // 1b. Check MySQL interviewer_bookings (Expert Interviewer - Candidate 1-on-1)
  try {
    const booking = await mysqlService.queryOne(
      `SELECT b.id, b.candidate_id, b.interviewer_id, b.status, b.scheduled_at, b.duration_minutes,
              ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.room_id = ?`,
      [roomId]
    );

    if (booking) {
      if (booking.status === 'completed') {
        return {
          allowed: false,
          reason: 'This expert interview has been completed and concluded. Re-entry is no longer permitted.',
          code: 'INTERVIEW_COMPLETED',
        };
      }

      if (['rejected', 'cancelled', 'no_show'].includes(booking.status)) {
        return {
          allowed: false,
          reason: `This interview has been ${booking.status}. Re-entry is not permitted.`,
          code: 'INTERVIEW_CANCELLED',
        };
      }

      const isCandidate = booking.candidate_id === user.id;
      const isInterviewer = booking.interviewer_user_id === user.id;

      if (isCandidate || isInterviewer || isAdmin) {
        // Scheduling window enforcement:
        // Window is [-earlyBuffer min before scheduled_at, duration_minutes + lateBuffer min after scheduled_at].
        // Admins possess supervisory override capability.
        if (!isAdmin && booking.scheduled_at) {
          const scheduledTime = new Date(booking.scheduled_at).getTime();
          const durationMinutes = booking.duration_minutes || 45;
          const earlyBuffer = env.INTERVIEW_EARLY_JOIN_BUFFER_MINUTES || 15;
          const lateBuffer = env.INTERVIEW_LATE_JOIN_BUFFER_MINUTES || 60;
          const windowStart = scheduledTime - earlyBuffer * 60 * 1000;
          const windowEnd = scheduledTime + (durationMinutes + lateBuffer) * 60 * 1000;
          const now = Date.now();

          if (booking.status === 'accepted') {
            if (now < windowStart) {
              return {
                allowed: false,
                reason: `This interview cannot be started yet. The room opens ${earlyBuffer} minutes prior to the scheduled start time.`,
                code: 'INTERVIEW_NOT_STARTED',
              };
            }
            if (now > windowEnd) {
              return {
                allowed: false,
                reason: 'The scheduled window for this interview has expired.',
                code: 'WINDOW_EXPIRED',
              };
            }
          } else if (booking.status === 'in_progress') {
            // For in_progress sessions, verify late boundary hasn't lapsed
            if (now > windowEnd) {
              return {
                allowed: false,
                reason: 'The scheduled window for this interview has expired.',
                code: 'WINDOW_EXPIRED',
              };
            }
          }
        }

        if (booking.status === 'accepted') {
          await mysqlService.query(
            "UPDATE interviewer_bookings SET status = 'in_progress', started_at = CURRENT_TIMESTAMP WHERE id = ?",
            [booking.id]
          );
        }

        // Persist ACTIVE state to live_room_states
        try {
          await mysqlService.query(
            `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
             VALUES (?, 'expert_interview', ?, 'ACTIVE', CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
               lifecycle_status = IF(lifecycle_status = 'COMPLETED', 'COMPLETED', 'ACTIVE'),
               started_at = IF(started_at IS NULL, CURRENT_TIMESTAMP, started_at)`,
            [roomId, booking.id]
          );
        } catch (dbErr) {
          logger.warn(`Failed to record active live_room_state for expert room ${roomId}: ${dbErr.message}`);
        }

        return {
          allowed: true,
          type: 'expert_interview',
          role: isCandidate ? 'fresher' : (isInterviewer ? 'recruiter' : 'admin'),
          bookingId: booking.id,
        };
      } else {
        return {
          allowed: false,
          reason: 'Unauthorized: You are not an assigned participant for this expert interview room',
          code: 'FORBIDDEN',
        };
      }
    }
  } catch (err) {
    logger.warn(`Error verifying room access in interviewer_bookings: ${err.message}`);
  }

  // 2. Check MongoDB LiveInterviewSession (AI Practice Interview)
  try {
    const aiSession = await LiveInterviewSession.findOne({ roomId });
    if (aiSession) {
      if (aiSession.status === 'completed') {
        return {
          allowed: false,
          reason: 'This AI practice interview has been completed. Re-entry is no longer permitted.',
          code: 'INTERVIEW_COMPLETED',
        };
      }

      if (aiSession.status === 'cancelled') {
        return {
          allowed: false,
          reason: 'This AI practice interview was cancelled.',
          code: 'INTERVIEW_CANCELLED',
        };
      }

      const userMongoId = user.mongoId?.toString();
      const sessionOwner = aiSession.userId?.toString();

      if (sessionOwner === userMongoId || sessionOwner === user.id || isAdmin) {
        // Persist ACTIVE state to live_room_states
        try {
          await mysqlService.query(
            `INSERT INTO live_room_states (room_id, session_type, reference_id, lifecycle_status, started_at)
             VALUES (?, 'ai_practice', ?, 'ACTIVE', CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
               lifecycle_status = IF(lifecycle_status = 'COMPLETED', 'COMPLETED', 'ACTIVE'),
               started_at = IF(started_at IS NULL, CURRENT_TIMESTAMP, started_at)`,
            [roomId, aiSession._id.toString()]
          );
        } catch (dbErr) {
          logger.warn(`Failed to record active live_room_state for AI room ${roomId}: ${dbErr.message}`);
        }

        return {
          allowed: true,
          type: 'ai_practice',
          role: 'fresher',
          sessionId: aiSession._id,
        };
      } else {
        return {
          allowed: false,
          reason: 'Unauthorized: You are not authorized for this practice room',
          code: 'FORBIDDEN',
        };
      }
    }
  } catch (err) {
    logger.warn(`Error verifying room access in MongoDB: ${err.message}`);
  }

  // 3. Neither found
  return {
    allowed: false,
    reason: 'Interview room not found or session has expired',
    code: 'NOT_FOUND',
  };
}

function attachLiveSignal(server) {
  const io = new Server(server, {
    cors: {
      origin: validateOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });
  ioInstance = io;

  // Socket authentication middleware (runs BEFORE connection event)
  io.use(async (socket, next) => {
    const { token } = socket.handshake.auth || {};
    if (!token) {
      return next(new Error('Authentication token is required for live signaling'));
    }

    try {
      const supaUser = await supabaseService.getUser(token);
      const user = await userSyncService.syncUser(supaUser);

      if (user.status === 'suspended') {
        return next(new Error('Your account has been suspended by an administrator.'));
      }

      socket.user = user;
      next();
    } catch (err) {
      return next(new Error(err.message || 'Invalid or expired auth token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id} for user ${socket.user.email} (${socket.user.id})`);

    // Automatically join user-scoped room for real-time push notifications
    if (socket.user?.id) {
      socket.join(`user:${socket.user.id}`);
    }

    // ==========================================
    // ROOM JOIN & AUTHORIZATION GATE (AC-VID-1)
    // ==========================================
    socket.on('join-room', async ({ roomId }) => {
      const authResult = await verifyRoomAccess(socket.user, roomId);

      if (!authResult.allowed) {
        logger.warn(`Blocked unauthorized socket ${socket.id} (user ${socket.user.email}) from joining room ${roomId}: ${authResult.reason}`);
        socket.emit('socket-error', authResult.reason);
        socket.emit('room-error', {
          code: authResult.code || 'FORBIDDEN',
          message: authResult.reason,
        });
        return;
      }

      // If user was previously in another room, leave it
      if (socket.roomId && socket.roomId !== roomId) {
        socket.leave(socket.roomId);
      }

      // Check and cancel any 60s disconnection grace period timer (AC-VID-5)
      const reconnectKey = `${roomId}:${socket.user.id}`;
      let wasGraceActive = false;

      if (disconnectTimers.has(reconnectKey)) {
        clearTimeout(disconnectTimers.get(reconnectKey));
        disconnectTimers.delete(reconnectKey);
        wasGraceActive = true;
      }

      // Check durable DB state across server instances / restarts
      try {
        const now = new Date();
        // Atomic reconnect transition: if in grace period, transition to ACTIVE atomically
        const reconnectClaim = await mysqlService.query(
          `UPDATE live_room_states
           SET lifecycle_status = 'ACTIVE', disconnected_user_id = NULL, disconnected_at = NULL, grace_expires_at = NULL
           WHERE room_id = ?
             AND lifecycle_status = 'TEMPORARILY_DISCONNECTED'
             AND (grace_expires_at > ? OR grace_expires_at IS NULL)`,
          [roomId, now]
        );

        if (reconnectClaim && reconnectClaim.affectedRows === 1) {
          wasGraceActive = true;
        } else {
          // If not in TEMPORARILY_DISCONNECTED state or already transitioned, ensure ACTIVE if not terminal
          await mysqlService.query(
            `UPDATE live_room_states
             SET lifecycle_status = 'ACTIVE', disconnected_user_id = NULL, disconnected_at = NULL, grace_expires_at = NULL
             WHERE room_id = ? AND lifecycle_status NOT IN ('COMPLETED', 'CANCELLED')`,
            [roomId]
          );
        }
      } catch (err) {
        logger.warn(`Error updating live_room_states on rejoin for room ${roomId}: ${err.message}`);
      }

      roomLifecycles.set(roomId, {
        status: ROOM_LIFECYCLE.ACTIVE,
        updatedAt: new Date(),
      });

      if (wasGraceActive) {
        socket.to(roomId).emit('peer-reconnected', {
          userId: socket.user.id,
          name: socket.user.name,
          role: authResult.role,
          socketId: socket.id,
          roomStatus: ROOM_LIFECYCLE.ACTIVE,
        });
        logger.info(`Participant ${socket.user.email} reconnected to room ${roomId} within grace period.`);
      }

      socket.join(roomId);
      socket.roomId = roomId;
      socket.participantRole = authResult.role;

      // Discover existing peers in this room
      const roomClients = io.sockets.adapter.rooms.get(roomId);
      const existingPeers = [];
      if (roomClients) {
        for (const sId of roomClients) {
          if (sId !== socket.id) {
            const peerSocket = io.sockets.sockets.get(sId);
            if (peerSocket?.user) {
              existingPeers.push({
                socketId: sId,
                user: {
                  id: peerSocket.user.id,
                  name: peerSocket.user.name,
                  role: peerSocket.participantRole || 'participant',
                },
              });
            }
          }
        }
      }

      socket.emit('joined-room', {
        roomId,
        role: authResult.role,
        roomStatus: ROOM_LIFECYCLE.ACTIVE,
        existingPeers,
      });

      // Announce arrival to existing peers in the room
      socket.to(roomId).emit('peer-joined', {
        socketId: socket.id,
        user: {
          id: socket.user.id,
          name: socket.user.name,
          role: authResult.role,
        },
      });

      logger.info(`User ${socket.user.email} joined room ${roomId} as ${authResult.role}. Total peers: ${existingPeers.length + 1}`);
    });

    // ==========================================
    // WEBRTC SIGNALING RELAYS (AC-VID-2)
    // ==========================================
    socket.on('signal-offer', ({ targetId, offer }) => {
      if (!socket.roomId) return;
      const payload = {
        offer,
        senderId: socket.id,
        user: { id: socket.user.id, name: socket.user.name, role: socket.participantRole },
      };
      if (targetId) {
        io.to(targetId).emit('signal-offer', payload);
      } else {
        socket.to(socket.roomId).emit('signal-offer', payload);
      }
    });

    socket.on('signal-answer', ({ targetId, answer }) => {
      if (!socket.roomId) return;
      const payload = {
        answer,
        senderId: socket.id,
        user: { id: socket.user.id, name: socket.user.name, role: socket.participantRole },
      };
      if (targetId) {
        io.to(targetId).emit('signal-answer', payload);
      } else {
        socket.to(socket.roomId).emit('signal-answer', payload);
      }
    });

    socket.on('signal-candidate', ({ targetId, candidate }) => {
      if (!socket.roomId) return;
      const payload = {
        candidate,
        senderId: socket.id,
      };
      if (targetId) {
        io.to(targetId).emit('signal-candidate', payload);
      } else {
        socket.to(socket.roomId).emit('signal-candidate', payload);
      }
    });

    // ==========================================
    // IN-ROOM MEDIA & CONTROLS (AC-VID-3)
    // ==========================================
    socket.on('media-toggle', ({ type, enabled }) => {
      if (!socket.roomId) return;
      socket.to(socket.roomId).emit('peer-media-toggled', {
        socketId: socket.id,
        userId: socket.user.id,
        type, // 'audio' | 'video' | 'screen'
        enabled,
      });
    });

    socket.on('send-chat-message', ({ text }) => {
      if (!socket.roomId || !text?.trim()) return;
      const message = {
        id: crypto.randomUUID(),
        senderId: socket.user.id,
        senderName: socket.user.name,
        senderRole: socket.participantRole,
        text: text.trim(),
        timestamp: new Date().toISOString(),
      };
      io.to(socket.roomId).emit('receive-chat-message', message);
    });

    // ==========================================
    // IN-ROOM INTERVIEWER CONSOLE EVENTS (PHASE 6.3 & 6.3.1)
    // ==========================================
    socket.on('push-question', ({ questionText, questionNumber, category, topic, difficulty }) => {
      if (!socket.roomId || !questionText?.trim()) return;

      // Validate authorization: only interviewers/recruiters/admins can push questions
      const role = socket.participantRole;
      const isAdmin = socket.user?.role === 'ADMIN' || (socket.user?.roles && socket.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));
      if (role !== 'recruiter' && !isAdmin) {
        socket.emit('socket-error', 'Only interviewers can push questions to the candidate');
        return;
      }

      const payload = {
        id: crypto.randomUUID(),
        questionText: questionText.trim(),
        questionNumber: Number(questionNumber) || 1,
        category: category || 'General',
        topic: topic || '',
        difficulty: difficulty || 'intermediate',
        pushedBy: socket.user.name,
        pushedById: socket.user.id,
        timestamp: new Date().toISOString(),
      };

      io.to(socket.roomId).emit('question-pushed', payload);
      logger.info(`Question #${payload.questionNumber} pushed to room ${socket.roomId} by ${socket.user.email}`);
    });

    socket.on('sync-timer', async ({ remainingSeconds, status }) => {
      if (!socket.roomId) return;

      // Authorize: only interviewers or admins can control the meeting timer
      const role = socket.participantRole;
      const isAdmin = socket.user?.role === 'ADMIN' || (socket.user?.roles && socket.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));
      if (role !== 'recruiter' && !isAdmin) {
        socket.emit('socket-error', 'Only interviewers can control session timer');
        return;
      }

      // Check durable room lifecycle: cannot sync timer if session is completed or cancelled
      const durableRoom = await getDurableRoomState(socket.roomId);
      if (durableRoom && (durableRoom.lifecycle_status === ROOM_LIFECYCLE.COMPLETED || durableRoom.lifecycle_status === ROOM_LIFECYCLE.CANCELLED)) {
        socket.emit('socket-error', 'Cannot modify timer for completed or cancelled interview');
        return;
      }

      // Range and type validation (Hard ceiling: 120 minutes = 7200 seconds)
      const seconds = Number(remainingSeconds);
      if (isNaN(seconds) || seconds < 0 || seconds > 7200) {
        socket.emit('socket-error', 'Invalid timer remaining seconds parameter');
        return;
      }

      const payload = {
        remainingSeconds: Math.floor(seconds),
        status: status === 'paused' ? 'paused' : 'running',
        syncedBy: socket.user.name,
        syncedById: socket.user.id,
        timestamp: new Date().toISOString(),
      };
      socket.to(socket.roomId).emit('timer-synced', payload);
    });

    socket.on('extend-timer', async ({ additionalMinutes }) => {
      if (!socket.roomId) return;
      const role = socket.participantRole;
      const isAdmin = socket.user?.role === 'ADMIN' || (socket.user?.roles && socket.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));
      if (role !== 'recruiter' && !isAdmin) {
        socket.emit('socket-error', 'Only interviewers can extend session duration');
        return;
      }

      const durableRoom = await getDurableRoomState(socket.roomId);
      if (durableRoom && (durableRoom.lifecycle_status === ROOM_LIFECYCLE.COMPLETED || durableRoom.lifecycle_status === ROOM_LIFECYCLE.CANCELLED)) {
        socket.emit('socket-error', 'Cannot extend timer for a completed or cancelled interview');
        return;
      }

      const minutes = Number(additionalMinutes);
      if (![5, 10, 15].includes(minutes)) {
        socket.emit('socket-error', 'Extension minutes must be 5, 10, or 15');
        return;
      }

      const currentExtension = durableRoom?.extension_minutes || 0;
      const MAX_EXTENSION_MINUTES = 30;
      if (currentExtension + minutes > MAX_EXTENSION_MINUTES) {
        socket.emit('socket-error', `Maximum total extension limit of ${MAX_EXTENSION_MINUTES} minutes reached`);
        return;
      }

      const newExtension = currentExtension + minutes;
      try {
        await mysqlService.query(
          'UPDATE live_room_states SET extension_minutes = ? WHERE room_id = ?',
          [newExtension, socket.roomId]
        );

        io.to(socket.roomId).emit('timer-extended', {
          additionalMinutes: minutes,
          totalExtensionMinutes: newExtension,
          extendedBy: socket.user.name,
          extendedById: socket.user.id,
          timestamp: new Date().toISOString(),
        });
        logger.info(`Session timer extended by ${minutes}m (total: ${newExtension}m) in room ${socket.roomId} by ${socket.user.email}`);
      } catch (dbErr) {
        logger.warn(`Failed to update extension_minutes for room ${socket.roomId}: ${dbErr.message}`);
        socket.emit('socket-error', 'Failed to persist timer extension');
      }
    });

    socket.on('save-notes', async ({ notes }) => {
      if (!socket.roomId) return;
      const role = socket.participantRole;
      const isAdmin = socket.user?.role === 'ADMIN' || (socket.user?.roles && socket.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));
      if (role !== 'recruiter' && !isAdmin) {
        socket.emit('socket-error', 'Only interviewers can record private notes');
        return;
      }

      const noteContent = typeof notes === 'string' ? notes : '';

      try {
        let authoritativeSaved = false;
        let targetType = 'unknown';

        // 1. Check interviewer_bookings (Expert Interview)
        const booking = await mysqlService.queryOne(
          'SELECT id FROM interviewer_bookings WHERE room_id = ?',
          [socket.roomId]
        );
        if (booking) {
          targetType = 'expert_interview';
          const res = await mysqlService.query(
            'UPDATE interviewer_bookings SET session_notes = ? WHERE id = ?',
            [noteContent, booking.id]
          );
          if (res && res.affectedRows >= 0) {
            authoritativeSaved = true;
          }
        }

        // 2. Check interview_requests (Live Connect)
        if (!authoritativeSaved && targetType === 'unknown') {
          const liveReq = await mysqlService.queryOne(
            'SELECT id FROM interview_requests WHERE room_id = ?',
            [socket.roomId]
          );
          if (liveReq) {
            targetType = 'live_connect';
            const res = await mysqlService.query(
              'UPDATE interview_requests SET recruiter_notes = ? WHERE id = ?',
              [noteContent, liveReq.id]
            );
            if (res && res.affectedRows >= 0) {
              authoritativeSaved = true;
            }
          }
        }

        // 3. Check MongoDB LiveInterviewSession (AI Practice)
        if (!authoritativeSaved && targetType === 'unknown') {
          const session = await LiveInterviewSession.findOne({ roomId: socket.roomId });
          if (session) {
            targetType = 'ai_practice';
            session.privateNotes = noteContent;
            await session.save();
            authoritativeSaved = true;
          }
        }

        // If authoritative write failed to find target or threw, never emit fake success
        if (!authoritativeSaved) {
          logger.error(`Authoritative save failed for room ${socket.roomId}: room not found or write failed`);
          socket.emit('notes-save-failed', {
            roomId: socket.roomId,
            error: 'Failed to persist notes to authoritative store',
            timestamp: new Date().toISOString(),
          });
          socket.emit('socket-error', 'Authoritative notes persistence failed');
          return;
        }

        // Authoritative store succeeded -> update mirror in live_room_states
        try {
          await mysqlService.query(
            `UPDATE live_room_states
             SET session_notes = ?, notes_sync_status = 'SYNCED', notes_version = notes_version + 1
             WHERE room_id = ?`,
            [noteContent, socket.roomId]
          );
        } catch (mirrorErr) {
          logger.warn(`Failed to update mirror live_room_states notes for room ${socket.roomId}: ${mirrorErr.message}`);
        }

        socket.emit('notes-saved', {
          success: true,
          syncStatus: 'SYNCED',
          savedAt: new Date().toISOString(),
        });
      } catch (err) {
        logger.error(`Failed to save notes for room ${socket.roomId}: ${err.message}`);
        socket.emit('notes-save-failed', {
          roomId: socket.roomId,
          error: 'Authoritative notes persistence failed: ' + err.message,
          timestamp: new Date().toISOString(),
        });
        socket.emit('socket-error', 'Failed to save notes: ' + err.message);
      }
    });

    socket.on('end-interview', async () => {
      if (!socket.roomId) return;
      const roomId = socket.roomId;
      const role = socket.participantRole;
      const isAdmin = socket.user?.role === 'ADMIN' || (socket.user?.roles && socket.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

      // In human interviews (expert_interview, live_connect), only recruiter/interviewer or admin can end
      // In AI practice sessions, the candidate is the sole participant and can end their session
      if (role !== 'recruiter' && !isAdmin) {
        const aiSession = await LiveInterviewSession.findOne({ roomId });
        if (!aiSession) {
          socket.emit('socket-error', 'Only interviewers or administrators can end this interview');
          return;
        }
      }

      roomLifecycles.set(roomId, {
        status: ROOM_LIFECYCLE.COMPLETED,
        updatedAt: new Date(),
      });

      try {
        // Persist completed status to durable live_room_states
        await mysqlService.query(
          `INSERT INTO live_room_states (room_id, lifecycle_status, completed_at)
           VALUES (?, 'COMPLETED', CURRENT_TIMESTAMP)
           ON DUPLICATE KEY UPDATE lifecycle_status = 'COMPLETED', completed_at = IF(completed_at IS NULL, CURRENT_TIMESTAMP, completed_at)`,
          [roomId]
        );

        await mysqlService.query(
          "UPDATE interviewer_bookings SET status = 'completed', completed_at = IF(completed_at IS NULL, CURRENT_TIMESTAMP, completed_at) WHERE room_id = ?",
          [roomId]
        );
        await mysqlService.query(
          "UPDATE interview_requests SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE room_id = ?",
          [roomId]
        );
        await LiveInterviewSession.updateOne(
          { roomId, status: { $ne: INTERVIEW_STATUS.COMPLETED } },
          { $set: { status: INTERVIEW_STATUS.COMPLETED, completedAt: new Date() } }
        );
      } catch (err) {
        logger.warn(`Failed to update interview status on end: ${err.message}`);
      }

      // Clear any pending disconnect grace timers for this room
      for (const [key, timer] of disconnectTimers) {
        if (key.startsWith(`${roomId}:`)) {
          clearTimeout(timer);
          disconnectTimers.delete(key);
        }
      }

      io.to(roomId).emit('interview-ended', {
        roomId,
        endedBy: socket.user.name,
        roomStatus: ROOM_LIFECYCLE.COMPLETED,
      });
    });

    // ==========================================
    // LEAVE & DISCONNECT WITH 60s GRACE (AC-VID-5)
    // ==========================================
    socket.on('leave-room', () => {
      if (socket.roomId && socket.user) {
        const roomId = socket.roomId;
        const key = `${roomId}:${socket.user.id}`;
        if (disconnectTimers.has(key)) {
          clearTimeout(disconnectTimers.get(key));
          disconnectTimers.delete(key);
        }
        socket.leave(roomId);
        socket.to(roomId).emit('peer-left', {
          socketId: socket.id,
          userId: socket.user.id,
          name: socket.user.name,
          reason: 'temporary_navigation',
        });
        socket.roomId = null;
      }
    });

    socket.on('disconnect', async () => {
      if (socket.roomId && socket.user) {
        const roomId = socket.roomId;
        const userId = socket.user.id;
        const userName = socket.user.name;
        const key = `${roomId}:${userId}`;

        roomLifecycles.set(roomId, {
          status: ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
          updatedAt: new Date(),
        });

        // Notify room that participant disconnected, starting 60s grace window
        socket.to(roomId).emit('peer-disconnected', {
          socketId: socket.id,
          userId,
          name: userName,
          graceSeconds: 60,
          roomStatus: ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
        });

        // Durable Disconnection: persist in MySQL live_room_states
        try {
          const now = new Date();
          const graceExpires = new Date(Date.now() + 60000);
          await mysqlService.query(
            `INSERT INTO live_room_states
              (room_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
             VALUES
              (?, 'TEMPORARILY_DISCONNECTED', ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              lifecycle_status = IF(lifecycle_status = 'COMPLETED', 'COMPLETED', 'TEMPORARILY_DISCONNECTED'),
              disconnected_user_id = VALUES(disconnected_user_id),
              disconnected_at = VALUES(disconnected_at),
              grace_expires_at = VALUES(grace_expires_at)`,
            [roomId, userId, now, graceExpires]
          );
        } catch (dbErr) {
          logger.warn(`Failed to persist durable disconnect state for room ${roomId}: ${dbErr.message}`);
        }

        const timer = setTimeout(async () => {
          disconnectTimers.delete(key);

          try {
            const updateRes = await mysqlService.query(
              `UPDATE live_room_states
               SET lifecycle_status = 'DISCONNECTED'
               WHERE room_id = ? AND lifecycle_status = 'TEMPORARILY_DISCONNECTED' AND grace_expires_at <= ?`,
              [roomId, new Date()]
            );

            if (updateRes && updateRes.affectedRows === 1) {
              roomLifecycles.set(roomId, {
                status: ROOM_LIFECYCLE.DISCONNECTED,
                updatedAt: new Date(),
              });

              io.to(roomId).emit('peer-left', {
                socketId: socket.id,
                userId,
                name: userName,
                reason: 'grace_period_expired',
                roomStatus: ROOM_LIFECYCLE.DISCONNECTED,
              });
              logger.info(`Grace period expired for user ${userId} in room ${roomId}. Peer marked as left.`);
            }
          } catch (dbErr) {
            logger.warn(`Failed to update expired grace state in DB for room ${roomId}: ${dbErr.message}`);
          }
        }, 60000);

        disconnectTimers.set(key, timer);
      }
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
}

/**
 * Severs active socket connections for a suspended user (AC-ADM-4).
 */
function disconnectUserSockets(userId) {
  if (!ioInstance) return 0;
  let count = 0;
  for (const [_, socket] of ioInstance.sockets.sockets) {
    if (socket.user?.id === userId) {
      socket.emit('account-suspended', {
        message: 'Your account has been suspended by an administrator.',
      });
      socket.disconnect(true);
      count++;
    }
  }
  if (count > 0) {
    logger.info(`Severed ${count} active socket connection(s) for suspended user ${userId}`);
  }
  return count;
}

/**
 * Sends a real-time push event to all connected sockets of a specific user.
 */
function sendUserPush(userId, event, payload) {
  if (!ioInstance) return false;
  ioInstance.to(`user:${userId}`).emit(event, payload);
  return true;
}

attachLiveSignal.disconnectUserSockets = disconnectUserSockets;
attachLiveSignal.sendUserPush = sendUserPush;
attachLiveSignal.verifyRoomAccess = verifyRoomAccess;
attachLiveSignal.getDurableRoomState = getDurableRoomState;
attachLiveSignal.cleanExpiredGracePeriods = cleanExpiredGracePeriods;
attachLiveSignal.ROOM_LIFECYCLE = ROOM_LIFECYCLE;
attachLiveSignal.roomLifecycles = roomLifecycles;
attachLiveSignal.disconnectTimers = disconnectTimers;

module.exports = attachLiveSignal;
module.exports.attachLiveSignal = attachLiveSignal;
module.exports.disconnectUserSockets = disconnectUserSockets;
module.exports.sendUserPush = sendUserPush;
module.exports.verifyRoomAccess = verifyRoomAccess;
module.exports.getDurableRoomState = getDurableRoomState;
module.exports.cleanExpiredGracePeriods = cleanExpiredGracePeriods;
module.exports.ROOM_LIFECYCLE = ROOM_LIFECYCLE;
module.exports.roomLifecycles = roomLifecycles;
module.exports.disconnectTimers = disconnectTimers;
