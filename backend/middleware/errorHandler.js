const logger = require('../utils/logger');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');
const { sanitizeString, sanitizeObject } = require('../utils/sensitiveDataSanitizer');

/**
 * Global error handling middleware.
 * Catches all errors thrown in routes/controllers and returns a consistent response.
 *
 * Must be registered AFTER all routes in Express.
 */
const errorHandler = (err, req, res, next) => {
  // Log the error with sensitive data redacted
  const safeMessage = sanitizeString(err.message || 'Unknown Error');
  const safeStack = err.stack ? sanitizeString(err.stack) : safeMessage;

  if (err instanceof ApiError && err.isOperational) {
    // Operational errors are expected — log at warn level
    logger.warn(`${err.statusCode} - ${safeMessage} - ${req.originalUrl} - ${req.method}`);
  } else {
    // Programming errors — log sanitized stack
    logger.error(safeStack);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: sanitizeString(e.message),
    }));
    return ApiResponse.error(res, 400, 'Validation failed', errors);
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return ApiResponse.error(res, 409, `${field} already exists`);
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    return ApiResponse.error(res, 400, `Invalid ${err.path}: ${err.value}`);
  }

  // Our custom ApiError
  if (err instanceof ApiError) {
    return ApiResponse.error(
      res,
      err.statusCode,
      safeMessage,
      err.errors ? sanitizeObject(err.errors) : []
    );
  }

  // Unknown errors — don't leak details in production
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Something went wrong'
    : safeMessage;

  return ApiResponse.error(res, statusCode, message);
};

module.exports = errorHandler;
