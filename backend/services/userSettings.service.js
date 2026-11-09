const User = require('../models/User');
const UserSettings = require('../models/UserSettings');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const mysqlService = require('./mysql.service');
const supabaseService = require('./supabase.service');
const deletionService = require('./deletion.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

class UserSettingsService {
  /**
   * Helper: Resolve MongoDB User document from either Mongo ID or Supabase ID.
   */
  async resolveUser(userId, userContext = {}) {
    let user = null;
    if (userId) {
      user = await User.findById(userId);
    }
    if (!user && userContext?.id) {
      user = await User.findOne({ supabaseId: userContext.id });
    }
    if (!user && userContext?.email) {
      user = await User.findOne({ email: userContext.email.toLowerCase().trim() });
    }
    if (!user) {
      throw ApiError.notFound('User account record not found');
    }
    return user;
  }

  /**
   * GET user settings & merged account preferences.
   */
  async getSettings(userId, userContext = {}) {
    const user = await this.resolveUser(userId, userContext);
    let settings = await UserSettings.findOne({ userId: user._id });

    if (!settings) {
      settings = await UserSettings.create({
        userId: user._id,
        account: { phone: user.phone || '' },
      });
    }

    const primaryRole = (userContext?.role || (userContext?.roles && userContext.roles[0]) || user.role || 'CANDIDATE').toUpperCase();
    const normalizedRole = (primaryRole === 'FRESHER' || primaryRole === 'USER') ? 'CANDIDATE' : primaryRole;

    return {
      account: {
        id: user._id.toString(),
        uuid: user.supabaseId || user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone || settings.account?.phone || '',
        role: normalizedRole,
        roles: userContext.roles || [normalizedRole],
        createdAt: user.createdAt,
        avatar: userContext.avatar || userContext.avatarUrl || null,
        isActive: user.isActive,
      },
      notifications: settings.notifications,
      appearance: settings.appearance,
      preferences: settings.preferences,
      privacy: settings.privacy,
      security: {
        lastLogin: user.lastLogin || user.updatedAt,
        hasPasswordAuth: Boolean(user.password),
        supabaseManaged: Boolean(user.supabaseId),
        accountStatus: user.isActive ? 'Active' : 'Suspended',
      },
    };
  }

  /**
   * PATCH preferences (notifications, appearance, preferences, privacy, account.phone).
   */
  async updateSettings(userId, updates = {}, userContext = {}) {
    const user = await this.resolveUser(userId, userContext);
    const sanitized = {};

    // Notifications whitelist
    if (updates.notifications && typeof updates.notifications === 'object') {
      const allowedNotifs = [
        'emailInterviewReminders',
        'inAppInterviewReminders',
        'emailInterviewerBooking',
        'inAppInterviewerBooking',
        'emailCommunityActivity',
        'inAppCommunityActivity',
        'emailRecruiterUpdates',
        'inAppRecruiterUpdates',
        'emailPlatformAnnouncements',
      ];
      for (const key of allowedNotifs) {
        if (typeof updates.notifications[key] === 'boolean') {
          sanitized[`notifications.${key}`] = updates.notifications[key];
        }
      }
      if (['instant', 'daily', 'weekly', 'never'].includes(updates.notifications.digestFrequency)) {
        sanitized['notifications.digestFrequency'] = updates.notifications.digestFrequency;
      }
    }

    // Appearance whitelist
    if (updates.appearance && typeof updates.appearance === 'object') {
      if (['light', 'dark', 'system'].includes(updates.appearance.theme)) {
        sanitized['appearance.theme'] = updates.appearance.theme;
      }
      if (['normal', 'compact', 'large'].includes(updates.appearance.fontSize)) {
        sanitized['appearance.fontSize'] = updates.appearance.fontSize;
      }
    }

    // Regional & functional preferences whitelist
    if (updates.preferences && typeof updates.preferences === 'object') {
      if (typeof updates.preferences.language === 'string') {
        sanitized['preferences.language'] = updates.preferences.language.trim();
      }
      if (typeof updates.preferences.timezone === 'string') {
        sanitized['preferences.timezone'] = updates.preferences.timezone.trim();
      }
      if (['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'].includes(updates.preferences.dateFormat)) {
        sanitized['preferences.dateFormat'] = updates.preferences.dateFormat;
      }
      if (['12h', '24h'].includes(updates.preferences.timeFormat)) {
        sanitized['preferences.timeFormat'] = updates.preferences.timeFormat;
      }
      if (['technical', 'behavioral', 'hr', 'system_design'].includes(updates.preferences.defaultInterviewType)) {
        sanitized['preferences.defaultInterviewType'] = updates.preferences.defaultInterviewType;
      }
    }

    // Privacy whitelist
    if (updates.privacy && typeof updates.privacy === 'object') {
      if (['public', 'recruiters_only', 'private'].includes(updates.privacy.profileVisibility)) {
        sanitized['privacy.profileVisibility'] = updates.privacy.profileVisibility;
      }
      if (typeof updates.privacy.showStatsInCommunity === 'boolean') {
        sanitized['privacy.showStatsInCommunity'] = updates.privacy.showStatsInCommunity;
      }
      if (typeof updates.privacy.anonymousCommunity === 'boolean') {
        sanitized['privacy.anonymousCommunity'] = updates.privacy.anonymousCommunity;
      }
      if (typeof updates.privacy.allowAnalytics === 'boolean') {
        sanitized['privacy.allowAnalytics'] = updates.privacy.allowAnalytics;
      }
    }

    // Account phone
    if (updates.account && typeof updates.account.phone === 'string') {
      sanitized['account.phone'] = updates.account.phone.trim();
      user.phone = updates.account.phone.trim();
      await user.save();
    }

    const updated = await UserSettings.findOneAndUpdate(
      { userId: user._id },
      { $set: sanitized },
      { new: true, upsert: true, runValidators: true }
    );

    logger.info(`Settings updated for user ${user._id}`);
    return this.getSettings(user._id, userContext);
  }

  /**
   * PUT update basic account information (name, phone).
   */
  async updateAccount(userId, { name, phone }, userContext = {}) {
    const user = await this.resolveUser(userId, userContext);

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (trimmedName.length < 2 || trimmedName.length > 50) {
        throw ApiError.badRequest('Name must be between 2 and 50 characters');
      }
      user.name = trimmedName;

      // Sync name to MySQL user_profiles if present
      if (user.supabaseId || user._id) {
        try {
          const parts = trimmedName.split(' ');
          const firstName = parts[0] || '';
          const lastName = parts.slice(1).join(' ') || '';
          await mysqlService.query(
            `UPDATE user_profiles up
             JOIN users u ON up.user_id = u.id
             SET up.first_name = ?, up.last_name = ?
             WHERE u.mongo_user_id = ? OR u.id = ?`,
            [firstName, lastName, user._id.toString(), user.supabaseId || user._id.toString()]
          );
        } catch (sqlErr) {
          logger.warn(`Could not sync name to MySQL: ${sqlErr.message}`);
        }
      }
    }

    if (phone !== undefined) {
      user.phone = String(phone).trim();
    }

    await user.save();

    // Also update settings.account
    await UserSettings.findOneAndUpdate(
      { userId: user._id },
      { $set: { 'account.phone': user.phone } },
      { upsert: true }
    );

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      updatedAt: user.updatedAt,
    };
  }

  /**
   * POST change password for user account.
   */
  async changePassword(userId, { currentPassword, newPassword }, userContext = {}) {
    const user = await User.findById(userId).select('+password');
    if (!user) {
      throw ApiError.notFound('User record not found');
    }

    if (!newPassword || newPassword.length < 6) {
      throw ApiError.badRequest('New password must be at least 6 characters long');
    }

    // If local password exists, verify current password
    if (user.password) {
      if (!currentPassword) {
        throw ApiError.badRequest('Current password is required to change password');
      }
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        throw ApiError.badRequest('Current password is incorrect');
      }
    }

    // Update MongoDB password
    user.password = newPassword;
    await user.save();

    // If user is connected to Supabase, update Supabase password via service role client
    if (user.supabaseId && supabaseService.isConfigured) {
      try {
        const client = supabaseService.getClient();
        const { error } = await client.auth.admin.updateUserById(user.supabaseId, {
          password: newPassword,
        });
        if (error) {
          logger.warn(`Could not sync password to Supabase: ${error.message}`);
        }
      } catch (supaErr) {
        logger.warn(`Supabase password update error: ${supaErr.message}`);
      }
    }

    logger.info(`Password successfully changed for user ${user._id}`);
    return { success: true, message: 'Password changed successfully' };
  }

  /**
   * POST export all user data in a portable JSON archive.
   */
  async exportUserData(userId, userContext = {}) {
    const user = await this.resolveUser(userId, userContext);
    const mongoId = user._id;

    const [
      settings,
      profile,
      metrics,
      interviews,
      responses,
      resumes,
      posts,
      comments,
    ] = await Promise.all([
      UserSettings.findOne({ userId: mongoId }).lean(),
      Profile.findOne({ userId: mongoId }).lean(),
      PerformanceMetrics.findOne({ userId: mongoId }).lean(),
      Interview.find({ userId: mongoId }).select('-__v').lean(),
      Response.find({ userId: mongoId }).select('-__v').lean(),
      ResumeAnalysis.find({ userId: mongoId }).select('-__v').lean(),
      Post.find({ author: mongoId }).select('-__v').lean(),
      Comment.find({ author: mongoId }).select('-__v').lean(),
    ]);

    return {
      exportMetadata: {
        platform: 'MaVi AI Interview Platform',
        version: 'v2.4.0',
        exportedAt: new Date().toISOString(),
        userId: mongoId.toString(),
        email: user.email,
        gdprCompliant: true,
      },
      account: {
        id: mongoId.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
        memberSince: user.createdAt,
        lastLogin: user.lastLogin,
      },
      settings: settings || {},
      profile: profile || {},
      performanceMetrics: metrics || {},
      interviews: interviews || [],
      responses: responses || [],
      resumeAnalyses: resumes || [],
      community: {
        posts: posts || [],
        comments: comments || [],
      },
    };
  }

  /**
   * DELETE self-account deletion with safeguards.
   */
  async deleteAccount(userId, { confirmationPhrase = '', password = '' }, userContext = {}) {
    const user = await this.resolveUser(userId, userContext);

    // 1. Safeguard: Prevent deleting protected Super Admin
    const isProtected = await deletionService.isProtectedSuperAdmin(user.supabaseId || user._id, user.email);
    if (isProtected) {
      throw ApiError.forbidden('CRITICAL PROTECTION: The primary Super Admin account is permanently protected and cannot be deleted.');
    }

    // 2. Safeguard: Require exact confirmation phrase
    if (confirmationPhrase.trim() !== 'DELETE MY ACCOUNT') {
      throw ApiError.badRequest("Confirmation phrase mismatch. You must type 'DELETE MY ACCOUNT' to confirm deletion.");
    }

    // 3. Optional password verification if local password exists
    const userWithPass = await User.findById(user._id).select('+password');
    if (userWithPass?.password && password) {
      const isMatch = await userWithPass.comparePassword(password);
      if (!isMatch) {
        throw ApiError.badRequest('Incorrect password provided for account deletion.');
      }
    }

    // 4. Staged deactivation / revocation
    user.isActive = false;
    user.refreshToken = null;
    await user.save();

    // Sync to MySQL status if present
    if (user.supabaseId || user._id) {
      try {
        await mysqlService.query(
          `UPDATE users SET status = 'inactive' WHERE id = ? OR mongo_user_id = ?`,
          [user.supabaseId || user._id.toString(), user._id.toString()]
        );
      } catch (sqlErr) {
        logger.warn(`Could not deactivate user in MySQL: ${sqlErr.message}`);
      }
    }

    // Revoke Supabase sessions if configured
    if (user.supabaseId && supabaseService.isConfigured) {
      try {
        const client = supabaseService.getClient();
        await client.auth.admin.signOut(user.supabaseId, 'global');
      } catch (supaErr) {
        logger.warn(`Could not sign out Supabase user globally: ${supaErr.message}`);
      }
    }

    logger.info(`Account self-deletion executed for user ${user._id} (${user.email})`);
    return {
      success: true,
      message: 'Your account has been deactivated and scheduled for permanent purge.',
    };
  }
}

module.exports = new UserSettingsService();
