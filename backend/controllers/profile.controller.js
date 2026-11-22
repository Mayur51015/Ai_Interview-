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
      const targetUserId = req.user?._id || req.user?.mongoId;
      if (!targetUserId) {
        throw ApiError.unauthorized('User profile context not found');
      }
      const profile = await profileService.getMyProfile(targetUserId);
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
      const targetUserId = req.user?._id || req.user?.mongoId;
      if (!targetUserId) {
        throw ApiError.unauthorized('User profile context not found');
      }
      const profile = await profileService.updateProfile(targetUserId, req.body);
      return ApiResponse.success(res, 200, 'Profile updated', { profile });
    } catch (error) {
      next(error);
    }
  }
  /**
   * POST /api/v1/profiles/me/reconcile-sync
   * Reconcile dual-database synchronization
   */
  async reconcileSync(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      if (!targetUserId) {
        throw ApiError.unauthorized('User profile context not found');
      }
      const result = await profileService.reconcileProfileSync(targetUserId);
      return ApiResponse.success(res, 200, 'Profile sync reconciled', result);
    } catch (error) {
      next(error);
    }
  }
  /**
   * POST /api/v1/profiles/onboarding
   * Complete Candidate Track-First Onboarding
   */
  async completeOnboarding(req, res, next) {
    try {
      const targetUserId = req.user?._id || req.user?.mongoId;
      if (!targetUserId) {
        throw ApiError.unauthorized('User profile context not found');
      }
      const profile = await profileService.completeOnboarding(targetUserId, req.body);
      const isSynced = profile?.syncStatus?.mysqlSynced !== false;
      const message = isSynced
        ? 'Candidate onboarding completed successfully'
        : 'Candidate onboarding completed in MongoDB; relational synchronization pending';
      return ApiResponse.success(res, 200, message, {
        profile,
        syncStatus: profile?.syncStatus || { mysqlSynced: isSynced },
        isFullySynchronized: isSynced,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ProfileController();
