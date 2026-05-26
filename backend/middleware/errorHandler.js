const logger = require('../utils/logger');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

/**
 * Global error handling middleware.
 * Catches all errors thrown in routes/controllers and returns a consistent response.
 *
 * Must be registered AFTER all routes in Express.
 */
const errorHandler = (err, req, res, next) => {
  // Log the error
  if (err instanceof ApiError && err.isOperational) {
    // Operational errors are expected — log at warn level
    logger.warn(`${err.statusCode} - ${err.message} - ${req.originalUrl} - ${req.method}`);
  } else {
    // Programming errors — log full stack
    logger.error(err.stack || err.message);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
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
    return ApiResponse.error(res, err.statusCode, err.message, err.errors);
  }

  // Unknown errors — don't leak details in production
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Something went wrong'
    : err.message || 'Something went wrong';

  return ApiResponse.error(res, statusCode, message);
};

module.exports = errorHandler;
