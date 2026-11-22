const expertInterviewerService = require('../services/expertInterviewer.service');
const ApiResponse = require('../utils/apiResponse');

class ExpertInterviewerController {
  // ─── Profile Endpoints ──────────────────────────────────────────────────

  async getMyProfile(req, res, next) {
    try {
      const profile = await expertInterviewerService.getProfileByUserId(req.user.id);
      return ApiResponse.success(res, 200, 'Interviewer profile retrieved', { profile });
    } catch (error) {
      next(error);
    }
  }

  async registerOrUpdateProfile(req, res, next) {
    try {
      const profile = await expertInterviewerService.registerOrUpdateProfile(req.user.id, req.body);
      return ApiResponse.success(res, 200, 'Interviewer profile saved successfully', { profile });
    } catch (error) {
      next(error);
    }
  }

  async setAvailabilityStatus(req, res, next) {
    try {
      const { status } = req.body;
      const result = await expertInterviewerService.setAvailabilityStatus(req.user.id, status);
      return ApiResponse.success(res, 200, `Interviewer status updated to ${status}`, result);
    } catch (error) {
      next(error);
    }
  }

  async getPublicProfile(req, res, next) {
    try {
      const { id } = req.params;
      const profile = await expertInterviewerService.getProfileById(id, req.user);
      return ApiResponse.success(res, 200, 'Interviewer profile details retrieved', { profile });
    } catch (error) {
      next(error);
    }
  }

  // ─── Candidate Discovery ────────────────────────────────────────────────

  async listVerifiedInterviewers(req, res, next) {
    try {
      const result = await expertInterviewerService.listVerifiedInterviewers(req.query);
      return ApiResponse.success(res, 200, 'Verified expert interviewers retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  // ─── Availability Management ────────────────────────────────────────────

  async getMyAvailability(req, res, next) {
    try {
      const result = await expertInterviewerService.getMyAvailability(req.user.id);
      return ApiResponse.success(res, 200, 'Availability configuration retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async setAvailability(req, res, next) {
    try {
      const result = await expertInterviewerService.setAvailability(req.user.id, req.body);
      return ApiResponse.success(res, 200, 'Availability rules updated successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async deleteAvailabilityRule(req, res, next) {
    try {
      const { id } = req.params;
      const result = await expertInterviewerService.deleteAvailabilityRule(req.user.id, id);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  async getAvailableSlots(req, res, next) {
    try {
      const { interviewerId } = req.params;
      const { date, durationMinutes, clientTimezone } = req.query;
      const result = await expertInterviewerService.getAvailableSlots(interviewerId, {
        date,
        durationMinutes,
        clientTimezone,
      });
      return ApiResponse.success(res, 200, 'Available interview slots computed', result);
    } catch (error) {
      next(error);
    }
  }

  // ─── Free Booking Workflow ──────────────────────────────────────────────

  async createBooking(req, res, next) {
    try {
      const booking = await expertInterviewerService.createBooking(req.user.id, req.body);
      return ApiResponse.created(res, 'Free interview request submitted successfully', { booking });
    } catch (error) {
      next(error);
    }
  }

  async getCandidateBookings(req, res, next) {
    try {
      const result = await expertInterviewerService.getCandidateBookings(req.user.id, req.query);
      return ApiResponse.success(res, 200, 'Candidate interview bookings retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getInterviewerBookings(req, res, next) {
    try {
      const result = await expertInterviewerService.getInterviewerBookings(req.user.id, req.query);
      return ApiResponse.success(res, 200, 'Interviewer bookings retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getBooking(req, res, next) {
    try {
      const { id } = req.params;
      const booking = await expertInterviewerService.getBookingById(id, req.user);
      return ApiResponse.success(res, 200, 'Booking details retrieved', { booking });
    } catch (error) {
      next(error);
    }
  }

  async acceptBooking(req, res, next) {
    try {
      const { id } = req.params;
      const booking = await expertInterviewerService.acceptBooking(req.user.id, id);
      return ApiResponse.success(res, 200, 'Interview booking accepted', { booking });
    } catch (error) {
      next(error);
    }
  }

  async rejectBooking(req, res, next) {
    try {
      const { id } = req.params;
      const { rejectionReason } = req.body;
      const booking = await expertInterviewerService.rejectBooking(req.user.id, id, rejectionReason);
      return ApiResponse.success(res, 200, 'Interview booking rejected', { booking });
    } catch (error) {
      next(error);
    }
  }

  async requestReschedule(req, res, next) {
    try {
      const { id } = req.params;
      const booking = await expertInterviewerService.requestReschedule(req.user.id, id, req.body);
      return ApiResponse.success(res, 200, 'Reschedule requested successfully', { booking });
    } catch (error) {
      next(error);
    }
  }

  async respondReschedule(req, res, next) {
    try {
      const { id } = req.params;
      const { decision } = req.body;
      const booking = await expertInterviewerService.respondReschedule(req.user.id, id, { decision });
      return ApiResponse.success(res, 200, `Reschedule proposal ${decision}ed`, { booking });
    } catch (error) {
      next(error);
    }
  }

  async cancelBooking(req, res, next) {
    try {
      const { id } = req.params;
      const { cancellationReason } = req.body;
      const booking = await expertInterviewerService.cancelBooking(req.user.id, id, cancellationReason);
      return ApiResponse.success(res, 200, 'Interview booking cancelled', { booking });
    } catch (error) {
      next(error);
    }
  }

  async startInterviewSession(req, res, next) {
    try {
      const { id } = req.params;
      const booking = await expertInterviewerService.startInterviewSession(req.user.id, id);
      return ApiResponse.success(res, 200, 'Interview session started', { booking });
    } catch (error) {
      next(error);
    }
  }

  async markNoShow(req, res, next) {
    try {
      const { id } = req.params;
      const { noShowParty, reason } = req.body;
      const booking = await expertInterviewerService.markNoShow(req.user.id, id, { noShowParty, reason });
      return ApiResponse.success(res, 200, 'Interview session marked as no-show', { booking });
    } catch (error) {
      next(error);
    }
  }

  // ─── Evaluation Endpoints ───────────────────────────────────────────────

  async submitEvaluation(req, res, next) {
    try {
      const evaluation = await expertInterviewerService.submitEvaluation(req.user.id, req.body);
      return ApiResponse.created(res, 'Interview evaluation submitted successfully', { evaluation });
    } catch (error) {
      next(error);
    }
  }

  async getEvaluation(req, res, next) {
    try {
      const { bookingId } = req.params;
      const evaluation = await expertInterviewerService.getEvaluationByBookingId(bookingId, req.user);
      return ApiResponse.success(res, 200, 'Interview scorecard retrieved', { evaluation });
    } catch (error) {
      next(error);
    }
  }

  async getCandidateEvaluations(req, res, next) {
    try {
      const evaluations = await expertInterviewerService.getCandidateEvaluations(req.user.id);
      return ApiResponse.success(res, 200, 'Candidate evaluations retrieved', { evaluations });
    } catch (error) {
      next(error);
    }
  }

  async getDualScorecard(req, res, next) {
    try {
      const { bookingId } = req.params;
      const result = await expertInterviewerService.getDualScorecard(bookingId, req.user);
      return ApiResponse.success(res, 200, 'Dual perspective scorecard retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getDualScorecardById(req, res, next) {
    try {
      const { id } = req.params;
      const result = await expertInterviewerService.getDualScorecardById(id, req.user);
      return ApiResponse.success(res, 200, 'Dual perspective scorecard retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async updateEvaluation(req, res, next) {
    try {
      const { id } = req.params;
      const evaluation = await expertInterviewerService.updateEvaluation(id, req.body, req.user);
      return ApiResponse.success(res, 200, 'Evaluation updated successfully via administrative override', { evaluation });
    } catch (error) {
      next(error);
    }
  }

  async synthesizeEvaluation(req, res, next) {
    try {
      const { id } = req.params;
      const { interviewId } = req.body;
      const result = await expertInterviewerService.synthesizeEvaluation(id, interviewId, req.user);
      return ApiResponse.success(res, 200, 'Dual scorecard synthesized successfully', result);
    } catch (error) {
      next(error);
    }
  }

  // ─── Candidate Reviews ──────────────────────────────────────────────────

  async submitReview(req, res, next) {
    try {
      const result = await expertInterviewerService.submitReview(req.user.id, req.body);
      return ApiResponse.created(res, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  async getInterviewerReviews(req, res, next) {
    try {
      const { id } = req.params;
      const result = await expertInterviewerService.getInterviewerReviews(id, req.query);
      return ApiResponse.success(res, 200, 'Interviewer reviews retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  // ─── Interviewer Workspace ──────────────────────────────────────────────

  async getInterviewerDashboard(req, res, next) {
    try {
      const dashboard = await expertInterviewerService.getInterviewerDashboard(req.user.id);
      return ApiResponse.success(res, 200, 'Interviewer workspace data retrieved', dashboard);
    } catch (error) {
      next(error);
    }
  }

  // ─── Admin Verification ─────────────────────────────────────────────────

  async adminListInterviewers(req, res, next) {
    try {
      const result = await expertInterviewerService.adminListInterviewers(req.query);
      return ApiResponse.success(res, 200, 'All interviewer profiles retrieved for admin audit', result);
    } catch (error) {
      next(error);
    }
  }

  async adminVerifyInterviewer(req, res, next) {
    try {
      const { id } = req.params;
      const { action, notes, rejectionReason } = req.body;
      const profile = await expertInterviewerService.adminVerifyInterviewer(req.user.id, id, {
        action,
        notes,
        rejectionReason,
      });
      return ApiResponse.success(res, 200, `Interviewer status updated to ${profile.verificationStatus}`, { profile });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ExpertInterviewerController();
