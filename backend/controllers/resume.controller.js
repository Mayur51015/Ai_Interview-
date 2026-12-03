const resumeService = require('../services/resume.service');
const resumeSyncService = require('../services/resumeSync.service');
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
      const options = {};
      if (process.env.NODE_ENV !== 'production' && req.headers['x-simulate-ai-error']) {
        options.simulateAiError = req.headers['x-simulate-ai-error'];
      }
      const analysis = await resumeService.analyzeResume(req.user.id, req.file, targetRole, options);
      return ApiResponse.success(res, 200, 'Resume uploaded and analyzed successfully', {
        analysis,
        syncPreviewAvailable: Boolean(analysis && !analysis.extractionFailed),
        profileSyncStatus: analysis?.profileSync?.status || null,
      });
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
      const { jobDescription, targetRole, resumeText, versionId } = req.body;
      const matchResult = await resumeService.matchJobDescription(req.user.id, {
        jobDescription,
        targetRole,
        resumeText,
        versionId,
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
      const { targetRole, count, resumeText, versionId } = req.body;
      const questionSet = await resumeService.generateTailoredQuestions(req.user.id, {
        targetRole,
        count,
        resumeText,
        versionId,
      });
      return ApiResponse.success(res, 200, 'Tailored interview questions generated', questionSet);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/latest
   * Fetch candidate's latest successful analyzed resume (with latest attempt metadata)
   */
  async getLatestAnalysis(req, res, next) {
    try {
      const canonicalUserId = String(req.user.id);
      const latestSuccessful = await resumeService.getLatestSuccessful(canonicalUserId);
      const latestAttempt = await resumeService.getLatestAttempt(canonicalUserId);
      const analysis = latestSuccessful || latestAttempt;
      const hasPendingOrFailedAttempt = Boolean(
        latestAttempt && latestAttempt.status !== 'COMPLETED'
      );

      return ApiResponse.success(res, 200, 'Latest resume analysis retrieved', {
        analysis,
        latestSuccessful,
        latestAttempt,
        hasPendingOrFailedAttempt,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/versions/:versionId/retry
   * Retry AI analysis on a failed or retryable resume version
   */
  async retryAnalysis(req, res, next) {
    try {
      const { versionId } = req.params;
      const analysis = await resumeService.retryAnalysis(req.user.id, versionId);
      return ApiResponse.success(res, 200, 'Resume analysis retried successfully', { analysis });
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

  /**
   * GET /api/v1/resume/versions/:versionId/extracted
   * Retrieve sanitized structured extraction payload for a resume version
   */
  async getExtractedInfo(req, res, next) {
    try {
      const versionId = req.params.versionId || 'latest';
      const data = await resumeSyncService.getExtractedInformation(req.user, versionId);
      return ApiResponse.success(res, 200, 'Extracted resume profile data retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/versions/:versionId/profile-sync-preview
   * GET /api/v1/resume/latest/profile-sync-preview
   * Generate diff & conflict preview between extracted resume data and current profile
   */
  async previewProfileSync(req, res, next) {
    try {
      const versionId = req.params.versionId || req.query.versionId || 'latest';
      const data = await resumeSyncService.previewProfileSync(req.user, versionId);
      return ApiResponse.success(res, 200, 'Resume-to-profile synchronization preview generated', data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/resume/versions/:versionId/profile-sync
   * POST /api/v1/resume/latest/profile-sync
   * Confirm, customize, and persist approved resume-to-profile changes safely
   */
  async confirmProfileSync(req, res, next) {
    try {
      const versionId = req.params.versionId || req.body?.versionId || 'latest';
      const data = await resumeSyncService.confirmProfileSync(req.user, versionId, req.body || {}, {
        ipAddress: req.ip,
      });
      const message = data.isDuplicate
        ? 'Resume profile synchronization already applied (idempotent replay)'
        : 'Resume profile synchronization saved successfully';
      return ApiResponse.success(res, 200, message, data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/resume/profile-sync/status
   * Retrieve current sync status, provenance metadata, and recent audit logs
   */
  async getSyncStatus(req, res, next) {
    try {
      const versionId = req.params.versionId || req.query.versionId || null;
      const data = await resumeSyncService.getSyncStatus(req.user, versionId);
      return ApiResponse.success(res, 200, 'Resume-to-profile synchronization status retrieved', data);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ResumeController();
