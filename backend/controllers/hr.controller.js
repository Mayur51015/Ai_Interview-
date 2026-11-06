const hrService = require('../services/hr.service');
const ApiResponse = require('../utils/apiResponse');

class HRController {
  async createSession(req, res, next) {
    try {
      const result = await hrService.createSession(req.user, req.body);
      return ApiResponse.created(res, 'Dynamic HR session created successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async startSession(req, res, next) {
    try {
      const result = await hrService.startSession(req.user, req.params.sessionId);
      return ApiResponse.success(res, 200, 'HR interview started', result);
    } catch (error) {
      next(error);
    }
  }

  async submitAnswer(req, res, next) {
    try {
      const result = await hrService.submitAnswer(req.user, req.params.sessionId, req.body);
      return ApiResponse.success(res, 200, 'Answer evaluated successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async completeSession(req, res, next) {
    try {
      const result = await hrService.completeSession(req.user, req.params.sessionId);
      return ApiResponse.success(res, 200, 'HR session completed and behavioral scorecard generated', result);
    } catch (error) {
      next(error);
    }
  }

  async getSession(req, res, next) {
    try {
      const result = await hrService.getSession(req.user, req.params.sessionId);
      return ApiResponse.success(res, 200, 'HR session retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getHistory(req, res, next) {
    try {
      const result = await hrService.getUserSessions(req.user, req.query);
      return ApiResponse.success(res, 200, 'HR session history retrieved', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new HRController();
