const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { updateProfileRules, profileIdRules } = require('../validators/profile.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');

/**
 * Profile Routes
 * Prefix: /api/v1/profiles
 */

// Get own profile (authenticated)
router.get('/me', authenticate, requirePermission('profile.read'), profileController.getMyProfile);

// Update own profile (authenticated)
router.put('/me', authenticate, requirePermission('profile.update'), updateProfileRules, validate, profileController.updateProfile);

// Get public profile (no auth required)
router.get('/:userId', profileIdRules, validate, profileController.getPublicProfile);

module.exports = router;
