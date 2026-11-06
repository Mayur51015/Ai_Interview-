const Profile = require('../models/Profile');
const User = require('../models/User');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const mysqlService = require('./mysql.service');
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
    let profile = await Profile.findOne({ userId }).lean();

    if (!profile) {
      // Auto-create blank profile if not existing
      profile = await Profile.create({ userId });
      profile = profile.toObject();
    }

    const user = await User.findById(userId).select('name email supabaseId createdAt').lean();
    const metrics = await PerformanceMetrics.findOne({ userId })
      .select('totalInterviews averageScore currentStreak')
      .lean();

    // Check MySQL avatar as fallback/source-of-truth if available
    let avatar = profile.avatarUrl || profile.avatar || '';
    if (!avatar && (user?.supabaseId || userId)) {
      try {
        const myRow = await mysqlService.queryOne(
          `SELECT up.avatar_url FROM user_profiles up
           JOIN users u ON up.user_id = u.id
           WHERE u.id = ? OR u.mongo_user_id = ?`,
          [user?.supabaseId || userId.toString(), userId.toString()]
        );
        if (myRow?.avatar_url) {
          avatar = myRow.avatar_url;
        }
      } catch {
        // ignore
      }
    }

    return {
      ...profile,
      avatar,
      avatarUrl: avatar,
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
    const allowedFields = ['bio', 'headline', 'education', 'skills', 'projects', 'socialLinks', 'targetRole', 'location'];
    const sanitized = {};

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        sanitized[key] = updates[key];
      }
    }

    const avatar = updates.avatar || updates.avatarUrl;
    if (avatar !== undefined) {
      sanitized.avatarUrl = avatar;
    }

    const profile = await Profile.findOneAndUpdate(
      { userId },
      { $set: sanitized },
      { new: true, upsert: true, runValidators: true }
    );

    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    // Keep MySQL user_profiles table in sync if avatar was updated
    if (avatar !== undefined) {
      try {
        await mysqlService.query(
          `UPDATE user_profiles up
           JOIN users u ON up.user_id = u.id
           SET up.avatar_url = ?
           WHERE u.mongo_user_id = ? OR u.id = ?`,
          [avatar, userId.toString(), userId.toString()]
        );
      } catch (sqlErr) {
        logger.warn(`Could not sync avatar to MySQL: ${sqlErr.message}`);
      }
    }

    logger.info(`Profile updated for user ${userId}`);
    const obj = profile.toObject ? profile.toObject() : profile;
    return {
      ...obj,
      avatar: obj.avatarUrl,
      avatarUrl: obj.avatarUrl,
    };
  }
}

module.exports = new ProfileService();
