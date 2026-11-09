const express = require('express');
const router = express.Router();
const userSettingsController = require('../controllers/userSettings.controller');
const {
  updateSettingsRules,
  updateAccountRules,
  changePasswordRules,
  deleteAccountRules,
} = require('../validators/userSettings.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

// All user settings endpoints require authentication
router.use(authenticate);

// Settings & Preferences
router.get('/settings', userSettingsController.getSettings);
router.patch('/settings', updateSettingsRules, validate, userSettingsController.updateSettings);

// Account Profile Information
router.put('/account', updateAccountRules, validate, userSettingsController.updateAccount);

// Security: Change Password
router.post('/change-password', changePasswordRules, validate, userSettingsController.changePassword);

// Data Portability: Export Data
router.post('/export-data', userSettingsController.exportData);

// Data Lifecycle: Account Self-Deletion
router.delete('/account', deleteAccountRules, validate, userSettingsController.deleteAccount);

module.exports = router;
