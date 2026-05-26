const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const interviewRoutes = require('./interview.routes');
const liveRoutes = require('./live.routes');
const progressRoutes = require('./progress.routes');
const communityRoutes = require('./community.routes');
const profileRoutes = require('./profile.routes');
const resumeRoutes = require('./resume.routes');
const aiRoutes = require('./ai.routes');
const codeRoutes = require('./code.routes');
const hrRoutes = require('./hr.routes');

/**
 * Route Aggregator — mounts all sub-routers under /api/v1.
 */

// Health check endpoint
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'MaVi AI Interview API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// Mount route modules
router.use('/auth', authRoutes);            // Phase 2
router.use('/interviews', interviewRoutes); // Phase 3
router.use('/live', liveRoutes);           // Phase 4 live interview
router.use('/code', codeRoutes);           // Phase 1 coding playground
router.use('/hr', hrRoutes);               // Phase 2 HR simulator
router.use('/progress', progressRoutes);    // Phase 4
router.use('/community', communityRoutes);  // Phase 5
router.use('/profiles', profileRoutes);     // Phase 5
router.use('/resume', resumeRoutes);        // Phase 6
router.use('/ai', aiRoutes);                // Phase 2 foundation

module.exports = router;
