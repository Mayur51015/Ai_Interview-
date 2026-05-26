const { param } = require('express-validator');

/**
 * Resume validation rules.
 * File upload validation is handled by multer in the route.
 */

const resumeIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid resume ID'),
];

module.exports = { resumeIdRules };
