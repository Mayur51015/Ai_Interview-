const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { updateProfileRules, profileIdRules, onboardingRules } = require('../validators/profile.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');

/**
 * Profile Routes
 * Supports both /api/v1/profiles and /api/v1/profile
 */

// Get own profile (authenticated)
router.get('/me', authenticate, requirePermission('profile.read'), profileController.getMyProfile);

// Track-First Candidate Onboarding (authenticated)
router.post('/onboarding', authenticate, requirePermission('profile.update'), onboardingRules, validate, profileController.completeOnboarding);
router.post('/me/onboarding', authenticate, requirePermission('profile.update'), onboardingRules, validate, profileController.completeOnboarding);

// Update own profile (authenticated) - supports both PUT /me and PUT /
router.put('/me', authenticate, requirePermission('profile.update'), updateProfileRules, validate, profileController.updateProfile);
router.put('/', authenticate, requirePermission('profile.update'), updateProfileRules, validate, profileController.updateProfile);

// Reconcile dual-database sync (authenticated)
router.post('/me/reconcile-sync', authenticate, requirePermission('profile.update'), profileController.reconcileSync);

// Get public profile (no auth required)
router.get('/:userId', profileIdRules, validate, profileController.getPublicProfile);

module.exports = router;
