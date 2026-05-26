const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Profile = require('../models/Profile');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const ApiError = require('../utils/apiError');
const env = require('../config/env');
const logger = require('../utils/logger');

/**
 * Auth Service — encapsulates all authentication business logic.
 * Controllers call these methods and handle HTTP formatting.
 */
class AuthService {
  /**
   * Register a new user.
   * Also creates an empty Profile and PerformanceMetrics document.
   *
   * @param {object} userData - { name, email, password }
   * @returns {object} - { user, accessToken, refreshToken }
   */
  async register({ name, email, password }) {
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw ApiError.conflict('An account with this email already exists');
    }

    // Create user (password is hashed in pre-save hook)
    const user = await User.create({ name, email, password });

    // Create empty profile linked to user
    await Profile.create({ userId: user._id });

    // Create empty performance metrics
    await PerformanceMetrics.create({ userId: user._id });

    // Generate tokens
    const accessToken = this._generateAccessToken(user._id);
    const refreshToken = this._generateRefreshToken(user._id);

    // Store refresh token
    user.refreshToken = refreshToken;
    await user.save();

    logger.info(`New user registered: ${email}`);

    return {
      user: user.toSafeObject(),
      accessToken,
      refreshToken,
    };
  }

  /**
   * Login an existing user.
   *
   * @param {string} email
   * @param {string} password
   * @returns {object} - { user, accessToken, refreshToken }
   */
  async login(email, password) {
    // Find user with password field included
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    // Check if account is active
    if (!user.isActive) {
      throw ApiError.forbidden('Your account has been deactivated');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    // Generate tokens
    const accessToken = this._generateAccessToken(user._id);
    const refreshToken = this._generateRefreshToken(user._id);

    // Update refresh token and last login
    user.refreshToken = refreshToken;
    user.lastLogin = new Date();
    await user.save();

    logger.info(`User logged in: ${email}`);

    return {
      user: user.toSafeObject(),
      accessToken,
      refreshToken,
    };
  }

  /**
   * Refresh access token using a valid refresh token.
   *
   * @param {string} refreshToken
   * @returns {object} - { accessToken, refreshToken }
   */
  async refreshToken(refreshToken) {
    if (!refreshToken) {
      throw ApiError.unauthorized('Refresh token is required');
    }

    // Verify refresh token
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    } catch (error) {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    // Find user and verify stored refresh token matches
    const user = await User.findById(decoded.userId).select('+refreshToken');
    if (!user || user.refreshToken !== refreshToken) {
      throw ApiError.unauthorized('Invalid refresh token');
    }

    // Generate new token pair
    const newAccessToken = this._generateAccessToken(user._id);
    const newRefreshToken = this._generateRefreshToken(user._id);

    // Update stored refresh token
    user.refreshToken = newRefreshToken;
    await user.save();

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  /**
   * Logout — invalidate refresh token.
   *
   * @param {string} userId
   */
  async logout(userId) {
    await User.findByIdAndUpdate(userId, { refreshToken: null });
    logger.info(`User logged out: ${userId}`);
  }

  /**
   * Get current user profile.
   *
   * @param {string} userId
   * @returns {object} - user data without sensitive fields
   */
  async getCurrentUser(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }
    return user.toSafeObject();
  }

  // ─── Private helpers ─────────────────────────────────

  _generateAccessToken(userId) {
    return jwt.sign({ userId }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN,
    });
  }

  _generateRefreshToken(userId) {
    return jwt.sign({ userId }, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    });
  }
}

module.exports = new AuthService();
