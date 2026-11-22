/**
 * interviewConfiguration.service.js — Role-Aware Interview Configuration Service
 *
 * Orchestrates:
 * - Profile-aware interview configuration discovery
 * - Tailored recommendations (Primary & Complementary)
 * - Candidate configuration validation & guardrails
 */

const interviewConfigEngine = require('../utils/interviewConfigEngine');
const Profile = require('../models/Profile');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

class InterviewConfigurationService {
  /**
   * Resolves a candidate profile from MongoDB and MySQL for configuration resolution
   * @param {string} userId
   * @returns {Promise<object>}
   */
  async getCandidateProfile(userId) {
    if (!userId) return null;
    const mongoProfile = await Profile.findOne({ userId }).lean();

    const profile = mongoProfile
      ? {
          ...mongoProfile,
          careerTrack: mongoProfile.careerTrack || 'UNSPECIFIED',
          experienceLevel: mongoProfile.experienceLevel || 'UNSPECIFIED',
          targetRole: mongoProfile.targetRole || mongoProfile.customRoleTitle || null,
          targetRoleId: mongoProfile.targetRoleId || null,
          functionalDomain: mongoProfile.functionalDomain || mongoProfile.jobFamily || null,
          jobFamily: mongoProfile.jobFamily || mongoProfile.functionalDomain || null,
          customRoleTitle: mongoProfile.customRoleTitle || null,
        }
      : {
          userId,
          careerTrack: 'UNSPECIFIED',
          experienceLevel: 'UNSPECIFIED',
          targetRole: null,
          targetRoleId: null,
          functionalDomain: null,
          jobFamily: null,
          customRoleTitle: null,
        };

    // Check MySQL user_profiles for authoritative/synced profile attributes
    try {
      const mysqlRow = await mysqlService.queryOne(
        `SELECT up.career_track, up.experience_level, up.years_of_experience, up.target_role, up.target_role_id,
                up.functional_domain, up.functional_domain AS job_family, up.custom_role_title
         FROM user_profiles up
         JOIN users u ON up.user_id = u.id
         WHERE u.mongo_user_id = ? OR u.id = ?`,
        [userId.toString(), userId.toString()]
      );
      if (mysqlRow) {
        if (!profile.careerTrack || profile.careerTrack === 'UNSPECIFIED') {
          profile.careerTrack = mysqlRow.career_track || 'UNSPECIFIED';
        }
        if (!profile.experienceLevel || profile.experienceLevel === 'UNSPECIFIED') {
          profile.experienceLevel = mysqlRow.experience_level || 'UNSPECIFIED';
        }
        if (!profile.targetRoleId) {
          profile.targetRoleId = mysqlRow.target_role_id || null;
        }
        if (!profile.functionalDomain) {
          profile.functionalDomain = mysqlRow.functional_domain || null;
        }
        if (!profile.jobFamily) {
          profile.jobFamily = profile.functionalDomain || mysqlRow.job_family || null;
        }
        if (!profile.customRoleTitle) {
          profile.customRoleTitle = mysqlRow.custom_role_title || null;
        }
        if (!profile.targetRole) {
          profile.targetRole = mysqlRow.target_role || mysqlRow.custom_role_title || profile.targetRole || null;
        }
        if (profile.yearsOfExperience === null || profile.yearsOfExperience === undefined) {
          if (mysqlRow.years_of_experience !== null && mysqlRow.years_of_experience !== undefined) {
            profile.yearsOfExperience = Number(mysqlRow.years_of_experience);
          }
        }
      }
    } catch (err) {
      logger.warn('MySQL profile lookup error in interview config service:', err.message);
    }

    return profile;
  }

  /**
   * Lists interview configurations filtered by query params or authenticated user profile
   */
  async listConfigurations(userId, filters = {}, userRole = null) {
    let profile = null;
    if (userId) {
      profile = await this.getCandidateProfile(userId);
    }

    const normalizedRole = userRole ? String(userRole).toUpperCase().trim() : null;
    const isAdminOrRecruiter = normalizedRole === 'ADMIN' || normalizedRole === 'RECRUITER';

    // Derive candidate profile strictly from server DB for authenticated candidates (never allow query overrides)
    const effectiveProfile =
      userId && !isAdminOrRecruiter
        ? {
            careerTrack: profile?.careerTrack || 'UNSPECIFIED',
            experienceLevel: profile?.experienceLevel || 'UNSPECIFIED',
            yearsOfExperience: profile?.yearsOfExperience ?? null,
            targetRole: profile?.targetRole || null,
            targetRoleId: profile?.targetRoleId ?? null,
            jobFamily: profile?.jobFamily || profile?.functionalDomain || null,
            functionalDomain: profile?.functionalDomain || profile?.jobFamily || null,
            customRoleTitle: profile?.customRoleTitle || null,
          }
        : {
            careerTrack: filters.track || profile?.careerTrack || 'UNSPECIFIED',
            experienceLevel: filters.experienceLevel || profile?.experienceLevel || 'UNSPECIFIED',
            yearsOfExperience: profile?.yearsOfExperience ?? null,
            targetRole: filters.role || profile?.targetRole || null,
            targetRoleId: filters.roleId !== undefined ? filters.roleId : profile?.targetRoleId ?? null,
            jobFamily: filters.jobFamily || profile?.jobFamily || profile?.functionalDomain || null,
            functionalDomain: filters.jobFamily || profile?.functionalDomain || profile?.jobFamily || null,
            customRoleTitle: profile?.customRoleTitle || null,
          };

    const configurations = interviewConfigEngine.getConfigurationsForProfile(effectiveProfile);
    return {
      configurations,
      total: configurations.length,
      filtersApplied: effectiveProfile,
    };
  }

  /**
   * Retrieves recommended configurations tailored to the authenticated user's profile
   */
  async getRecommendedConfigurations(userId) {
    if (!userId) {
      throw ApiError.unauthorized('Authentication required to get recommended interview configurations.');
    }
    const profile = await this.getCandidateProfile(userId);
    return interviewConfigEngine.getRecommendedConfigurations(profile);
  }

  /**
   * Retrieves a specific configuration by ID
   */
  async getConfigurationById(configId, userId = null) {
    if (!configId || typeof configId !== 'string') {
      throw ApiError.badRequest('Configuration ID is required.');
    }

    let profile = null;
    if (userId) {
      profile = await this.getCandidateProfile(userId);
    }

    // Check directly in user-calibrated configs if user profile is known
    if (profile) {
      const configs = interviewConfigEngine.getConfigurationsForProfile(profile);
      const found = configs.find(
        (c) => c.id === configId || c.configurationId === configId || c.interviewTypeId === configId
      );
      if (found) return found;
    }

    // Match across all catalog interview types
    const allTypes = interviewConfigEngine.getAllInterviewTypes();
    let matchedType = null;
    let matchedExp = profile?.experienceLevel || 'FRESHER';

    for (const t of allTypes) {
      if (configId === t.id || configId === `cfg_${t.id}`) {
        matchedType = t;
        break;
      }
      if (configId.startsWith(`cfg_${t.id}_`)) {
        matchedType = t;
        const remainder = configId.slice(`cfg_${t.id}_`.length).toUpperCase();
        if (['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'].includes(remainder)) {
          matchedExp = remainder;
        }
        break;
      }
    }

    if (matchedType) {
      const candidateConfigs = interviewConfigEngine.getConfigurationsForProfile({
        careerTrack: matchedType.track,
        experienceLevel: matchedExp,
        targetRole: profile?.targetRole || 'Professional',
        targetRoleId: profile?.targetRoleId || null,
      });
      const found = candidateConfigs.find((c) => c.interviewTypeId === matchedType.id);
      if (found) return found;
    }

    throw ApiError.notFound(`Interview configuration "${configId}" not found.`);
  }

  /**
   * Validates a candidate's selected configuration parameters before interview launch
   */
  async validateConfiguration(userId, selection = {}) {
    if (!userId) {
      throw ApiError.unauthorized('Authentication is required to validate interview configurations');
    }
    const profile = await this.getCandidateProfile(userId);
    return interviewConfigEngine.validateConfiguration(selection, profile);
  }
}

module.exports = new InterviewConfigurationService();
