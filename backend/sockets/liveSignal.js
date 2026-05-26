const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const env = require('../config/env');
const User = require('../models/User');
const logger = require('../utils/logger');

function attachLiveSignal(server) {
  const io = new Server(server, {
    cors: {
      origin: env.CLIENT_URL,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.on('connection', async (socket) => {
    const { token } = socket.handshake.auth || {};
    if (!token) {
      socket.emit('socket-error', 'Authentication token is required for live signaling');
      socket.disconnect(true);
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select('-password');
      if (!user) {
        throw new Error('User not found');
      }
      socket.user = user;
    } catch (error) {
      socket.emit('socket-error', 'Invalid or expired auth token');
      socket.disconnect(true);
      return;
    }

    logger.info(`Socket connected: ${socket.id} for user ${socket.user.email}`);

    socket.on('join-room', ({ roomId }) => {
      if (!roomId) {
        return socket.emit('socket-error', 'roomId is required to join a live interview room');
      }
      socket.join(roomId);
      socket.roomId = roomId;
      socket.emit('joined-room', { roomId });
      socket.to(roomId).emit('peer-joined', {
        socketId: socket.id,
        user: { id: socket.user._id, name: socket.user.name },
      });
    });

    socket.on('signal-offer', (payload) => {
      if (!socket.roomId) return;
      socket.to(socket.roomId).emit('signal-offer', { ...payload, senderId: socket.id });
    });

    socket.on('signal-answer', (payload) => {
      if (!socket.roomId) return;
      socket.to(socket.roomId).emit('signal-answer', { ...payload, senderId: socket.id });
    });

    socket.on('signal-candidate', (payload) => {
      if (!socket.roomId) return;
      socket.to(socket.roomId).emit('signal-candidate', { ...payload, senderId: socket.id });
    });

    socket.on('leave-room', () => {
      if (socket.roomId) {
        socket.leave(socket.roomId);
        socket.to(socket.roomId).emit('peer-left', { socketId: socket.id });
      }
    });

    socket.on('disconnect', () => {
      if (socket.roomId) {
        socket.to(socket.roomId).emit('peer-left', { socketId: socket.id });
      }
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });
}

module.exports = attachLiveSignal;
