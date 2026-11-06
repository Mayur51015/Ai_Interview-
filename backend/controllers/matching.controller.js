const matchingService = require('../services/matching.service');
const ApiResponse = require('../utils/apiResponse');

class MatchingController {
  /**
   * Fresher creates on-demand mock interview request.
   */
  async createRequest(req, res, next) {
    try {
      const fresherId = req.user.uuid || req.user.id;
      const result = await matchingService.createInterviewRequest(fresherId, req.body);
      return ApiResponse.created(res, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Fresher gets current request status.
   */
  async getRequestStatus(req, res, next) {
    try {
      const fresherId = req.user.uuid || req.user.id;
      const result = await matchingService.getRequestStatus(fresherId, req.params.requestId);
      return ApiResponse.success(res, 200, 'Request status retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Fresher gets list of recent/active interview requests.
   */
  async getMyRequests(req, res, next) {
    try {
      const fresherId = req.user.uuid || req.user.id;
      const requests = await matchingService.getMyRequests(fresherId);
      return ApiResponse.success(res, 200, 'Candidate interview requests retrieved', { requests });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Fresher cancels request.
   */
  async cancelRequest(req, res, next) {
    try {
      const fresherId = req.user.uuid || req.user.id;
      const result = await matchingService.cancelInterviewRequest(fresherId, req.params.requestId);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Recruiter gets currently active incoming offer.
   */
  async getActiveOffer(req, res, next) {
    try {
      const recruiterId = req.user.uuid || req.user.id;
      const offer = await matchingService.getActiveOfferForRecruiter(recruiterId);
      return ApiResponse.success(res, 200, offer ? 'Active offer retrieved' : 'No active offers', offer);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Recruiter responds to offer (accept / decline).
   */
  async respondToOffer(req, res, next) {
    try {
      const recruiterId = req.user.uuid || req.user.id;
      const accept =
        typeof req.body.accept === 'boolean'
          ? req.body.accept
          : req.body.action === 'accept';
      const result = await matchingService.respondToOffer(
        recruiterId,
        req.params.assignmentId,
        { accept }
      );
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new MatchingController();

