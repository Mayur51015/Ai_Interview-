const profileService = require('../services/profile.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Profile Controller — handles profile CRUD endpoints.
 */
class ProfileController {
  /**
   * GET /api/v1/profiles/me
   * Get own profile
   */
  async getMyProfile(req, res, next) {
    try {
      const profile = await profileService.getMyProfile(req.user._id);
      return ApiResponse.success(res, 200, 'Profile retrieved', { profile });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/profiles/:userId
   * Get public profile
   */
  async getPublicProfile(req, res, next) {
    try {
      const profile = await profileService.getPublicProfile(req.params.userId);
      return ApiResponse.success(res, 200, 'Public profile retrieved', { profile });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/profiles/me
   * Update own profile
   */
  async updateProfile(req, res, next) {
    try {
      const profile = await profileService.updateProfile(req.user._id, req.body);
      return ApiResponse.success(res, 200, 'Profile updated', { profile });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ProfileController();
