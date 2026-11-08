const express = require('express');
const router = express.Router();
const skillController = require('../controllers/skill.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { aiLimiter, candidateDiscoveryLimiter } = require('../middleware/rateLimiter');

/**
 * Skill Intelligence Engine Routes
 * Prefix: /api/v1/skills
 */

// Public or authenticated catalog of available target roles
router.get('/roles', skillController.getRoles);

// All subsequent routes require authentication
router.use(authenticate);

// Candidate own skill analysis endpoints
router.post('/analyze', aiLimiter, skillController.analyzeSkills);
router.get('/profile', skillController.getProfile);
router.get('/gaps', skillController.getGaps);
router.get('/recommendations', skillController.getRecommendations);

// Recruiter/Admin inspection endpoint for candidate dossiers
router.get(
  '/candidates/:candidateId/profile',
  authorize('RECRUITER', 'ADMIN'),
  candidateDiscoveryLimiter,
  skillController.getCandidateProfileForRecruiter
);

module.exports = router;
