const userSettingsService = require('../services/userSettings.service');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

class UserSettingsController {
  /**
   * GET /api/v1/users/settings
   */
  async getSettings(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const settings = await userSettingsService.getSettings(targetUserId, req.user);
      return ApiResponse.success(res, 200, 'User settings retrieved', { settings });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/users/settings
   */
  async updateSettings(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const settings = await userSettingsService.updateSettings(targetUserId, req.body, req.user);
      return ApiResponse.success(res, 200, 'User settings updated successfully', { settings });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/account
   */
  async updateAccount(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const account = await userSettingsService.updateAccount(targetUserId, req.body, req.user);
      return ApiResponse.success(res, 200, 'Account details updated successfully', { account });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users/change-password
   */
  async changePassword(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const result = await userSettingsService.changePassword(targetUserId, req.body, req.user);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users/export-data
   */
  async exportData(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const exportArchive = await userSettingsService.exportUserData(targetUserId, req.user);
      return ApiResponse.success(res, 200, 'User data archive generated', { export: exportArchive });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/users/account
   */
  async deleteAccount(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      const result = await userSettingsService.deleteAccount(targetUserId, req.body, req.user);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new UserSettingsController();
