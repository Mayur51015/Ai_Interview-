const express = require('express');
const router = express.Router();
const taxonomyController = require('../controllers/taxonomy.controller');

/**
 * Taxonomy Routes — Canonical Public & Authenticated Taxonomy Discovery
 * Prefix: /api/v1/taxonomy
 */

router.get('/', taxonomyController.getCompleteTaxonomy);
router.get('/recommendations', taxonomyController.getRecommendations);
router.get('/tracks', taxonomyController.getTracks);
router.get('/experience-levels', taxonomyController.getExperienceLevels);
router.get('/job-families', taxonomyController.getJobFamilies);
router.get('/roles', taxonomyController.getRoles);
router.get('/roles/:roleId', taxonomyController.getRoleById);

module.exports = router;
