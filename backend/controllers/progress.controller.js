const progressService = require('../services/progress.service');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

/**
 * Progress Controller — Candidate dashboard, authentic analytics, and streak tracking.
 */
class ProgressController {
  /**
   * GET /api/v1/progress/dashboard
   * Get full authentic candidate dashboard data
   */
  async getDashboard(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Candidate authentication context not found');
      }
      const data = await progressService.getDashboard(req.user);
      return ApiResponse.success(res, 200, 'Dashboard data retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/progress/trends
   * Get score trend for charting
   */
  async getScoreTrend(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Candidate authentication context not found');
      }
      const limit = parseInt(req.query.limit, 10) || 20;
      const data = await progressService.getScoreTrend(req.user, limit);
      return ApiResponse.success(res, 200, 'Score trend retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/progress/categories
   * Get category performance breakdown
   */
  async getCategoryBreakdown(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Candidate authentication context not found');
      }
      const data = await progressService.getCategoryBreakdown(req.user);
      return ApiResponse.success(res, 200, 'Category breakdown retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/progress/streak
   * Get streak and activity info
   */
  async getStreakInfo(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Candidate authentication context not found');
      }
      const data = await progressService.getStreakInfo(req.user);
      return ApiResponse.success(res, 200, 'Streak info retrieved', data);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ProgressController();
