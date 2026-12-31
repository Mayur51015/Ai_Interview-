const interviewService = require('../services/interview.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Interview Controller — thin layer that delegates to InterviewService
 * and formats HTTP responses.
 */
class InterviewController {
  /**
   * POST /api/v1/interviews/start
   * Start a new interview session
   */
  async startInterview(req, res, next) {
    try {
      const {
        category,
        role,
        difficulty,
        totalQuestions,
        configurationId,
        interviewType,
        competencies,
        durationMinutes,
        careerTrack,
        experienceLevel,
        targetRoleId,
        targetRole,
        functionalDomain,
        jobFamily,
        customRoleTitle,
        customQuestion,
        blueprintId,
        assessmentMode,
        integrityConsent,
      } = req.body;
      const result = await interviewService.startInterview(req.user._id, {
        category,
        role,
        difficulty,
        totalQuestions,
        configurationId,
        interviewType,
        competencies,
        durationMinutes,
        careerTrack,
        experienceLevel,
        targetRoleId,
        targetRole,
        functionalDomain,
        jobFamily,
        customRoleTitle,
        customQuestion,
        blueprintId: blueprintId || null,
        assessmentMode: assessmentMode || 'practice',
        integrityConsent: integrityConsent || null,
      });

      return ApiResponse.created(res, 'Interview started successfully', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/interviews/:id/answer
   * Submit an answer to the current question
   */
  async submitAnswer(req, res, next) {
    try {
      const { answerText, inputMethod, questionId } = req.body;
      const result = await interviewService.submitAnswer(req.user._id, req.params.id, {
        answerText,
        inputMethod,
        questionId,
      });

      return ApiResponse.success(res, 200, 'Answer evaluated successfully', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/interviews/:id/complete
   * Complete the interview and generate report
   */
  async completeInterview(req, res, next) {
    try {
      const report = await interviewService.completeInterview(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Interview completed. Report generated.', { report });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/interviews/:id/cancel
   * Cancel an active interview
   */
  async cancelInterview(req, res, next) {
    try {
      const result = await interviewService.cancelInterview(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, result.message);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interviews
   * List user's interviews with pagination and filters
   */
  async listInterviews(req, res, next) {
    try {
      const { page, limit, status, category } = req.query;
      const result = await interviewService.listInterviews(req.user._id, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 10,
        status,
        category,
      });

      return ApiResponse.success(res, 200, 'Interviews retrieved', result.interviews, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interviews/active
   * Get candidate's currently active interview session if any
   */
  async getActiveInterview(req, res, next) {
    try {
      const active = await interviewService.getActiveInterview(req.user._id);
      return ApiResponse.success(res, 200, 'Active interview status retrieved', { active });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interviews/:id
   * Get a single interview by ID
   */
  async getInterview(req, res, next) {
    try {
      const interview = await interviewService.getInterview(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Interview retrieved', { interview });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interviews/:id/report
   * Get the report for a completed interview
   */
  async getReport(req, res, next) {
    try {
      const report = await interviewService.getReport(req.user._id, req.params.id, req.user.role);
      return ApiResponse.success(res, 200, 'Report retrieved', { report });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/interviews/:id/responses
   * Get all Q&A responses for an interview
   */
  async getResponses(req, res, next) {
    try {
      const responses = await interviewService.getResponses(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Responses retrieved', { responses });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new InterviewController();
