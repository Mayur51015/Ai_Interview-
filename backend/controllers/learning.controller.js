const microlearningService = require('../services/microlearning.service');
const reminderSchedulerService = require('../services/reminderScheduler.service');
const ApiResponse = require('../utils/apiResponse');

class LearningController {
  async getDashboard(req, res, next) {
    try {
      await reminderSchedulerService.processDueReminders(req.user._id).catch(() => {});
      const dashboard = await microlearningService.getDashboardSummary(req.user._id);
      return ApiResponse.success(res, 200, 'Learning dashboard retrieved', dashboard);
    } catch (error) {
      next(error);
    }
  }

  async discoverGaps(req, res, next) {
    try {
      const result = await microlearningService.discoverGaps(req.user._id, req.user.id);
      return ApiResponse.success(res, 200, 'Identified skill and interview gaps retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async listPlans(req, res, next) {
    try {
      const { status, applicationId } = req.query;
      const result = await microlearningService.listPlans(req.user._id, { status, applicationId });
      return ApiResponse.success(res, 200, 'Learning plans retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getPlan(req, res, next) {
    try {
      const result = await microlearningService.getPlanDetail(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Learning plan retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async createPlan(req, res, next) {
    try {
      const plan = await microlearningService.generateLearningPlan(req.user._id, req.body);
      return ApiResponse.created(res, 'Personalized microlearning plan generated', { plan });
    } catch (error) {
      next(error);
    }
  }

  async updatePlan(req, res, next) {
    try {
      const plan = await microlearningService.updatePlanSettings(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Learning plan updated', { plan });
    } catch (error) {
      next(error);
    }
  }

  async updateTask(req, res, next) {
    try {
      const plan = await microlearningService.updateTaskAction(
        req.user._id,
        req.params.id,
        req.params.taskId,
        req.body
      );
      return ApiResponse.success(res, 200, 'Learning task updated', { plan });
    } catch (error) {
      next(error);
    }
  }

  async completeReviewStage(req, res, next) {
    try {
      const plan = await microlearningService.completeReviewStage(
        req.user._id,
        req.params.id,
        req.params.stageKey,
        req.body
      );
      return ApiResponse.success(res, 200, 'Spaced review stage completed', { plan });
    } catch (error) {
      next(error);
    }
  }

  async createReassessment(req, res, next) {
    try {
      const result = await microlearningService.createReassessment(req.user._id, req.params.id);
      return ApiResponse.created(res, 'Targeted reassessment prepared', result);
    } catch (error) {
      next(error);
    }
  }

  async submitReassessment(req, res, next) {
    try {
      const result = await microlearningService.submitReassessment(
        req.user._id,
        req.params.id,
        req.params.reassessmentId,
        req.body
      );
      return ApiResponse.success(res, 200, 'Reassessment evaluated and compared against baseline', result);
    } catch (error) {
      next(error);
    }
  }

  async deletePlan(req, res, next) {
    try {
      const result = await microlearningService.deletePlan(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Learning plan deleted', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new LearningController();
