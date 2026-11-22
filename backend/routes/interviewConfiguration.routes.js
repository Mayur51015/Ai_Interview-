/**
 * interviewConfiguration.routes.js — Role-Aware Interview Configuration Routes
 *
 * Base Prefix: /api/v1/interview-configurations
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/interviewConfiguration.controller');
const { authenticate, optionalAuthenticate, requirePermission } = require('../middleware/auth');

// List configurations (profile-aware if authenticated, or filtered by query)
router.get('/', optionalAuthenticate, controller.listConfigurations);

// Get personalized recommendations for authenticated candidate
router.get(
  '/recommended',
  authenticate,
  requirePermission('interview.create'),
  controller.getRecommendedConfigurations
);

// Get single configuration details
router.get('/:id', optionalAuthenticate, controller.getConfiguration);

// Validate candidate configuration selections before starting interview
router.post('/validate', authenticate, requirePermission('interview.create'), controller.validateConfiguration);

module.exports = router;
