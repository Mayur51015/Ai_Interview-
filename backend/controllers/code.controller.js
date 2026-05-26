const codeExecutionService = require('../services/codeExecution.service');
const ApiResponse = require('../utils/apiResponse');

class CodeController {
  async runCode(req, res, next) {
    try {
      const payload = req.body;
      const result = await codeExecutionService.executeCode(req.user._id, payload);
      return ApiResponse.success(res, 200, 'Code executed successfully', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CodeController();
