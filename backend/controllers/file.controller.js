const storageService = require('../services/storage.service');
const ApiResponse = require('../utils/apiResponse');

class FileController {
  /**
   * POST /api/v1/files/upload/:bucket or /upload?bucket=:bucket
   */
  async upload(req, res, next) {
    try {
      const bucket = req.params.bucket || req.query.bucket || req.body?.bucket;
      const result = await storageService.upload({
        userId: req.user.id,
        bucketName: bucket,
        file: req.file,
      });

      return ApiResponse.created(res, 'File uploaded successfully', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/files/:fileId/access
   */
  async getAccessUrl(req, res, next) {
    try {
      const { fileId } = req.params;
      const result = await storageService.getFileAccessUrl(req.user, fileId);
      return ApiResponse.success(res, 200, 'File access URL generated', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/files/:fileId
   */
  async deleteFile(req, res, next) {
    try {
      const { fileId } = req.params;
      await storageService.deleteFile(req.user, fileId);
      return ApiResponse.success(res, 200, 'File deleted successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/files/mine
   */
  async listMyFiles(req, res, next) {
    try {
      const { bucket } = req.query;
      const files = await storageService.listUserFiles(req.user.id, bucket);
      return ApiResponse.success(res, 200, 'Files retrieved successfully', { files });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new FileController();
