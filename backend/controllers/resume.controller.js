const resumeService = require('../services/resume.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Resume Controller — handles resume upload, analysis, and skill gap endpoints.
 */
class ResumeController {
  /**
   * POST /api/v1/resume/upload
   * Upload and analyze a resume
   */
  async uploadResume(req, res, next) {
    try {
      const analysis = await resumeService.analyzeResume(req.user._id, req.file);
      return ApiResponse.success(res, 200, 'Resume analyzed successfully', { analysis });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/generate-questions
   * Generate personalized interview questions from resume skills
   */
  async generateQuestionSet(req, res, next) {
    try {
      const { skills, targetRole, difficulty, totalQuestions } = req.body;
      const questionSet = await resumeService.generateQuestionSet(req.user._id, {
        skills: skills || [],
        targetRole: targetRole || 'Fresher',
        difficulty: difficulty || 'beginner',
        totalQuestions: totalQuestions || 5,
      });
      return ApiResponse.success(res, 200, 'Personalized question set generated', { questionSet });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/skill-gap
   * Get skill gap analysis based on provided skills list
   */
  async getSkillGap(req, res, next) {
    try {
      const { skills } = req.body;
      const analysis = await resumeService.getSkillGapAnalysis(req.user._id, skills || []);
      return ApiResponse.success(res, 200, 'Skill gap analysis retrieved', { analysis });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ResumeController();
