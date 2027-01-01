const interviewDebriefService = require('../services/interviewDebrief.service');
const ApiResponse = require('../utils/apiResponse');

class DebriefController {
  async listDebriefs(req, res, next) {
    try {
      const { applicationId, status, search, page, limit } = req.query;
      const result = await interviewDebriefService.listDebriefs(req.user._id, {
        applicationId,
        status,
        search,
        page,
        limit,
      });
      return ApiResponse.success(res, 200, 'Interview debriefs retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getDebrief(req, res, next) {
    try {
      const result = await interviewDebriefService.getDebriefById(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Interview debrief retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getApplicationRounds(req, res, next) {
    try {
      const result = await interviewDebriefService.getApplicationRounds(req.user._id, req.params.applicationId);
      return ApiResponse.success(res, 200, 'Application interview rounds retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async createDebrief(req, res, next) {
    try {
      const debrief = await interviewDebriefService.createDebrief(req.user._id, req.body);
      return ApiResponse.created(res, 'Interview debrief draft saved', { debrief });
    } catch (error) {
      next(error);
    }
  }

  async updateDebrief(req, res, next) {
    try {
      const debrief = await interviewDebriefService.updateDebrief(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Interview debrief updated', { debrief });
    } catch (error) {
      next(error);
    }
  }

  async analyzeDebrief(req, res, next) {
    try {
      const debrief = await interviewDebriefService.analyzeDebrief(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'AI debrief analysis generated', { debrief });
    } catch (error) {
      next(error);
    }
  }

  async deleteDebrief(req, res, next) {
    try {
      const result = await interviewDebriefService.deleteDebrief(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Interview debrief deleted', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new DebriefController();
