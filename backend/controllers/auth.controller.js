const authService = require('../services/auth.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Auth Controller — thin layer that delegates to AuthService
 * and formats HTTP responses.
 */
class AuthController {
  /**
   * POST /api/v1/auth/register
   * Register a new user account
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
   * Authenticate user and return tokens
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
   * Refresh access token using refresh token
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
   * Invalidate refresh token
   */
  async logout(req, res, next) {
    try {
      await authService.logout(req.user._id);
      return ApiResponse.success(res, 200, 'Logged out successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/auth/me
   * Get current authenticated user
   */
  async getMe(req, res, next) {
    try {
      const user = await authService.getCurrentUser(req.user._id);
      return ApiResponse.success(res, 200, 'User retrieved', { user });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuthController();
