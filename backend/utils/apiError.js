/**
 * Custom API Error class.
 * Extends Error with HTTP status code and operational flag.
 * Operational errors are expected (e.g., validation failures),
 * while non-operational errors are bugs.
 */
class ApiError extends Error {
  constructor(statusCode, message, errors = [], isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.errors = errors; // Array of field-level errors from validation
    Error.captureStackTrace(this, this.constructor);
  }

  // Factory methods for common error types
  static badRequest(message, errors = []) {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = 'Unauthorized') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'Forbidden') {
    return new ApiError(403, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }

  static conflict(message) {
    return new ApiError(409, message);
  }

  static payloadTooLarge(message = 'Payload too large') {
    return new ApiError(413, message);
  }

  static tooMany(message = 'Too many requests') {
    return new ApiError(429, message);
  }

  static tooManyRequests(message = 'Too many requests') {
    return new ApiError(429, message);
  }

  static internal(message = 'Internal server error') {
    return new ApiError(500, message, [], false);
  }

  static badGateway(message = 'Bad gateway') {
    return new ApiError(502, message);
  }

  static serviceUnavailable(message = 'Service unavailable', errors = [], retryAfter = 10) {
    const err = new ApiError(503, message, errors);
    err.retryAfter = retryAfter;
    err.code = 'ML_SERVICE_UNAVAILABLE';
    return err;
  }

  static gatewayTimeout(message = 'Gateway timeout') {
    return new ApiError(504, message);
  }
}

module.exports = ApiError;
