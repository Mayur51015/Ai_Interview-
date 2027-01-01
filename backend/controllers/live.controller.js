const liveService = require('../services/live.service');
const { getIceServers } = require('../config/webrtc');
const ApiResponse = require('../utils/apiResponse');

class LiveController {
  async getIceServers(req, res, next) {
    try {
      const config = getIceServers(req.user);
      return ApiResponse.success(res, 200, 'ICE servers retrieved successfully', config);
    } catch (error) {
      next(error);
    }
  }

  async createSession(req, res, next) {
    try {
      const { category, role, difficulty, totalQuestions } = req.body;
      const result = await liveService.createSession(req.user._id, {
        category,
        role,
        difficulty,
        totalQuestions,
      });
      return ApiResponse.created(res, 'Live interview session created successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async startSession(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.startSession(req.user._id, roomId);
      return ApiResponse.success(res, 200, 'Live interview started', result);
    } catch (error) {
      next(error);
    }
  }

  async submitResponse(req, res, next) {
    try {
      const { roomId } = req.params;
      const { answerText, inputMethod } = req.body;
      const result = await liveService.submitResponse(req.user._id, roomId, {
        answerText,
        inputMethod,
      });
      return ApiResponse.success(res, 200, 'Answer submitted successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async completeSession(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.completeSession(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(res, 200, 'Live interview completed successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async saveNotes(req, res, next) {
    try {
      const { roomId } = req.params;
      const { notes } = req.body;
      const result = await liveService.saveNotes(req.user.id || req.user._id, roomId, notes, req.user);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  async reconcileNotes(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.reconcileNotes(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(res, 200, 'Notes reconciled successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async getNotes(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.getNotes(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(res, 200, 'Session notes retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getSuggestedQuestions(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.getSuggestedQuestions(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(res, 200, 'Suggested questions retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async cancelSession(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.cancelSession(req.user._id, roomId);
      return ApiResponse.success(res, 200, result.message);
    } catch (error) {
      next(error);
    }
  }

  async getActiveSession(req, res, next) {
    try {
      const activeData = await liveService.getActiveSession(req.user.id || req.user._id, req.user);
      return ApiResponse.success(res, 200, 'Active interview status retrieved', activeData);
    } catch (error) {
      next(error);
    }
  }

  async getSession(req, res, next) {
    try {
      const { roomId } = req.params;
      const session = await liveService.getSession(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(res, 200, 'Live interview session retrieved', session);
    } catch (error) {
      next(error);
    }
  }

  async validateJoin(req, res, next) {
    try {
      const { roomId } = req.params;
      const result = await liveService.validateJoin(req.user.id || req.user._id, roomId, req.user);
      return ApiResponse.success(
        res,
        200,
        result.allowed ? 'Join authorization verified' : result.reason,
        result
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new LiveController();
