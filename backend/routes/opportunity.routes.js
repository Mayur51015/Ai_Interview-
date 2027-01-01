const express = require('express');
const router = express.Router();
const controller = require('../controllers/opportunity.controller');
const {
  objectIdParam,
  sourceIdParam,
  listOpportunitiesRules,
  updatePreferencesRules,
  saveOpportunityRules,
  feedbackRules,
  applyRules,
  manualExternalImportRules,
  createInternalListingRules,
  updateInternalListingRules,
  createSourceRules,
  updateSourceRules,
  adminImportRules,
  duplicateResolveRules,
  adminGovernanceRules,
} = require('../validators/opportunity.validator');
const validate = require('../middleware/validate');
const { authenticate, authorize, requirePermission, requireVerifiedRecruiter } = require('../middleware/auth');

// Authenticated partner webhook receiver (verified via per-source HMAC/env secret)
router.post('/webhooks/:providerKey', controller.handleProviderWebhook);

router.use(authenticate);

// ─── Recruiter Internal Opportunity Postings ──────────────────────────────────
router.get('/recruiter/listings', requireVerifiedRecruiter, controller.listRecruiterListings);
router.post(
  '/recruiter/listings',
  requireVerifiedRecruiter,
  createInternalListingRules,
  validate,
  controller.createRecruiterListing
);
router.put(
  '/recruiter/listings/:id',
  requireVerifiedRecruiter,
  updateInternalListingRules,
  validate,
  controller.updateRecruiterListing
);
router.patch(
  '/recruiter/listings/:id/status',
  requireVerifiedRecruiter,
  objectIdParam,
  validate,
  controller.updateRecruiterListingStatus
);
router.get(
  '/recruiter/listings/:id/applicants',
  requireVerifiedRecruiter,
  objectIdParam,
  validate,
  controller.getRecruiterListingApplicants
);

// ─── Administrator Opportunity Hub Governance & Connectors ────────────────────
router.get('/admin/sources', authorize('ADMIN'), controller.listSources);
router.post('/admin/sources', authorize('ADMIN'), createSourceRules, validate, controller.createSource);
router.patch('/admin/sources/:sourceId', authorize('ADMIN'), updateSourceRules, validate, controller.updateSource);
router.post('/admin/sources/:sourceId/test', authorize('ADMIN'), sourceIdParam, validate, controller.triggerTestConnection);
router.post('/admin/sources/:sourceId/sync', authorize('ADMIN'), sourceIdParam, validate, controller.triggerSync);
router.post('/admin/import', authorize('ADMIN'), adminImportRules, validate, controller.importApprovedFeed);
router.get('/admin/sync-logs', authorize('ADMIN'), controller.listSyncLogs);
router.get('/admin/duplicates', authorize('ADMIN'), controller.listDuplicates);
router.patch(
  '/admin/duplicates/:id/resolve',
  authorize('ADMIN'),
  duplicateResolveRules,
  validate,
  controller.resolveDuplicate
);
router.get('/admin/listings', authorize('ADMIN'), controller.listAdminListings);
router.patch(
  '/admin/listings/:id/governance',
  authorize('ADMIN'),
  adminGovernanceRules,
  validate,
  controller.updateListingGovernance
);

// ─── Candidate Opportunity Hub ────────────────────────────────────────────────
router.get('/', requirePermission('interview.read.own'), listOpportunitiesRules, validate, controller.listOpportunities);
router.get('/preferences', requirePermission('interview.read.own'), controller.getPreferences);
router.put('/preferences', requirePermission('interview.create'), updatePreferencesRules, validate, controller.updatePreferences);
router.post('/alerts/check', requirePermission('interview.read.own'), controller.checkAlerts);
router.post(
  '/external-import',
  requirePermission('interview.create'),
  manualExternalImportRules,
  validate,
  controller.createManualExternalImport
);
router.delete(
  '/external-import/:id',
  requirePermission('interview.create'),
  objectIdParam,
  validate,
  controller.deleteManualExternalImport
);
router.get('/saved', requirePermission('interview.read.own'), listOpportunitiesRules, validate, controller.listSaved);
router.post('/saved/:id', requirePermission('interview.create'), saveOpportunityRules, validate, controller.saveOpportunity);
router.patch('/saved/:id', requirePermission('interview.create'), saveOpportunityRules, validate, controller.updateSavedOpportunity);
router.delete('/saved/:id', requirePermission('interview.create'), objectIdParam, validate, controller.removeSavedOpportunity);

router.post('/:id/feedback', requirePermission('interview.create'), feedbackRules, validate, controller.recordFeedback);
router.get('/:id/skill-gap', requirePermission('interview.read.own'), objectIdParam, validate, controller.getOpportunitySkillGap);
router.post('/:id/apply', requirePermission('interview.create'), applyRules, validate, controller.applyToOpportunity);
router.get('/:id', requirePermission('interview.read.own'), objectIdParam, validate, controller.getOpportunityDetail);

module.exports = router;
