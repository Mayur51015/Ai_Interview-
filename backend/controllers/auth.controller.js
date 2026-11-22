const authService = require('../services/auth.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Auth Controller — delegates authentication and user context resolution.
 */
class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  async register(req, res, next) {
    try {
      const { name, email, password } = req.body;
      const result = await authService.register({ name, email, password });

      return ApiResponse.created(res, 'Registration successful', {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/login
   */
  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);

      return ApiResponse.success(res, 200, 'Login successful', {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/refresh
   */
  async refresh(req, res, next) {
    try {
      const { refreshToken } = req.body;
      const result = await authService.refreshToken(refreshToken);

      return ApiResponse.success(res, 200, 'Token refreshed', {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/logout
   */
  async logout(req, res, next) {
    try {
      if (req.user?.mongoId || req.user?._id) {
        await authService.logout(req.user.mongoId || req.user._id);
      }
      return ApiResponse.success(res, 200, 'Logged out successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/auth/me
   * Returns canonical hybrid user profile, roles, and permissions
   */
  async getMe(req, res, next) {
    try {
      const user = {
        id: req.user.id,
        uuid: req.user.uuid || req.user.id,
        email: req.user.email,
        name: req.user.name || req.user.email?.split('@')[0],
        role: req.user.role || 'FRESHER',
        roles: req.user.roles || ['Candidate'],
        permissions: req.user.permissions || [],
        accountStatus: req.user.status || 'active',
        recruiter: req.user.recruiter || null,
        verificationStatus: req.user.verificationStatus || (req.user.recruiter ? req.user.recruiter.verification_status : 'verified'),
        mongoId: req.user.mongoId || req.user._id,
        _id: req.user._id || req.user.mongoId,
        avatar: req.user.avatar || req.user.avatarUrl || null,
        avatarUrl: req.user.avatarUrl || req.user.avatar || null,
        onboardingStatus: req.user.onboardingStatus || 'pending',
        careerTrack: req.user.careerTrack || 'UNSPECIFIED',
        experienceLevel: req.user.experienceLevel || 'UNSPECIFIED',
        yearsOfExperience: req.user.yearsOfExperience ?? null,
        targetRole: req.user.targetRole || '',
        targetRoleId: req.user.targetRoleId || '',
      };
      return ApiResponse.success(res, 200, 'User retrieved', { user });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuthController();
