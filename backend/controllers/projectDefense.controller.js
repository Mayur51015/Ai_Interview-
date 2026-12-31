const projectDefenseService = require('../services/projectDefense.service');
const ApiResponse = require('../utils/apiResponse');

class ProjectDefenseController {
  async getImportableProjects(req, res, next) {
    try {
      const data = await projectDefenseService.getImportableProjects(req.user._id, req.user.id);
      return ApiResponse.success(res, 200, 'Importable projects retrieved', data);
    } catch (error) {
      next(error);
    }
  }

  async inspectRepository(req, res, next) {
    try {
      const inspection = await projectDefenseService.inspectRepository(req.body.githubUrl || '');
      return ApiResponse.success(res, 200, 'Repository inspection evaluated', { inspection });
    } catch (error) {
      next(error);
    }
  }

  async startSession(req, res, next) {
    try {
      const session = await projectDefenseService.startSession(req.user._id, req.body);
      return ApiResponse.created(res, 'Project defense session started', { session });
    } catch (error) {
      next(error);
    }
  }

  async listSessions(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await projectDefenseService.listSessions(req.user._id, { page, limit });
      return ApiResponse.success(res, 200, 'Project defense sessions retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getSession(req, res, next) {
    try {
      const session = await projectDefenseService.getSession(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Project defense session retrieved', { session });
    } catch (error) {
      next(error);
    }
  }

  async submitAnswer(req, res, next) {
    try {
      const result = await projectDefenseService.submitAnswer(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Defense answer evaluated', result);
    } catch (error) {
      next(error);
    }
  }

  async completeSession(req, res, next) {
    try {
      const session = await projectDefenseService.completeSession(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Project defense report generated', { session });
    } catch (error) {
      next(error);
    }
  }

  async deleteSession(req, res, next) {
    try {
      await projectDefenseService.deleteSession(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Project defense session deleted', { deleted: true });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ProjectDefenseController();
