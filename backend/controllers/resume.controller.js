const resumeService = require('../services/resume.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Resume Controller — Handles AI resume upload, structured analysis,
 * version management, JD matching, and tailored interview question generation.
 */
class ResumeController {
  /**
   * POST /api/v1/resume/upload
   * Upload and analyze a resume file with Gemini
   */
  async uploadResume(req, res, next) {
    try {
      const targetRole = req.body.targetRole || 'Software Engineer';
      const analysis = await resumeService.analyzeResume(req.user.id, req.file, targetRole);
      return ApiResponse.success(res, 200, 'Resume uploaded and analyzed successfully', { analysis });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/versions
   * Retrieve all uploaded resume versions for the authenticated candidate
   */
  async getVersions(req, res, next) {
    try {
      const versions = await resumeService.getVersions(req.user.id);
      return ApiResponse.success(res, 200, 'Resume versions retrieved', { versions });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/versions/:versionId
   * Retrieve a specific resume version by ID or versionNumber
   */
  async getVersionById(req, res, next) {
    try {
      const { versionId } = req.params;
      const analysis = await resumeService.getVersionById(req.user.id, versionId);
      return ApiResponse.success(res, 200, 'Resume version details retrieved', { analysis });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/compare
   * Compare two resume versions to evaluate score changes and newly acquired skills
   */
  async compareVersions(req, res, next) {
    try {
      const { version1Id, version2Id } = req.body;
      const comparison = await resumeService.compareVersions(req.user.id, { version1Id, version2Id });
      return ApiResponse.success(res, 200, 'Resume versions compared successfully', { comparison });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/match-jd
   * Match user's resume against a Job Description
   */
  async matchJobDescription(req, res, next) {
    try {
      const { jobDescription, targetRole, resumeText } = req.body;
      const matchResult = await resumeService.matchJobDescription(req.user.id, {
        jobDescription,
        targetRole,
        resumeText,
      });
      return ApiResponse.success(res, 200, 'Job description match analysis completed', { match: matchResult });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/tailored-questions
   * Generate interview questions directly linked to resume bullet points
   */
  async generateTailoredQuestions(req, res, next) {
    try {
      const { targetRole, count, resumeText } = req.body;
      const questionSet = await resumeService.generateTailoredQuestions(req.user.id, {
        targetRole,
        count,
        resumeText,
      });
      return ApiResponse.success(res, 200, 'Tailored interview questions generated', questionSet);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/latest
   * Fetch user's most recent analyzed resume
   */
  async getLatestAnalysis(req, res, next) {
    try {
      const analysis = await resumeService.getLatestAnalysis(req.user.id);
      return ApiResponse.success(res, 200, 'Latest resume analysis retrieved', { analysis });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/gap-analysis
   * Skill gap analysis vs historical interview performance
   */
  async getSkillGap(req, res, next) {
    try {
      const { skills } = req.body;
      const analysis = await resumeService.getSkillGap(req.user.id, skills || [], req.user.mongoId);
      return ApiResponse.success(res, 200, 'Skill gap analysis retrieved', { analysis });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ResumeController();
