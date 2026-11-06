const adminService = require('../services/admin.service');
const deletionService = require('../services/deletion.service');
const auditArchiveService = require('../services/auditArchive.service');
const mysqlService = require('../services/mysql.service');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');
const path = require('path');
const fs = require('fs');

class AdminController {
  async listRecruiters(req, res, next) {
    try {
      const { status, page, limit } = req.query;
      const result = await adminService.listRecruiters({ status, page, limit });
      return ApiResponse.success(res, 200, 'Recruiters retrieved successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async verifyRecruiter(req, res, next) {
    try {
      const { userId } = req.params;
      const decision = req.body.decision || req.body.status;
      const rejectionReason = req.body.rejectionReason || req.body.rejection_reason;
      const result = await adminService.verifyRecruiter(req.user.id, userId, { decision, rejectionReason });
      return ApiResponse.success(res, 200, `Recruiter verification status updated to ${result.verificationStatus}`, result);
    } catch (error) {
      next(error);
    }
  }

  async listUsers(req, res, next) {
    try {
      const { page, limit, search, role, status } = req.query;
      const result = await adminService.listUsers({ page, limit, search, role, status });
      return ApiResponse.success(res, 200, 'Users retrieved successfully', result);
    } catch (error) {
      next(error);
    }
  }

  async setUserStatus(req, res, next) {
    try {
      const { userId } = req.params;
      const { status } = req.body;
      const result = await adminService.setUserStatus(req.user.id, userId, status);
      return ApiResponse.success(res, 200, `User status updated to ${result.status}`, result);
    } catch (error) {
      next(error);
    }
  }

  async getStats(req, res, next) {
    try {
      const stats = await adminService.getPlatformStats();
      return ApiResponse.success(res, 200, 'Platform statistics retrieved', { stats });
    } catch (error) {
      next(error);
    }
  }

  // ================= DELETION & PLATFORM RESET =================

  /**
   * Preview deletion of an individual user and calculate affected records.
   */
  async getUserDeletionPreview(req, res, next) {
    try {
      const { userId } = req.params;
      const preview = await deletionService.getUserDeletionPreview(userId);
      return ApiResponse.success(res, 200, 'User deletion preview calculated successfully', preview);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Permanently delete an individual user across Supabase Auth, MySQL, MongoDB, and Storage.
   */
  async deleteUserPermanently(req, res, next) {
    try {
      const { userId } = req.params;
      const { confirmationPhrase } = req.body;
      const result = await deletionService.deleteUserPermanently(req.user, userId, {
        confirmationPhrase,
        ipAddress: req.ip || req.connection?.remoteAddress,
      });
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Preview full platform reset scope without modifying any data.
   */
  async getPlatformResetPreview(req, res, next) {
    try {
      const preview = await deletionService.getPlatformResetPreview(req.user);
      return ApiResponse.success(res, 200, 'Platform reset preview generated successfully', preview);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Execute complete platform reset (Super Admin Only).
   */
  async executePlatformReset(req, res, next) {
    try {
      const { confirmationPhrase, confirmEmail, backupReference } = req.body;
      const result = await deletionService.executePlatformReset(req.user, {
        confirmationPhrase,
        confirmEmail,
        backupReference,
        ipAddress: req.ip || req.connection?.remoteAddress,
      });
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieve security audit logs.
   */
  async getSecurityAuditLogs(req, res, next) {
    try {
      const { page, limit, action, search } = req.query;
      const logs = await adminService.getUnifiedAuditLogs({ page, limit, action, search });
      return ApiResponse.success(res, 200, 'Security audit logs retrieved', logs);
    } catch (error) {
      next(error);
    }
  }

  /**
   * List interview sessions for Admin monitoring.
   */
  async listInterviews(req, res, next) {
    try {
      const { page, limit, status, search } = req.query;
      const result = await adminService.listInterviews({ page, limit, status, search });
      return ApiResponse.success(res, 200, 'Interviews retrieved successfully', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieve genuine platform analytics.
   */
  async getPlatformAnalytics(req, res, next) {
    try {
      const analytics = await adminService.getPlatformAnalytics();
      return ApiResponse.success(res, 200, 'Platform analytics retrieved', { analytics });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieve operational system health diagnostics.
   */
  async getSystemHealth(req, res, next) {
    try {
      const health = await adminService.getSystemHealthDetails();
      return ApiResponse.success(res, 200, 'System health diagnostics retrieved', { health });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieve platform settings.
   */
  async getPlatformSettings(req, res, next) {
    try {
      const settings = await adminService.getPlatformSettings();
      return ApiResponse.success(res, 200, 'Platform settings retrieved', { settings });
    } catch (error) {
      next(error);
    }
  }

  /**
   * List all audit cold storage archives.
   */
  async listAuditArchives(req, res, next) {
    try {
      const archives = auditArchiveService.listArchives();
      return ApiResponse.success(res, 200, 'Audit archives retrieved', { archives });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Search cold storage audit archives.
   */
  async searchColdAuditLogs(req, res, next) {
    try {
      const { startDate, endDate, userId, action, search, page, limit } = req.query;
      const results = await auditArchiveService.searchColdArchives({
        startDate,
        endDate,
        userId,
        action,
        search,
        page,
        limit
      });

      // Record administrative access audit trail
      try {
        await mysqlService.query(
          `INSERT INTO audit_logs (user_id, action, resource_type, details, ip_address, created_at)
           VALUES (?, ?, ?, ?, ?, NOW())`,
          [
            req.user?.id || 'admin',
            'COLD_AUDIT_SEARCH',
            'AUDIT_ARCHIVE',
            JSON.stringify({ search, action, userId, totalFound: results.totalFound }),
            req.ip || null
          ]
        );
      } catch (logErr) {
        // Non-blocking
      }

      return ApiResponse.success(res, 200, 'Cold storage audit logs retrieved', results);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Trigger audit log archival job on demand.
   */
  async triggerAuditArchival(req, res, next) {
    try {
      const cutoffDays = req.body?.cutoffDays !== undefined ? Number(req.body.cutoffDays) : 90;
      const result = await auditArchiveService.archiveAuditLogs({
        cutoffDays,
        archiveOnly: true
      });
      return ApiResponse.success(res, 200, 'Audit log archival executed', result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Verify an audit cold archive.
   */
  async verifyAuditArchive(req, res, next) {
    try {
      const { archiveId } = req.params;
      const archiveDir = path.join(auditArchiveService.archivesRoot, archiveId);
      if (!fs.existsSync(archiveDir)) {
        throw ApiError.notFound(`Archive '${archiveId}' not found`);
      }
      const verification = auditArchiveService.verifyArchive(archiveDir);
      return ApiResponse.success(res, 200, 'Archive verification complete', verification);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Download a cold storage archive file (manifest or ndjson.gz).
   */
  async downloadAuditArchive(req, res, next) {
    try {
      const { archiveId } = req.params;
      const { file = 'manifest.json' } = req.query;

      // Defense against directory traversal and malicious filenames
      const safeFileName = path.basename(file);
      const allowedFiles = ['manifest.json', 'audit_logs.ndjson.gz', 'security_audit_logs.ndjson.gz'];
      if (!allowedFiles.includes(safeFileName)) {
        throw ApiError.badRequest('Invalid file requested for download');
      }

      // Restrict archiveId structure to canonical pattern
      const safeArchiveId = path.basename(archiveId);
      if (!/^audit_archive_[a-zA-Z0-9_\-]+$/.test(safeArchiveId)) {
        throw ApiError.badRequest('Invalid archive identifier format');
      }

      const archiveDir = path.resolve(auditArchiveService.archivesRoot, safeArchiveId);
      const filePath = path.resolve(archiveDir, safeFileName);

      if (!fs.existsSync(filePath)) {
        throw ApiError.notFound(`File '${safeFileName}' not found in archive '${archiveId}'`);
      }

      // Symlink & Directory Containment Defense
      const rootCanonical = fs.realpathSync(auditArchiveService.archivesRoot);
      const fileLstat = fs.lstatSync(filePath);
      const dirLstat = fs.lstatSync(archiveDir);

      if (fileLstat.isSymbolicLink() || dirLstat.isSymbolicLink()) {
        throw ApiError.forbidden('Access denied: Symbolic links are strictly prohibited');
      }

      const fileCanonical = fs.realpathSync(filePath);
      if (!fileCanonical.startsWith(rootCanonical + path.sep)) {
        throw ApiError.forbidden('Access denied: Target file resides outside designated archive root');
      }

      // Record administrative download audit trail
      try {
        await mysqlService.query(
          `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address, created_at)
           VALUES (?, ?, ?, ?, ?, ?, NOW())`,
          [
            req.user?.id || 'admin',
            'COLD_AUDIT_DOWNLOAD',
            'AUDIT_ARCHIVE',
            archiveId,
            JSON.stringify({ file: safeFileName }),
            req.ip || null
          ]
        );
      } catch (logErr) {
        // Non-blocking
      }

      res.setHeader('Content-Disposition', `attachment; filename="${archiveId}_${safeFileName}"`);
      res.setHeader('Content-Type', safeFileName.endsWith('.gz') ? 'application/gzip' : 'application/json');
      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminController();
