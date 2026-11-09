const { body } = require('express-validator');

const updateSettingsRules = [
  body('notifications')
    .optional()
    .isObject()
    .withMessage('Notifications must be an object'),
  body('appearance')
    .optional()
    .isObject()
    .withMessage('Appearance must be an object'),
  body('preferences')
    .optional()
    .isObject()
    .withMessage('Preferences must be an object'),
  body('privacy')
    .optional()
    .isObject()
    .withMessage('Privacy must be an object'),
  body('account.phone')
    .optional()
    .isString()
    .isLength({ max: 30 })
    .withMessage('Phone cannot exceed 30 characters'),
];

const updateAccountRules = [
  body('name')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  body('phone')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone number cannot exceed 30 characters'),
];

const changePasswordRules = [
  body('newPassword')
    .isString()
    .isLength({ min: 6, max: 128 })
    .withMessage('New password must be at least 6 characters'),
];

const deleteAccountRules = [
  body('confirmationPhrase')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Confirmation phrase is required'),
];

module.exports = {
  updateSettingsRules,
  updateAccountRules,
  changePasswordRules,
  deleteAccountRules,
};
