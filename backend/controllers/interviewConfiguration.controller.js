/**
 * interviewConfiguration.controller.js — Role-Aware Interview Configuration Controller
 */

const interviewConfigurationService = require('../services/interviewConfiguration.service');
const ApiResponse = require('../utils/apiResponse');

class InterviewConfigurationController {
  /**
   * GET /api/v1/interview-configurations
   * Lists interview configurations filtered by career track, role, or candidate profile
   */
  async listConfigurations(req, res, next) {
    try {
      const userId = req.user ? req.user._id : null;
      const userRole = req.user ? req.user.role : null;
      const result = await interviewConfigurationService.listConfigurations(userId, req.query, userRole);
      return ApiResponse.success(res, 200, 'Interview configurations retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interview-configurations/recommended
   * Retrieves recommended configurations tailored to the candidate's authenticated profile
   */
  async getRecommendedConfigurations(req, res, next) {
    try {
      const result = await interviewConfigurationService.getRecommendedConfigurations(req.user._id);
      return ApiResponse.success(res, 200, 'Recommended interview configurations retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interview-configurations/:id
   * Retrieves a single interview configuration by ID
   */
  async getConfiguration(req, res, next) {
    try {
      const userId = req.user ? req.user._id : null;
      const configuration = await interviewConfigurationService.getConfigurationById(req.params.id, userId);
      return ApiResponse.success(res, 200, 'Interview configuration retrieved', { configuration });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/interview-configurations/validate
   * Validates interview configuration selections against profile constraints
   */
  async validateConfiguration(req, res, next) {
    try {
      const userId = req.user?._id || null;
      const result = await interviewConfigurationService.validateConfiguration(userId, req.body);
      return ApiResponse.success(res, 200, 'Interview configuration is valid', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new InterviewConfigurationController();
