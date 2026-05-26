const { validationResult } = require('express-validator');
const ApiResponse = require('../utils/apiResponse');

/**
 * Validation middleware wrapper.
 * Runs after express-validator check chains and returns
 * formatted errors if validation fails.
 *
 * Usage in routes:
 *   router.post('/register', [...validationRules], validate, controller.register);
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    // Format errors as { field, message } pairs
    const formattedErrors = errors.array().map((err) => ({
      field: err.path,
      message: err.msg,
    }));

    return ApiResponse.error(res, 400, 'Validation failed', formattedErrors);
  }

  next();
};

module.exports = validate;
