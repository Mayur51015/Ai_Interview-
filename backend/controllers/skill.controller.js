const skillService = require('../services/skill.service');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

/**
 * Skill Controller — ML-01 Intelligent Skill Gap Detection Engine.
 */
class SkillController {
  /**
   * POST /api/v1/skills/analyze
   * Trigger on-demand evidence aggregation and skill intelligence analysis.
   */
  async analyzeSkills(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication required');
      }

      const { targetRole, weightOverrides } = req.body || {};

      // Input Validation
      let safeRole = 'Full Stack Developer';
      if (targetRole !== undefined && targetRole !== null) {
        if (typeof targetRole !== 'string' || !targetRole.trim() || targetRole.length > 100) {
          throw ApiError.badRequest('Invalid targetRole. Must be a non-empty string under 100 characters.');
        }
        safeRole = targetRole.trim();
      }

      let safeWeights = null;
      if (weightOverrides && typeof weightOverrides === 'object') {
        safeWeights = {};
        for (const [k, v] of Object.entries(weightOverrides)) {
          const num = Number(v);
          if (isNaN(num) || num < 0.0 || num > 1.0) {
            throw ApiError.badRequest(`Invalid weight override for '${k}'. Must be a number between 0.0 and 1.0.`);
          }
          safeWeights[k] = num;
        }
      }

      const result = await skillService.analyzeCandidate(req.user, {
        targetRole: safeRole,
        weightOverrides: safeWeights,
      });

      return ApiResponse.success(res, 200, 'Skill gap analysis completed successfully', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/skills/profile
   * Get candidate's current competency profile.
   */
  async getProfile(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication required');
      }

      const profile = await skillService.getProfile(req.user);
      return ApiResponse.success(res, 200, 'Competency profile retrieved', profile);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/skills/gaps
   * Get candidate's gap analysis against target role.
   */
  async getGaps(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication required');
      }

      const rawRole = req.query.targetRole;
      const targetRole = typeof rawRole === 'string' && rawRole.trim() ? rawRole.trim() : 'Full Stack Developer';
      const gapAnalysis = await skillService.getGaps(req.user, targetRole);

      return ApiResponse.success(res, 200, 'Skill gap analysis retrieved', gapAnalysis);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/skills/recommendations
   * Get deterministic personalized recommendations for improvement.
   */
  async getRecommendations(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication required');
      }

      const rawRole = req.query.targetRole;
      const targetRole = typeof rawRole === 'string' && rawRole.trim() ? rawRole.trim() : 'Full Stack Developer';
      const recommendations = await skillService.getRecommendations(req.user, targetRole);

      return ApiResponse.success(res, 200, 'Recommendations retrieved', recommendations);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/skills/roles
   * Get available target job role profiles.
   */
  async getRoles(req, res, next) {
    try {
      const roles = await skillService.getRoles();
      return ApiResponse.success(res, 200, 'Job roles retrieved', roles);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/skills/candidates/:candidateId/profile
   * Recruiter view of a candidate's skill profile and gap analysis.
   */
  async getCandidateProfileForRecruiter(req, res, next) {
    try {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication required');
      }

      const { candidateId } = req.params;
      const targetRole = req.query.targetRole || 'Full Stack Developer';

      const dossier = await skillService.getCandidateProfileForRecruiter(req.user, candidateId, targetRole);
      return ApiResponse.success(res, 200, 'Candidate skill dossier retrieved', dossier);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new SkillController();
