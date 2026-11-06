const recruiterService = require('../services/recruiter.service');
const ApiResponse = require('../utils/apiResponse');

class RecruiterController {
  async apply(req, res, next) {
    try {
      const result = await recruiterService.applyForRecruiter(req.user.id, req.body);
      return ApiResponse.created(res, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  async getProfile(req, res, next) {
    try {
      const profile = await recruiterService.getRecruiterProfile(req.user.id);
      return ApiResponse.success(res, 200, 'Recruiter profile retrieved', { profile });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req, res, next) {
    try {
      const updated = await recruiterService.updateRecruiterProfile(req.user.id, req.body);
      return ApiResponse.success(res, 200, 'Recruiter profile updated successfully', { profile: updated });
    } catch (error) {
      next(error);
    }
  }

  async setAvailability(req, res, next) {
    try {
      const { status } = req.body;
      const result = await recruiterService.setAvailability(req.user.id, status);
      return ApiResponse.success(res, 200, `Availability updated to ${result.status}`, result);
    } catch (error) {
      next(error);
    }
  }

  async heartbeat(req, res, next) {
    try {
      const result = await recruiterService.heartbeat(req.user.id);
      return ApiResponse.success(res, 200, 'Heartbeat recorded', result);
    } catch (error) {
      next(error);
    }
  }

  async getPipeline(req, res, next) {
    try {
      const { search, stage, page, limit } = req.query;
      const result = await recruiterService.getCandidatePipeline({ search, stage, page, limit });
      return ApiResponse.success(res, 200, 'Candidate pipeline retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async listVerified(req, res, next) {
    try {
      const recruiters = await recruiterService.listVerifiedRecruiters();
      return ApiResponse.success(res, 200, 'Verified recruiters retrieved', { recruiters });
    } catch (error) {
      next(error);
    }
  }

  async getDashboardStats(req, res, next) {
    try {
      const stats = await recruiterService.getDashboardStats(req.user.id);
      return ApiResponse.success(res, 200, 'Recruiter dashboard statistics retrieved', { stats, ...stats });
    } catch (error) {
      next(error);
    }
  }

  async getScheduledInterviews(req, res, next) {
    try {
      const interviews = await recruiterService.getScheduledInterviews(req.user.id);
      return ApiResponse.success(res, 200, 'Scheduled interviews retrieved', { interviews, scheduledInterviews: interviews });
    } catch (error) {
      next(error);
    }
  }

  async getRecentActivity(req, res, next) {
    try {
      const activities = await recruiterService.getRecentActivity(req.user.id);
      return ApiResponse.success(res, 200, 'Recent recruiter activity retrieved', { activities, recentActivity: activities });
    } catch (error) {
      next(error);
    }
  }

  async updateCandidateStage(req, res, next) {
    try {
      const recruiterId = req.user.uuid || req.user.id;
      const { candidateId } = req.params;
      const { stage } = req.body;
      const result = await recruiterService.updateCandidateStage(recruiterId, candidateId, stage);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  async scheduleInterview(req, res, next) {
    try {
      const recruiterId = req.user.uuid || req.user.id;
      const { candidateId } = req.params;
      const result = await recruiterService.scheduleInterview(recruiterId, candidateId, req.body);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new RecruiterController();

