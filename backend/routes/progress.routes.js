const express = require('express');
const router = express.Router();
const progressController = require('../controllers/progress.controller');
const { authenticate, requirePermission } = require('../middleware/auth');

/**
 * Progress Routes
 * All routes require authentication and analytics permissions.
 *
 * Prefix: /api/v1/progress
 */

router.use(authenticate);
router.use(requirePermission('analytics.read.own'));

// Full dashboard data
router.get('/dashboard', progressController.getDashboard);

// Score trend for charting
router.get('/trends', progressController.getScoreTrend);

// Category performance breakdown
router.get('/categories', progressController.getCategoryBreakdown);

// Streak and activity info
router.get('/streak', progressController.getStreakInfo);

module.exports = router;
