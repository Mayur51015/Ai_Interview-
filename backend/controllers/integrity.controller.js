const integrityService = require('../services/assessmentIntegrity.service');
const ApiResponse = require('../utils/apiResponse');

class IntegrityController {
  async getPolicy(req, res, next) {
    try {
      const policy = await integrityService.getActivePolicy();
      return ApiResponse.success(res, 200, 'Assessment integrity policy retrieved', { policy });
    } catch (error) {
      next(error);
    }
  }

  async updatePolicy(req, res, next) {
    try {
      const policy = await integrityService.updatePolicy(req.user, req.body);
      return ApiResponse.success(res, 200, 'Assessment integrity policy updated', { policy });
    } catch (error) {
      next(error);
    }
  }

  async listMyAttempts(req, res, next) {
    try {
      const attempts = await integrityService.listCandidateAttempts(req.user._id);
      return ApiResponse.success(res, 200, 'Candidate assessment attempts retrieved', { attempts });
    } catch (error) {
      next(error);
    }
  }

  async getAttemptState(req, res, next) {
    try {
      const state = await integrityService.getCandidateAttemptState(req.user._id, req.params.attemptId);
      return ApiResponse.success(res, 200, 'Assessment integrity state retrieved', state);
    } catch (error) {
      next(error);
    }
  }

  async recordEvent(req, res, next) {
    try {
      const result = await integrityService.recordEvent(req.user._id, req.params.attemptId, req.body);
      return ApiResponse.success(res, 200, result.deduplicated ? 'Duplicate event handled cleanly' : 'Integrity event recorded', result);
    } catch (error) {
      next(error);
    }
  }

  async acknowledgeWarning(req, res, next) {
    try {
      const result = await integrityService.acknowledgeWarning(
        req.user._id,
        req.params.attemptId,
        req.body?.eventId || null
      );
      return ApiResponse.success(res, 200, 'Integrity warning acknowledged', result);
    } catch (error) {
      next(error);
    }
  }

  async requestReassessment(req, res, next) {
    try {
      const attempt = await integrityService.requestReassessment(req.user._id, req.params.attemptId, req.body);
      return ApiResponse.success(res, 200, 'Reassessment request submitted for administrator review', { attempt });
    } catch (error) {
      next(error);
    }
  }

  async startApprovedReassessment(req, res, next) {
    try {
      const started = await integrityService.startApprovedReassessment(
        req.user._id,
        req.params.attemptId,
        req.body
      );
      return ApiResponse.created(res, 'Approved reassessment attempt started', started);
    } catch (error) {
      next(error);
    }
  }

  // ── Admin Endpoints ─────────────────────────────────────────────

  async listAdminAttempts(req, res, next) {
    try {
      const { status, flaggedOnly, search, page, limit } = req.query;
      const result = await integrityService.listAdminAttempts({
        status,
        flaggedOnly,
        search,
        page,
        limit,
      });
      return ApiResponse.success(res, 200, 'Assessment integrity attempts retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getAdminAttemptDetail(req, res, next) {
    try {
      const detail = await integrityService.getAdminAttemptDetail(req.params.attemptId);
      return ApiResponse.success(res, 200, 'Assessment attempt timeline retrieved', detail);
    } catch (error) {
      next(error);
    }
  }

  async submitAdminDecision(req, res, next) {
    try {
      const attempt = await integrityService.submitAdminDecision(req.user, req.params.attemptId, req.body);
      return ApiResponse.success(res, 200, `Assessment attempt updated to ${attempt.reviewStatus}`, { attempt });
    } catch (error) {
      next(error);
    }
  }

  async purgeAttemptEvidence(req, res, next) {
    try {
      const result = await integrityService.purgeAttemptEvidence(req.user, req.params.attemptId);
      return ApiResponse.success(res, 200, 'Encrypted integrity metadata purged', result);
    } catch (error) {
      next(error);
    }
  }

  async purgeExpiredEvidence(req, res, next) {
    try {
      const result = await integrityService.purgeExpiredEvidence(req.user);
      return ApiResponse.success(res, 200, 'Expired retention metadata purged', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new IntegrityController();
