const reviewQueueService = require('../services/reviewQueue.service');
const ApiError = require('../utils/apiError');

/**
 * Review Queue Controller — Phase 6.5
 * Exposes administrative review queue management, session inspection,
 * dispute/adversarial resolution, and audit trails.
 */
class ReviewQueueController {
  /**
   * GET /api/v1/admin/review-queue
   * Retrieves paginated review queue items with optional filters.
   */
  async getQueue(req, res, next) {
    try {
      const { status = 'pending', filter = 'all', search = '', page = 1, limit = 20 } = req.query;
      const result = await reviewQueueService.getReviewQueue({ status, filter, search, page, limit });
      res.status(200).json({
        success: true,
        data: result.queue,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/review-queue/stats
   * Retrieves summary counts for the review queue.
   */
  async getStats(req, res, next) {
    try {
      const stats = await reviewQueueService.getReviewQueueStats();
      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/review-queue/:interviewId
   * Retrieves detailed session information for reviewer inspection.
   */
  async getSessionDetails(req, res, next) {
    try {
      const { interviewId } = req.params;
      const details = await reviewQueueService.getReviewSessionDetails(interviewId);
      res.status(200).json({
        success: true,
        data: details,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/review-queue/:interviewId/resolve
   * Submits an audit decision for a flagged interview session or question.
   */
  async resolveSession(req, res, next) {
    try {
      const { interviewId } = req.params;
      const requestContext = {
        ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'] || null,
        idempotencyKey: req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || req.body?.idempotencyKey || null,
      };
      const result = await reviewQueueService.resolveReviewSession(interviewId, req.body, req.user, requestContext);
      res.status(200).json({
        success: true,
        message: `Session resolved with action: ${result.action}`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/review-queue/:interviewId/audit-logs
   * Retrieves immutable audit log history for an interview session.
   */
  async getAuditLogs(req, res, next) {
    try {
      const { interviewId } = req.params;
      const logs = await reviewQueueService.getInterviewAuditLogs(interviewId);
      res.status(200).json({
        success: true,
        data: logs,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ReviewQueueController();
