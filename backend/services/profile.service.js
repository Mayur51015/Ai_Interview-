const Profile = require('../models/Profile');
const User = require('../models/User');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Profile Service — manages user profile CRUD and public profile serving.
 */
class ProfileService {
  /**
   * Get the authenticated user's own profile.
   *
   * @param {string} userId
   * @returns {object} Profile with user info
   */
  async getMyProfile(userId) {
    const profile = await Profile.findOne({ userId }).lean();

    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    const user = await User.findById(userId).select('name email createdAt').lean();
    const metrics = await PerformanceMetrics.findOne({ userId })
      .select('totalInterviews averageScore currentStreak')
      .lean();

    return {
      ...profile,
      user: user || {},
      stats: {
        totalInterviews: metrics?.totalInterviews || 0,
        averageScore: metrics ? Math.round(metrics.averageScore * 10) / 10 : 0,
        currentStreak: metrics?.currentStreak || 0,
      },
    };
  }

  /**
   * Get a public user profile by user ID.
   *
   * @param {string} userId
   * @returns {object} Public profile data
   */
  async getPublicProfile(userId) {
    const profile = await Profile.findOne({ userId }).lean();

    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    const user = await User.findById(userId).select('name createdAt').lean();
    const metrics = await PerformanceMetrics.findOne({ userId })
      .select('totalInterviews averageScore strengths')
      .lean();

    // Return only public-safe fields
    return {
      name: user?.name || 'Anonymous',
      bio: profile.bio || '',
      headline: profile.headline || '',
      skills: profile.skills || [],
      education: profile.education || [],
      projects: profile.projects || [],
      socialLinks: profile.socialLinks || {},
      memberSince: user?.createdAt,
      stats: {
        totalInterviews: metrics?.totalInterviews || 0,
        averageScore: metrics ? Math.round(metrics.averageScore * 10) / 10 : 0,
        strengths: metrics?.strengths || [],
      },
    };
  }

  /**
   * Update the authenticated user's profile.
   *
   * @param {string} userId
   * @param {object} updates - Fields to update
   * @returns {object} Updated profile
   */
  async updateProfile(userId, updates) {
    // Whitelist allowed fields
    const allowedFields = ['bio', 'headline', 'education', 'skills', 'projects', 'socialLinks'];
    const sanitized = {};

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        sanitized[key] = updates[key];
      }
    }

    const profile = await Profile.findOneAndUpdate(
      { userId },
      { $set: sanitized },
      { new: true, runValidators: true }
    );

    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    logger.info(`Profile updated for user ${userId}`);
    return profile;
  }
}

module.exports = new ProfileService();
