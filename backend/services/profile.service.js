const Profile = require('../models/Profile');
const User = require('../models/User');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const mysqlService = require('./mysql.service');
const {
  validateTaxonomySelection,
  findRole,
  TRACKS,
  resolveExperienceTierFromYears,
  getDomainFocusRecommendations,
} = require('../utils/taxonomy');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Profile Service — manages user profile CRUD, centralized taxonomy alignment,
 * public profile serving, and dual-database MySQL/MongoDB synchronization.
 */
class ProfileService {
  /**
   * Get the authenticated user's own profile.
   *
   * @param {string} userId - MongoDB ObjectId or string
   * @returns {object} Profile with user info and taxonomy attributes
   */
  async getMyProfile(userId) {
    let profile = await Profile.findOne({ userId }).lean();

    if (!profile) {
      // Auto-create unclassified profile if not existing
      profile = await Profile.create({
        userId,
        careerTrack: TRACKS.UNSPECIFIED,
        experienceLevel: 'UNSPECIFIED',
        onboardingStatus: 'pending',
      });
      profile = profile.toObject();
    }

    const user = await User.findById(userId).select('name email supabaseId createdAt').lean();
    const metrics = await PerformanceMetrics.findOne({ userId })
      .select('totalInterviews averageScore currentStreak')
      .lean();

    // Check MySQL user_profiles as source-of-truth / fallback for relational metadata
    let avatar = profile.avatarUrl || profile.avatar || '';
    let mysqlHeadline = '';
    let mysqlTrack = profile.careerTrack || TRACKS.UNSPECIFIED;
    let mysqlExp = profile.experienceLevel || 'UNSPECIFIED';

    if (user?.supabaseId || userId) {
      try {
        const myRow = await mysqlService.queryOne(
          `SELECT up.avatar_url, up.headline, up.career_track, up.experience_level, up.years_of_experience
           FROM user_profiles up
           JOIN users u ON up.user_id = u.id
           WHERE u.id = ? OR u.mongo_user_id = ?`,
          [user?.supabaseId || userId.toString(), userId.toString()]
        );
        if (myRow) {
          if (myRow.avatar_url) avatar = myRow.avatar_url;
          if (myRow.headline) mysqlHeadline = myRow.headline;
          if (myRow.career_track && myRow.career_track !== 'UNSPECIFIED' && profile.careerTrack === TRACKS.UNSPECIFIED) {
            mysqlTrack = myRow.career_track;
          }
          if (myRow.experience_level && myRow.experience_level !== 'UNSPECIFIED' && profile.experienceLevel === 'UNSPECIFIED') {
            mysqlExp = myRow.experience_level;
          }
          if (myRow.years_of_experience !== null && myRow.years_of_experience !== undefined && (profile.yearsOfExperience === null || profile.yearsOfExperience === undefined)) {
            profile.yearsOfExperience = myRow.years_of_experience;
          }
        }
      } catch (e) {
        logger.debug(`Could not check MySQL user_profiles: ${e.message}`);
      }
    }

    return {
      ...profile,
      headline: profile.headline || mysqlHeadline || '',
      avatar,
      avatarUrl: avatar,
      careerTrack: profile.careerTrack || mysqlTrack,
      experienceLevel: profile.experienceLevel || mysqlExp,
      targetRoleId: profile.targetRoleId || null,
      customRoleTitle: profile.customRoleTitle || '',
      currentStatus: profile.currentStatus || '',
      user: user || {},
      stats: {
        totalInterviews: metrics?.totalInterviews || 0,
        averageScore: metrics ? Math.round(metrics.averageScore * 10) / 10 : 0,
        currentStreak: metrics?.currentStreak || 0,
      },
      domainRecommendations: getDomainFocusRecommendations({
        ...profile,
        careerTrack: profile.careerTrack || mysqlTrack,
        experienceLevel: profile.experienceLevel || mysqlExp,
      }),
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
      careerTrack: profile.careerTrack || TRACKS.UNSPECIFIED,
      experienceLevel: profile.experienceLevel || 'UNSPECIFIED',
      targetRole: profile.targetRole || '',
      targetRoleId: profile.targetRoleId || null,
      customRoleTitle: profile.customRoleTitle || '',
      currentStatus: profile.currentStatus || '',
      skills: profile.skills || profile.professionalSkills || [],
      professionalSkills: profile.professionalSkills || profile.skills || [],
      education: profile.education || [],
      workExperience: Array.isArray(profile.workExperience)
        ? profile.workExperience.map((w) => ({
            title: w.title,
            company: w.company,
            duration: w.duration,
            isCurrent: w.isCurrent,
            achievements: w.achievements || [],
          }))
        : [],
      certifications: profile.certifications || [],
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
   * Update the authenticated user's profile with validation against the canonical taxonomy.
   *
   * @param {string} userId
   * @param {object} updates - Fields to update
   * @returns {object} Updated profile
   */
  async updateProfile(userId, updates = {}) {
    if (!updates || typeof updates !== 'object') {
      throw ApiError.badRequest('Invalid profile update payload');
    }

    // 1. Validate taxonomy constraints
    const validation = validateTaxonomySelection({
      track: updates.careerTrack,
      roleId: updates.targetRoleId,
      roleTitle: updates.targetRole,
      customRoleTitle: updates.customRoleTitle,
      jobFamily: updates.jobFamily !== undefined ? updates.jobFamily : null,
      experienceLevel: updates.experienceLevel,
      yearsOfExperience: updates.yearsOfExperience,
      currentStatus: updates.currentStatus,
    });

    if (!validation.isValid) {
      throw ApiError.badRequest(validation.error);
    }

    // 2. Whitelist allowed fields
    const allowedFields = [
      'bio',
      'professionalSummary',
      'headline',
      'education',
      'educationHistory',
      'skills',
      'professionalSkills',
      'skillCategories',
      'projects',
      'socialLinks',
      'targetRole',
      'targetRoleId',
      'customRoleTitle',
      'currentStatus',
      'careerTrack',
      'experienceLevel',
      'yearsOfExperience',
      'functionalDomain',
      'workExperience',
      'certifications',
      'achievements',
      'languages',
      'relevantDomains',
      'onboardingStatus',
      'location',
    ];

    const sanitized = {};

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        sanitized[key] = updates[key];
      }
    }

    // Track explicit manual provenance for user-edited fields so future resume syncs preserve them safely
    const existingProfileForProvenance = await Profile.findOne({ userId }).select('fieldSources').lean();
    const updatedFieldSources = { ...(existingProfileForProvenance?.fieldSources || {}) };
    if (updates.bio !== undefined || updates.professionalSummary !== undefined) {
      updatedFieldSources.summary = { source: 'manual', updatedAt: new Date() };
    }
    if (updates.headline !== undefined) {
      updatedFieldSources.headline = { source: 'manual', updatedAt: new Date() };
    }
    if (updates.skills !== undefined || updates.professionalSkills !== undefined) {
      updatedFieldSources.skills = { source: 'manual', updatedAt: new Date() };
    }
    if (updates.education !== undefined || updates.educationHistory !== undefined) {
      updatedFieldSources.education = { source: 'manual', updatedAt: new Date() };
    }
    if (updates.workExperience !== undefined && Array.isArray(sanitized.workExperience)) {
      sanitized.workExperience = sanitized.workExperience.map((item) => ({
        ...item,
        source: item?.source || 'manual',
      }));
    }
    if (updates.projects !== undefined && Array.isArray(sanitized.projects)) {
      sanitized.projects = sanitized.projects.map((item) => ({
        ...item,
        source: item?.source || 'manual',
      }));
    }
    if (updates.certifications !== undefined && Array.isArray(sanitized.certifications)) {
      sanitized.certifications = sanitized.certifications.map((item) => ({
        ...item,
        source: item?.source || 'manual',
      }));
    }
    sanitized.fieldSources = updatedFieldSources;

    // 3. Reconcile matched canonical role vs custom role
    if (validation.isCustomRole) {
      sanitized.targetRoleId = null;
      sanitized.targetRole = validation.targetRole;
      sanitized.customRoleTitle = validation.customRoleTitle;
    } else if (validation.normalizedRole) {
      sanitized.targetRoleId = validation.normalizedRole.role_id;
      sanitized.targetRole = validation.normalizedRole.title;
      sanitized.customRoleTitle = '';
      if (!sanitized.careerTrack || sanitized.careerTrack === TRACKS.UNSPECIFIED) {
        sanitized.careerTrack = validation.normalizedRole.track;
      }
      if (!sanitized.functionalDomain) {
        sanitized.functionalDomain = validation.normalizedRole.jobFamilyName;
      }
    }

    // 3b. Current professional status formatting
    if (sanitized.currentStatus !== undefined) {
      sanitized.currentStatus = sanitized.currentStatus ? String(sanitized.currentStatus).trim() : '';
    }

    // 3c. Handle yearsOfExperience and auto-resolve experienceLevel if not explicitly specified
    if (updates.yearsOfExperience !== undefined) {
      if (updates.yearsOfExperience === null || updates.yearsOfExperience === '') {
        sanitized.yearsOfExperience = null;
      } else {
        const parsed = Number(updates.yearsOfExperience);
        sanitized.yearsOfExperience = Number.isFinite(parsed) ? parsed : null;
      }
    }

    if (!sanitized.experienceLevel || sanitized.experienceLevel === 'UNSPECIFIED') {
      if (sanitized.yearsOfExperience !== null && sanitized.yearsOfExperience !== undefined) {
        sanitized.experienceLevel = resolveExperienceTierFromYears(sanitized.yearsOfExperience);
      }
    }

    // 4. Bidirectional skills synchronization
    if (sanitized.skills !== undefined && sanitized.professionalSkills === undefined) {
      sanitized.professionalSkills = Array.isArray(sanitized.skills) ? sanitized.skills : [];
    } else if (sanitized.professionalSkills !== undefined && sanitized.skills === undefined) {
      sanitized.skills = Array.isArray(sanitized.professionalSkills) ? sanitized.professionalSkills : [];
    }

    // 5. Avatar handling
    const avatar = updates.avatar || updates.avatarUrl;
    if (avatar !== undefined) {
      sanitized.avatarUrl = avatar;
    }

    // 6. Update MongoDB Profile document
    const profile = await Profile.findOneAndUpdate(
      { userId },
      { $set: sanitized },
      { new: true, upsert: true, runValidators: true }
    );

    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    // 7. Synchronize relational fields to MySQL user_profiles with retry & tracking
    const fieldsToSync = {};
    if (avatar !== undefined) fieldsToSync.avatar_url = avatar;
    if (sanitized.headline !== undefined) fieldsToSync.headline = sanitized.headline;
    if (sanitized.bio !== undefined) fieldsToSync.bio = sanitized.bio;
    if (sanitized.careerTrack !== undefined) fieldsToSync.career_track = sanitized.careerTrack;
    if (sanitized.experienceLevel !== undefined) fieldsToSync.experience_level = sanitized.experienceLevel;
    if (sanitized.yearsOfExperience !== undefined) {
      fieldsToSync.years_of_experience = sanitized.yearsOfExperience;
    }
    if (sanitized.targetRoleId !== undefined) fieldsToSync.target_role_id = sanitized.targetRoleId;
    if (sanitized.targetRole !== undefined) fieldsToSync.target_role = sanitized.targetRole;
    if (sanitized.customRoleTitle !== undefined) fieldsToSync.custom_role_title = sanitized.customRoleTitle || null;
    if (sanitized.currentStatus !== undefined) fieldsToSync.current_status = sanitized.currentStatus || null;
    if (sanitized.functionalDomain !== undefined) fieldsToSync.functional_domain = sanitized.functionalDomain;
    if (sanitized.onboardingStatus !== undefined) fieldsToSync.onboarding_status = sanitized.onboardingStatus;

    let syncResult = { success: true, retryCount: 0 };
    if (Object.keys(fieldsToSync).length > 0) {
      syncResult = await this._syncToMySqlWithRetry(userId, fieldsToSync);
    }

    const syncStatusUpdate = {
      mysqlSynced: syncResult.success,
      lastSyncedAt: syncResult.success ? new Date() : (profile.syncStatus?.lastSyncedAt || null),
      syncError: syncResult.success ? null : syncResult.error,
      retryCount: syncResult.retryCount,
    };

    await Profile.updateOne({ userId }, { $set: { syncStatus: syncStatusUpdate } });
    profile.syncStatus = syncStatusUpdate;

    if (!syncResult.success) {
      logger.error(`MySQL profile synchronization failed for user ${userId}: ${syncResult.error}`);
    } else {
      logger.info(`Profile updated and synced for user ${userId} [Track: ${profile.careerTrack || 'UNSPECIFIED'}]`);
    }

    const obj = profile.toObject ? profile.toObject() : profile;
    return {
      ...obj,
      avatar: obj.avatarUrl,
      avatarUrl: obj.avatarUrl,
    };
  }

  /**
   * Helper to execute MySQL profile sync with exponential backoff retries.
   *
   * @param {string} userId
   * @param {object} fieldsToSync - SQL column key-value map
   * @param {number} maxRetries - Default 3
   * @returns {Promise<{ success: boolean, retryCount: number, error?: string }>}
   */
  async _syncToMySqlWithRetry(userId, fieldsToSync, maxRetries = 3) {
    if (!fieldsToSync || Object.keys(fieldsToSync).length === 0) {
      return { success: true, retryCount: 0 };
    }

    const sqlUpdates = [];
    const sqlParams = [];

    for (const [col, val] of Object.entries(fieldsToSync)) {
      sqlUpdates.push(`up.${col} = ?`);
      sqlParams.push(val);
    }

    sqlParams.push(userId.toString(), userId.toString());
    const query = `UPDATE user_profiles up
                   JOIN users u ON up.user_id = u.id
                   SET ${sqlUpdates.join(', ')}
                   WHERE u.mongo_user_id = ? OR u.id = ?`;

    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await mysqlService.query(query, sqlParams);
        return { success: true, retryCount: attempt - 1 };
      } catch (err) {
        lastError = err;
        logger.warn(`MySQL profile sync attempt ${attempt}/${maxRetries} failed for user ${userId}: ${err.message}`);
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 50 * Math.pow(3, attempt - 1)));
        }
      }
    }

    return {
      success: false,
      retryCount: maxRetries,
      error: lastError ? lastError.message : 'Unknown MySQL sync failure',
    };
  }

  /**
   * Reconcile out-of-sync MongoDB Profile and MySQL user_profiles for a given user.
   *
   * @param {string} userId - User ID
   * @returns {Promise<object>} Reconciliation outcome
   */
  async reconcileProfileSync(userId) {
    const profile = await Profile.findOne({ userId });
    if (!profile) {
      throw ApiError.notFound('Profile not found');
    }

    const fieldsToSync = {
      career_track: profile.careerTrack || TRACKS.UNSPECIFIED,
      experience_level: profile.experienceLevel || 'UNSPECIFIED',
      years_of_experience: profile.yearsOfExperience === null ? null : profile.yearsOfExperience,
      target_role_id: profile.targetRoleId || null,
      target_role: profile.targetRole || null,
      custom_role_title: profile.customRoleTitle || null,
      current_status: profile.currentStatus || null,
      functional_domain: profile.functionalDomain || null,
      onboarding_status: profile.onboardingStatus || 'pending',
    };

    if (profile.headline) fieldsToSync.headline = profile.headline;
    if (profile.bio) fieldsToSync.bio = profile.bio;
    if (profile.avatarUrl) fieldsToSync.avatar_url = profile.avatarUrl;

    const syncResult = await this._syncToMySqlWithRetry(userId, fieldsToSync);

    const syncStatusUpdate = {
      mysqlSynced: syncResult.success,
      lastSyncedAt: syncResult.success ? new Date() : (profile.syncStatus?.lastSyncedAt || null),
      syncError: syncResult.success ? null : syncResult.error,
      retryCount: syncResult.retryCount,
    };

    await Profile.updateOne({ userId }, { $set: { syncStatus: syncStatusUpdate } });
    profile.syncStatus = syncStatusUpdate;

    return {
      success: syncResult.success,
      userId,
      syncedFields: Object.keys(fieldsToSync),
      syncStatus: syncStatusUpdate,
    };
  }

  /**
   * Complete Candidate Track-First Onboarding.
   * Enforces valid professional track, role, and tier, reconciles taxonomy,
   * updates MongoDB Profile and MySQL user_profiles with onboardingStatus = 'completed',
   * and tracks dual-database synchronization.
   *
   * @param {string} userId - Authenticated Candidate Mongo ObjectId
   * @param {object} onboardingData - Submitted onboarding profile data
   * @returns {Promise<object>} Completed Profile object
   */
  async completeOnboarding(userId, onboardingData = {}) {
    if (!onboardingData || typeof onboardingData !== 'object') {
      throw ApiError.badRequest('Invalid onboarding payload');
    }

    const { careerTrack, experienceLevel, targetRole, targetRoleId, customRoleTitle, jobFamily } = onboardingData;

    // 1. Mandatory track validation
    if (!careerTrack || (careerTrack !== TRACKS.TECHNICAL && careerTrack !== TRACKS.NON_TECHNICAL)) {
      throw ApiError.badRequest('A valid professional track (TECHNICAL or NON_TECHNICAL) is required to complete onboarding');
    }

    // 2. Mandatory role validation
    const effectiveRoleTitle = (targetRole || customRoleTitle || '').trim();
    if (!effectiveRoleTitle && !targetRoleId) {
      throw ApiError.badRequest('A valid target role is required to complete onboarding');
    }

    // 3. Mandatory canonical experience level validation
    if (!experienceLevel || experienceLevel === 'UNSPECIFIED') {
      throw ApiError.badRequest('A valid experience level tier is required to complete onboarding');
    }

    // 4. Validate taxonomy selection constraints
    const validation = validateTaxonomySelection({
      track: careerTrack,
      roleId: targetRoleId,
      roleTitle: effectiveRoleTitle,
      customRoleTitle: customRoleTitle || '',
      jobFamily: jobFamily || onboardingData.jobFamily || null,
      experienceLevel,
      yearsOfExperience: onboardingData.yearsOfExperience,
      currentStatus: onboardingData.currentStatus,
    });

    if (!validation.isValid) {
      throw ApiError.badRequest(validation.error);
    }

    // 5. Functional domain assignment if jobFamily is provided
    const functionalDomain = onboardingData.functionalDomain || jobFamily || validation.normalizedRole?.jobFamilyName || '';

    // 6. Build completed profile payload
    const payload = {
      ...onboardingData,
      careerTrack,
      experienceLevel,
      targetRole: validation.targetRole || effectiveRoleTitle,
      targetRoleId: validation.targetRoleId, // Explicitly NULL for custom roles, canonical ID string for canonical roles
      customRoleTitle: validation.customRoleTitle || '',
      currentStatus: onboardingData.currentStatus ? String(onboardingData.currentStatus).trim() : '',
      functionalDomain,
      onboardingStatus: 'completed',
    };

    logger.info(`Completing candidate onboarding for user ${userId} [Track: ${careerTrack}, Role: ${payload.targetRole}, Level: ${experienceLevel}]`);
    return await this.updateProfile(userId, payload);
  }
}

module.exports = new ProfileService();
