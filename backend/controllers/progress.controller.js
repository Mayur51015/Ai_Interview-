const progressService = require('../services/progress.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Progress Controller — dashboard and analytics endpoints.
 */
class ProgressController {
  /**
   * GET /api/v1/progress/dashboard
   * Get full dashboard data
   */
  async getDashboard(req, res, next) {
    try {
      const data = await progressService.getDashboard(req.user._id);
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
      const limit = parseInt(req.query.limit) || 20;
      const data = await progressService.getScoreTrend(req.user._id, limit);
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
      const data = await progressService.getCategoryBreakdown(req.user._id);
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
      const data = await progressService.getStreakInfo(req.user._id);
      return ApiResponse.success(res, 200, 'Streak info retrieved', data);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ProgressController();
