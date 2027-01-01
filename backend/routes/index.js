const express = require('express');
const router = express.Router();

const mysqlService = require('../services/mysql.service');
const mongodbService = require('../services/mongodb.service');
const supabaseService = require('../services/supabase.service');

// Import route modules
const authRoutes = require('./auth.routes');
const interviewRoutes = require('./interview.routes');
const interviewConfigurationRoutes = require('./interviewConfiguration.routes');
const liveRoutes = require('./live.routes');
const progressRoutes = require('./progress.routes');
const communityRoutes = require('./community.routes');
const profileRoutes = require('./profile.routes');
const taxonomyRoutes = require('./taxonomy.routes');
const resumeRoutes = require('./resume.routes');
const aiRoutes = require('./ai.routes');
const hrRoutes = require('./hr.routes');
const fileRoutes = require('./file.routes');
const recruiterRoutes = require('./recruiter.routes');
const adminRoutes = require('./admin.routes');
const matchingRoutes = require('./matching.routes');
const evaluationRoutes = require('./evaluation.routes');
const notificationRoutes = require('./notification.routes');
const expertInterviewerRoutes = require('./expertInterviewer.routes');
const skillRoutes = require('./skill.routes');
const userRoutes = require('./user.routes');
const projectDefenseRoutes = require('./projectDefense.routes');
const blueprintRoutes = require('./blueprint.routes');
const integrityRoutes = require('./integrity.routes');
const applicationRoutes = require('./application.routes');
const debriefRoutes = require('./debrief.routes');
const learningRoutes = require('./learning.routes');
const opportunityRoutes = require('./opportunity.routes');

/**
 * Route Aggregator — mounts all sub-routers under /api/v1.
 */

// Health check endpoint with hybrid database health status
router.get('/health', async (req, res) => {
  const [mysqlHealth, mongoHealth, supabaseHealth] = await Promise.all([
    mysqlService.healthCheck(),
    mongodbService.healthCheck(),
    supabaseService.healthCheck(),
  ]);

  const allHealthy =
    mysqlHealth.status === 'healthy' &&
    mongoHealth.status === 'healthy' &&
    supabaseHealth.status === 'healthy';

  res.status(allHealthy ? 200 : 503).json({
    success: allHealthy,
    message: allHealthy ? 'MaVi AI Interview API & Hybrid Databases are healthy' : 'One or more databases are degraded',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    databases: {
      mysql: mysqlHealth,
      mongodb: mongoHealth,
      supabase: supabaseHealth,
    },
  });
});

// Mount route modules
router.use('/auth', authRoutes);
router.use('/interviews', interviewRoutes);
router.use('/interview-configurations', interviewConfigurationRoutes);
router.use('/live', liveRoutes);
router.use('/hr', hrRoutes);
router.use('/progress', progressRoutes);
router.use('/community', communityRoutes);
router.use('/taxonomy', taxonomyRoutes);
router.use('/profiles', profileRoutes);
router.use('/profile', profileRoutes);
router.use('/resume', resumeRoutes);
router.use('/ai', aiRoutes);
router.use('/files', fileRoutes);
router.use('/recruiter', recruiterRoutes);
router.use('/admin', adminRoutes);
router.use('/live-connect', matchingRoutes);
router.use('/evaluations', evaluationRoutes);
router.use('/notifications', notificationRoutes);
router.use('/expert-interviewers', expertInterviewerRoutes);
router.use('/skills', skillRoutes);
router.use('/users', userRoutes);
router.use('/project-defense', projectDefenseRoutes);
router.use('/blueprints', blueprintRoutes);
router.use('/integrity', integrityRoutes);
router.use('/applications', applicationRoutes);
router.use('/debriefs', debriefRoutes);
router.use('/learning', learningRoutes);
router.use('/opportunities', opportunityRoutes);

module.exports = router;
