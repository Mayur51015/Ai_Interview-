/**
 * Standard API response formatter.
 * Ensures all responses follow a consistent envelope structure:
 * { success, statusCode, message, data, meta }
 */
class ApiResponse {
  /**
   * Success response
   * @param {object} res - Express response object
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Human-readable message
   * @param {any} data - Response payload
   * @param {object} meta - Optional metadata (pagination, etc.)
   */
  static success(res, statusCode = 200, message = 'Success', data = null, meta = null) {
    const response = {
      success: true,
      statusCode,
      message,
      data,
    };
    if (meta) response.meta = meta;
    return res.status(statusCode).json(response);
  }

  /**
   * Created response (201)
   */
  static created(res, message = 'Created successfully', data = null) {
    return ApiResponse.success(res, 201, message, data);
  }

  /**
   * Error response
   * @param {object} res - Express response object
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Error message
   * @param {array} errors - Field-level errors
   */
  static error(res, statusCode = 500, message = 'Something went wrong', errors = [], code = null) {
    const body = {
      success: false,
      statusCode,
      message,
      errors,
    };
    if (code) body.code = code;
    return res.status(statusCode).json(body);
  }
}

module.exports = ApiResponse;
