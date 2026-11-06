const codeExecutionService = require('../services/codeExecution.service');
const CodeSubmission = require('../models/CodeSubmission');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

class CodeController {
  async runCode(req, res, next) {
    try {
      const payload = req.body;
      const userContext = {
        id: req.user?.id,
        uuid: req.user?.uuid,
        mongoId: req.user?.mongoId,
        _id: req.user?._id,
      };
      const result = await codeExecutionService.executeCode(userContext, payload);
      return ApiResponse.success(res, 200, 'Code executed successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async getSubmissions(req, res, next) {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
      const skip = (page - 1) * limit;

      const userConditions = [];
      if (req.user?.mongoId) {
        userConditions.push({ userId: req.user.mongoId });
      }
      if (req.user?.id) {
        userConditions.push({ userUuid: req.user.id });
      }

      if (userConditions.length === 0) {
        return ApiResponse.success(res, 200, 'Submissions retrieved successfully', {
          submissions: [],
          total: 0,
          page,
          pages: 0,
        });
      }

      const query = { $or: userConditions };
      const [submissions, total] = await Promise.all([
        CodeSubmission.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .select('-source') // Exclude raw source from summary lists for performance
          .lean(),
        CodeSubmission.countDocuments(query),
      ]);

      return ApiResponse.success(res, 200, 'Submissions retrieved successfully', {
        submissions,
        total,
        page,
        pages: Math.ceil(total / limit),
      });
    } catch (error) {
      next(error);
    }
  }

  async getSubmissionById(req, res, next) {
    try {
      const { id } = req.params;
      const submission = await CodeSubmission.findById(id).lean();

      if (!submission) {
        throw ApiError.notFound('Code submission not found');
      }

      // Candidate Ownership & Privacy Check
      const isOwnerByMongo = req.user?.mongoId && submission.userId && submission.userId.toString() === req.user.mongoId.toString();
      const isOwnerByUuid = req.user?.id && submission.userUuid && submission.userUuid === req.user.id;
      const isAdmin = req.user?.roles && req.user.roles.some((r) => ['Admin', 'ADMIN', 'Super Admin'].includes(r));

      if (!isOwnerByMongo && !isOwnerByUuid && !isAdmin) {
        throw ApiError.forbidden('Unauthorized: You cannot access another candidate\'s code submission');
      }

      return ApiResponse.success(res, 200, 'Submission retrieved successfully', submission);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CodeController();
