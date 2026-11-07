const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const expertInterviewerController = require('../controllers/expertInterviewer.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { destructiveLimiter } = require('../middleware/rateLimiter');

// All admin routes strictly require authentication and ADMIN role
router.use(authenticate);
router.use(authorize('ADMIN'));

// Platform statistics
router.get('/stats', adminController.getStats);

// Recruiter verification queue
router.get('/recruiters', adminController.listRecruiters);
router.patch('/recruiters/:userId/verify', adminController.verifyRecruiter);

// Expert Interviewers verification & audit queue
router.get('/expert-interviewers', expertInterviewerController.adminListInterviewers);
router.patch('/expert-interviewers/:id/verify', expertInterviewerController.adminVerifyInterviewer);

// User management
router.get('/users', adminController.listUsers);
router.patch('/users/:userId/status', adminController.setUserStatus);

// Interview Monitoring
router.get('/interviews', adminController.listInterviews);

// Platform Analytics
router.get('/analytics', adminController.getPlatformAnalytics);

// Security & Administrative audit logs
router.get('/security-audit-logs', adminController.getSecurityAuditLogs);
router.get('/audit-logs', adminController.getSecurityAuditLogs);

// Cold storage audit archival & historical compliance retrieval APIs
router.get('/audit-logs/archives', adminController.listAuditArchives);
router.get('/audit-logs/cold-search', adminController.searchColdAuditLogs);
router.post('/audit-logs/archive', adminController.triggerAuditArchival);
router.get('/audit-logs/archives/:archiveId/download', adminController.downloadAuditArchive);
router.post('/audit-logs/archives/:archiveId/verify', adminController.verifyAuditArchive);

// Operational system health diagnostics
router.get('/health', adminController.getSystemHealth);

// Governance Platform Settings
router.get('/settings', adminController.getPlatformSettings);

// Individual permanent user deletion & record inspection (Guarded)
router.get('/users/:userId/records-summary', adminController.getUserDeletionPreview);
router.delete('/users/:userId', destructiveLimiter, adminController.deleteUserPermanently);

// Complete Platform Reset (Isolated high-risk workflow)
router.get('/platform-reset/preview', adminController.getPlatformResetPreview);
router.post('/platform-reset/preview', adminController.getPlatformResetPreview);
router.post('/platform-reset', destructiveLimiter, adminController.executePlatformReset);

module.exports = router;
