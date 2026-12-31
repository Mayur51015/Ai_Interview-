const jobBlueprintService = require('../services/jobBlueprint.service');
const ApiResponse = require('../utils/apiResponse');

class BlueprintController {
  async extractBlueprint(req, res, next) {
    try {
      const blueprint = await jobBlueprintService.createFromExtraction(req.user._id, req.user.id, req.body);
      return ApiResponse.created(res, 'Role preparation blueprint created', { blueprint });
    } catch (error) {
      next(error);
    }
  }

  async listBlueprints(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await jobBlueprintService.listBlueprints(req.user._id, { page, limit });
      return ApiResponse.success(res, 200, 'Blueprints retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getBlueprint(req, res, next) {
    try {
      const blueprint = await jobBlueprintService.getBlueprint(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Blueprint retrieved', { blueprint });
    } catch (error) {
      next(error);
    }
  }

  async updateBlueprint(req, res, next) {
    try {
      const blueprint = await jobBlueprintService.updateBlueprint(
        req.user._id,
        req.user.id,
        req.params.id,
        req.body
      );
      return ApiResponse.success(res, 200, 'Blueprint updated', { blueprint });
    } catch (error) {
      next(error);
    }
  }

  async deleteBlueprint(req, res, next) {
    try {
      await jobBlueprintService.deleteBlueprint(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Blueprint deleted', { deleted: true });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BlueprintController();
