const applicationService = require('../services/application.service');
const reminderSchedulerService = require('../services/reminderScheduler.service');
const ApiResponse = require('../utils/apiResponse');

class ApplicationController {
  async getDashboardSummary(req, res, next) {
    try {
      // Process any due reminders for this candidate when dashboard opens
      await reminderSchedulerService.processDueReminders(req.user._id).catch(() => {});
      const summary = await applicationService.getDashboardSummary(req.user._id);
      return ApiResponse.success(res, 200, 'Career application summary retrieved', summary);
    } catch (error) {
      next(error);
    }
  }

  async listApplications(req, res, next) {
    try {
      const { status, search, page, limit } = req.query;
      const result = await applicationService.listApplications(req.user._id, {
        status,
        search,
        page,
        limit,
      });
      return ApiResponse.success(res, 200, 'Applications retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getApplicationDetail(req, res, next) {
    try {
      const detail = await applicationService.getApplicationDetail(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Application details retrieved', detail);
    } catch (error) {
      next(error);
    }
  }

  async createApplication(req, res, next) {
    try {
      const application = await applicationService.createApplication(req.user._id, req.user.id, req.body);
      return ApiResponse.created(res, 'Job application created', { application });
    } catch (error) {
      next(error);
    }
  }

  async importRecommendation(req, res, next) {
    try {
      const application = await applicationService.importFromRecommendation(req.user._id, req.user.id, req.body);
      return ApiResponse.created(res, 'Recommended opportunity saved to applications', { application });
    } catch (error) {
      next(error);
    }
  }

  async updateApplication(req, res, next) {
    try {
      const application = await applicationService.updateApplication(
        req.user._id,
        req.user.id,
        req.params.id,
        req.body
      );
      return ApiResponse.success(res, 200, 'Application updated', { application });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req, res, next) {
    try {
      const application = await applicationService.updateStatus(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Application status updated', { application });
    } catch (error) {
      next(error);
    }
  }

  async deleteApplication(req, res, next) {
    try {
      const result = await applicationService.deleteApplication(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Application deleted', result);
    } catch (error) {
      next(error);
    }
  }

  async addSchedule(req, res, next) {
    try {
      const application = await applicationService.addScheduleItem(req.user._id, req.params.id, req.body);
      return ApiResponse.created(res, 'Reminder schedule added', { application });
    } catch (error) {
      next(error);
    }
  }

  async toggleSchedule(req, res, next) {
    try {
      const application = await applicationService.toggleScheduleItem(
        req.user._id,
        req.params.id,
        req.params.scheduleId
      );
      return ApiResponse.success(res, 200, 'Schedule item updated', { application });
    } catch (error) {
      next(error);
    }
  }

  async deleteSchedule(req, res, next) {
    try {
      const application = await applicationService.deleteScheduleItem(
        req.user._id,
        req.params.id,
        req.params.scheduleId
      );
      return ApiResponse.success(res, 200, 'Schedule item deleted', { application });
    } catch (error) {
      next(error);
    }
  }

  async addChecklist(req, res, next) {
    try {
      const application = await applicationService.addChecklistItem(req.user._id, req.params.id, req.body);
      return ApiResponse.created(res, 'Checklist item added', { application });
    } catch (error) {
      next(error);
    }
  }

  async toggleChecklist(req, res, next) {
    try {
      const application = await applicationService.toggleChecklistItem(
        req.user._id,
        req.params.id,
        req.params.itemId
      );
      return ApiResponse.success(res, 200, 'Checklist item updated', { application });
    } catch (error) {
      next(error);
    }
  }

  async deleteChecklist(req, res, next) {
    try {
      const application = await applicationService.deleteChecklistItem(
        req.user._id,
        req.params.id,
        req.params.itemId
      );
      return ApiResponse.success(res, 200, 'Checklist item deleted', { application });
    } catch (error) {
      next(error);
    }
  }

  async prepareBlueprint(req, res, next) {
    try {
      const result = await applicationService.prepareBlueprintForApplication(
        req.user._id,
        req.user.id,
        req.params.id,
        req.body
      );
      return ApiResponse.created(res, 'Preparation blueprint generated for application', result);
    } catch (error) {
      next(error);
    }
  }

  async checkReminders(req, res, next) {
    try {
      const result = await reminderSchedulerService.processDueReminders(req.user._id);
      return ApiResponse.success(res, 200, 'Reminder sweep completed', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ApplicationController();
