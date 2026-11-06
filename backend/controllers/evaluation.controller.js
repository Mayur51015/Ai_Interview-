const evaluationService = require('../services/evaluation.service');
const ApiResponse = require('../utils/apiResponse');

class EvaluationController {
  async submitEvaluation(req, res, next) {
    try {
      const { requestId } = req.params;
      const result = await evaluationService.submitEvaluation(req.user.id, requestId, req.body);
      return ApiResponse.created(res, 'Interview evaluation submitted successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async submitReview(req, res, next) {
    try {
      const { requestId } = req.params;
      const result = await evaluationService.submitRecruiterReview(req.user.id, requestId, req.body);
      return ApiResponse.created(res, 'Recruiter review submitted successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async getReport(req, res, next) {
    try {
      const { requestId } = req.params;
      const report = await evaluationService.getEvaluationReport(req.user.id, requestId);
      return ApiResponse.success(res, 200, 'Interview evaluation report retrieved', report);
    } catch (error) {
      next(error);
    }
  }

  async listMyEvaluations(req, res, next) {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 10;
      const data = await evaluationService.listCandidateEvaluations(req.user.id, { page, limit });
      return ApiResponse.success(res, 200, 'Candidate evaluations retrieved', data.evaluations, data.pagination);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new EvaluationController();

