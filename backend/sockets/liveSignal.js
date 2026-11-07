const { Server } = require('socket.io');
const crypto = require('crypto');
const env = require('../config/env');
const { validateOrigin } = require('../config/cors');
const supabaseService = require('../services/supabase.service');
const userSyncService = require('../services/userSync.service');
const mysqlService = require('../services/mysql.service');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const logger = require('../utils/logger');

// Disconnect grace timers: map of `${roomId}:${userId}` -> NodeJS.Timeout
const disconnectTimers = new Map();
// Room lifecycles: map of `roomId` -> { status: 'SCHEDULED' | 'ACTIVE' | 'TEMPORARILY_DISCONNECTED' | 'COMPLETED' | 'CANCELLED', updatedAt: Date }
const roomLifecycles = new Map();
let ioInstance = null;

/**
 * Canonical Room Lifecycle States
 */
const ROOM_LIFECYCLE = {
  SCHEDULED: 'SCHEDULED',
  ACTIVE: 'ACTIVE',
  TEMPORARILY_DISCONNECTED: 'TEMPORARILY_DISCONNECTED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

/**
 * Verifies if the connecting user is an authorized participant for the given roomId.
 * Checks both on-demand recruiter requests (MySQL) and AI practice sessions (MongoDB).
 * Admins are permitted to join any room for moderation/supervision.
 */
async function verifyRoomAccess(user, roomId) {
  if (!roomId) {
    return { allowed: false, reason: 'roomId is required to join an interview room', code: 'BAD_REQUEST' };
  }

  const isAdmin = user.role === 'ADMIN' || (user.roles && user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r)));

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
      `SELECT b.id, b.candidate_id, b.interviewer_id, b.status, ip.user_id AS interviewer_user_id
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
        if (booking.status === 'accepted') {
          await mysqlService.query(
            "UPDATE interviewer_bookings SET status = 'in_progress', started_at = CURRENT_TIMESTAMP WHERE id = ?",
            [booking.id]
          );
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

      // Check and cancel any 30s disconnection grace period timer (AC-VID-5)
      const reconnectKey = `${roomId}:${socket.user.id}`;
      if (disconnectTimers.has(reconnectKey)) {
        clearTimeout(disconnectTimers.get(reconnectKey));
        disconnectTimers.delete(reconnectKey);
        roomLifecycles.set(roomId, {
          status: ROOM_LIFECYCLE.ACTIVE,
          updatedAt: new Date(),
        });
        socket.to(roomId).emit('peer-reconnected', {
          userId: socket.user.id,
          name: socket.user.name,
          role: authResult.role,
          socketId: socket.id,
          roomStatus: ROOM_LIFECYCLE.ACTIVE,
        });
        logger.info(`Participant ${socket.user.email} reconnected to room ${roomId} within grace period.`);
      } else {
        roomLifecycles.set(roomId, {
          status: ROOM_LIFECYCLE.ACTIVE,
          updatedAt: new Date(),
        });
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

    socket.on('end-interview', async () => {
      if (!socket.roomId) return;
      const roomId = socket.roomId;
      roomLifecycles.set(roomId, {
        status: ROOM_LIFECYCLE.COMPLETED,
        updatedAt: new Date(),
      });

      try {
        await mysqlService.query(
          "UPDATE interview_requests SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE room_id = ?",
          [roomId]
        );
        await LiveInterviewSession.updateOne(
          { roomId },
          { $set: { status: INTERVIEW_STATUS.COMPLETED, completedAt: new Date() } }
        );
      } catch (err) {
        logger.warn(`Failed to update interview status on end: ${err.message}`);
      }
      io.to(roomId).emit('interview-ended', {
        roomId,
        endedBy: socket.user.name,
      });
    });

    // ==========================================
    // LEAVE & DISCONNECT WITH 30s GRACE (AC-VID-5)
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

    socket.on('disconnect', () => {
      if (socket.roomId && socket.user) {
        const roomId = socket.roomId;
        const userId = socket.user.id;
        const userName = socket.user.name;
        const key = `${roomId}:${userId}`;

        roomLifecycles.set(roomId, {
          status: ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
          updatedAt: new Date(),
        });

        // Notify room that participant disconnected, starting 30s grace window
        socket.to(roomId).emit('peer-disconnected', {
          socketId: socket.id,
          userId,
          name: userName,
          graceSeconds: 30,
          roomStatus: ROOM_LIFECYCLE.TEMPORARILY_DISCONNECTED,
        });

        const timer = setTimeout(() => {
          disconnectTimers.delete(key);
          io.to(roomId).emit('peer-left', {
            socketId: socket.id,
            userId,
            name: userName,
            reason: 'grace_period_expired',
          });
          logger.info(`Grace period expired for user ${userId} in room ${roomId}. Peer marked as left.`);
        }, 30000);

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
attachLiveSignal.ROOM_LIFECYCLE = ROOM_LIFECYCLE;
attachLiveSignal.roomLifecycles = roomLifecycles;

module.exports = attachLiveSignal;
module.exports.attachLiveSignal = attachLiveSignal;
module.exports.disconnectUserSockets = disconnectUserSockets;
module.exports.sendUserPush = sendUserPush;
module.exports.verifyRoomAccess = verifyRoomAccess;
module.exports.ROOM_LIFECYCLE = ROOM_LIFECYCLE;
module.exports.roomLifecycles = roomLifecycles;
