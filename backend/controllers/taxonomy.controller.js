const {
  TRACKS,
  EXPERIENCE_LEVELS,
  JOB_FAMILIES,
  ROLES,
  findRole,
  getTaxonomyData,
  getDomainFocusRecommendations,
} = require('../utils/taxonomy');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

/**
 * Taxonomy Controller — exposes canonical professional tracks, experience levels,
 * job families, and extensible role definitions for frontend and client consumption.
 */
class TaxonomyController {
  /**
   * GET /api/v1/taxonomy
   * Returns entire taxonomy tree
   */
  getCompleteTaxonomy(req, res, next) {
    try {
      const data = getTaxonomyData();
      return ApiResponse.success(res, 200, 'Canonical taxonomy retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/tracks
   */
  getTracks(req, res, next) {
    try {
      const tracks = [
        { id: TRACKS.TECHNICAL, name: 'Technical', description: 'Engineering, software, data, security, and cloud technologies' },
        { id: TRACKS.NON_TECHNICAL, name: 'Non-Technical', description: 'Sales, marketing, HR, finance, business analysis, and operations' },
      ];
      return ApiResponse.success(res, 200, 'Professional tracks retrieved', { tracks });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/experience-levels
   */
  getExperienceLevels(req, res, next) {
    try {
      const levels = Object.values(EXPERIENCE_LEVELS);
      return ApiResponse.success(res, 200, 'Experience levels retrieved', { experienceLevels: levels });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/job-families
   * Optional query: ?track=TECHNICAL | NON_TECHNICAL
   */
  getJobFamilies(req, res, next) {
    try {
      const { track } = req.query;
      let families = Object.values(JOB_FAMILIES);
      if (track) {
        families = families.filter((f) => f.track.toUpperCase() === track.toUpperCase());
      }
      return ApiResponse.success(res, 200, 'Job families retrieved', { jobFamilies: families });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/roles
   * Optional query: ?track=TECHNICAL | NON_TECHNICAL, ?jobFamily=...
   */
  getRoles(req, res, next) {
    try {
      const { track, jobFamily, search } = req.query;
      let roles = ROLES.filter((r) => r.isActive);

      if (track) {
        roles = roles.filter((r) => r.track.toUpperCase() === track.toUpperCase());
      }
      if (jobFamily) {
        roles = roles.filter((r) => r.jobFamily.toLowerCase() === jobFamily.toLowerCase());
      }
      if (search) {
        const term = search.toLowerCase().trim();
        roles = roles.filter(
          (r) =>
            r.title.toLowerCase().includes(term) ||
            r.skills.some((s) => s.toLowerCase().includes(term)) ||
            r.description.toLowerCase().includes(term)
        );
      }

      return ApiResponse.success(res, 200, 'Role definitions retrieved', { roles, total: roles.length });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/roles/:roleId
   */
  getRoleById(req, res, next) {
    try {
      const role = findRole(req.params.roleId);
      if (!role) {
        throw ApiError.notFound(`Role "${req.params.roleId}" not found in canonical taxonomy`);
      }
      return ApiResponse.success(res, 200, 'Role details retrieved', { role });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/taxonomy/recommendations
   * Authoritative backend-owned domain focus recommendations.
   * Query params: ?careerTrack=...&experienceLevel=...&targetRoleId=...&targetRole=...&customRoleTitle=...&functionalDomain=...
   */
  getRecommendations(req, res, next) {
    try {
      const {
        careerTrack,
        track,
        experienceLevel,
        level,
        targetRoleId,
        targetRole,
        roleId,
        roleTitle,
        customRoleTitle,
        functionalDomain,
      } = req.query;

      const profileContext = {
        careerTrack: careerTrack || track || req.user?.careerTrack,
        experienceLevel: experienceLevel || level || req.user?.experienceLevel,
        targetRoleId: targetRoleId || roleId || req.user?.targetRoleId,
        targetRole: targetRole || roleTitle || req.user?.targetRole,
        customRoleTitle: customRoleTitle || req.user?.customRoleTitle,
        functionalDomain: functionalDomain || req.user?.functionalDomain,
      };

      const recommendations = getDomainFocusRecommendations(profileContext);
      return ApiResponse.success(res, 200, 'Domain focus recommendations retrieved successfully', {
        recommendations,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new TaxonomyController();
