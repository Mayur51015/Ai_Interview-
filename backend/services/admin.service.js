const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Admin Service — controls recruiter verification reviews, user moderation,
 * account suspension/reinstatement, and system statistics.
 */
class AdminService {
  /**
   * List recruiters with optional verification status filter.
   */
  async listRecruiters({ status, page = 1, limit = 20 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = [];
    const params = [];

    if (status) {
      whereClauses.push('rp.verification_status = ?');
      params.push(status);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) AS total FROM recruiter_profiles rp ${whereSql}`,
      params
    );

    const recruiters = await mysqlService.query(
      `SELECT rp.*, u.email, up.first_name, up.last_name, up.avatar_url,
              uf.original_name AS doc_name, uf.mime_type AS doc_mime
       FROM recruiter_profiles rp
       JOIN users u ON rp.user_id = u.id
       LEFT JOIN user_profiles up ON rp.user_id = up.user_id
       LEFT JOIN user_files uf ON rp.verification_doc_id = uf.id
       ${whereSql}
       ORDER BY rp.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return {
      total: countRow.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(countRow.total / limitNum),
      recruiters,
    };
  }

  /**
   * Approve or reject a recruiter application.
   */
  async verifyRecruiter(adminUserId, targetUserId, { decision, rejectionReason = null }) {
    const validDecisions = ['verified', 'rejected', 'suspended'];
    const normalizedDecision = decision?.toLowerCase();

    if (!validDecisions.includes(normalizedDecision)) {
      throw ApiError.badRequest(`Invalid verification decision. Must be one of: ${validDecisions.join(', ')}`);
    }

    if (normalizedDecision === 'rejected' && !rejectionReason) {
      throw ApiError.badRequest('Rejection reason is required when rejecting a recruiter application.');
    }

    const profile = await mysqlService.queryOne(
      'SELECT id, verification_status FROM recruiter_profiles WHERE user_id = ?',
      [targetUserId]
    );

    if (!profile) {
      throw ApiError.notFound('Recruiter profile not found.');
    }

    await mysqlService.transaction(async (conn) => {
      // 1. Update verification status
      await conn.execute(
        `UPDATE recruiter_profiles
         SET verification_status = ?, rejection_reason = ?, verified_at = CURRENT_TIMESTAMP, verified_by = ?
         WHERE user_id = ?`,
        [normalizedDecision, rejectionReason, adminUserId, targetUserId]
      );

      // 2. If rejected or suspended, force availability to OFFLINE
      if (normalizedDecision !== 'verified') {
        await conn.execute(
          "UPDATE recruiter_availability SET status = 'OFFLINE' WHERE user_id = ?",
          [targetUserId]
        );
      }

      // 3. Log audit trail
      await conn.execute(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
         VALUES (?, 'RECRUITER_VERIFICATION_DECISION', 'recruiter_profiles', ?, ?)`,
        [
          adminUserId,
          profile.id,
          JSON.stringify({
            oldStatus: profile.verification_status,
            newStatus: normalizedDecision,
            rejectionReason,
          }),
        ]
      );
    });

    logger.info(`Admin ${adminUserId} marked recruiter ${targetUserId} as '${normalizedDecision}'`);

    // Dispatch real-time notification to recruiter regarding verification decision (Phase 10)
    try {
      const notificationService = require('./notification.service');
      const isApproved = normalizedDecision === 'verified';
      await notificationService.createNotification({
        userId: targetUserId,
        type: isApproved ? 'recruiter_verified' : 'recruiter_rejected',
        title: isApproved ? 'Application Approved!' : 'Application Decision',
        message: isApproved
          ? 'Your recruiter application has been verified! You can now set your availability to ONLINE and receive interview requests.'
          : `Your recruiter application was not approved: ${rejectionReason}`,
        link: '/recruiter/onboarding',
        metadata: {
          decision: normalizedDecision,
          rejectionReason,
        },
      });
    } catch (notifErr) {
      logger.warn(`Failed to notify recruiter ${targetUserId} of verification decision: ${notifErr.message}`);
    }

    return {
      userId: targetUserId,
      verificationStatus: normalizedDecision,
      rejectionReason: normalizedDecision === 'rejected' ? rejectionReason : null,
      verifiedAt: new Date(),
    };
  }

  /**
   * List platform users with search, role, status filters, and pagination.
   */
  async listUsers({ page = 1, limit = 20, search = '', role = '', status = '' }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = [];
    const params = [];

    if (status) {
      whereClauses.push('u.status = ?');
      params.push(status);
    }

    if (search) {
      whereClauses.push('(u.email LIKE ? OR up.first_name LIKE ? OR up.last_name LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }

    if (role) {
      whereClauses.push('EXISTS (SELECT 1 FROM user_roles ur2 JOIN roles r2 ON ur2.role_id = r2.id WHERE ur2.user_id = u.id AND r2.name = ?)');
      params.push(role);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}`,
      params
    );

    const users = await mysqlService.query(
      `SELECT u.id, u.email, u.status, u.created_at,
              up.first_name, up.last_name, up.headline, up.avatar_url,
              GROUP_CONCAT(DISTINCT r.name) AS roles_list,
              rp.verification_status AS recruiter_status
       FROM users u
       LEFT JOIN user_profiles up ON u.id = up.user_id
       LEFT JOIN user_roles ur ON u.id = ur.user_id
       LEFT JOIN roles r ON ur.role_id = r.id
       LEFT JOIN recruiter_profiles rp ON u.id = rp.user_id
       ${whereSql}
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const formattedUsers = users.map((u) => ({
      ...u,
      roles: u.roles_list ? u.roles_list.split(',') : ['Candidate'],
    }));

    return {
      total: countRow.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(countRow.total / limitNum),
      users: formattedUsers,
    };
  }

  /**
   * Suspend or reinstate user account.
   */
  async setUserStatus(adminUserId, targetUserId, status) {
    const validStatuses = ['active', 'suspended'];
    if (!validStatuses.includes(status)) {
      throw ApiError.badRequest(`Invalid user status: ${status}. Must be 'active' or 'suspended'.`);
    }

    if (adminUserId === targetUserId) {
      throw ApiError.badRequest('Administrators cannot suspend their own account.');
    }

    // Check if target is the protected Super Admin
    const deletionService = require('./deletion.service');
    const isProtected = await deletionService.isProtectedSuperAdmin(targetUserId);
    if (isProtected) {
      throw ApiError.forbidden('CRITICAL PROTECTION: The primary Super Admin account (nodemoon1718@gmail.com) is permanently protected and cannot be suspended or modified.');
    }

    // Check if target has Super Admin role
    const targetRoles = await mysqlService.query(
      `SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = ?`,
      [targetUserId]
    );
    if (targetRoles.some((r) => r.name === 'Super Admin')) {
      throw ApiError.forbidden('Cannot modify status of an account with the Super Admin role.');
    }

    await mysqlService.transaction(async (conn) => {
      await conn.execute('UPDATE users SET status = ? WHERE id = ?', [status, targetUserId]);

      // If suspended, set availability to OFFLINE and sever active socket connections (AC-ADM-4)
      if (status === 'suspended') {
        await conn.execute(
          "UPDATE recruiter_availability SET status = 'OFFLINE' WHERE user_id = ?",
          [targetUserId]
        );

        try {
          const { disconnectUserSockets } = require('../sockets/liveSignal');
          disconnectUserSockets(targetUserId);
        } catch (sockErr) {
          logger.warn(`Failed to sever socket for suspended user ${targetUserId}: ${sockErr.message}`);
        }
      }

      await conn.execute(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
         VALUES (?, 'USER_STATUS_UPDATED', 'users', ?, ?)`,
        [adminUserId, targetUserId, JSON.stringify({ status })]
      );
    });

    logger.info(`User ${targetUserId} status changed to ${status} by admin ${adminUserId}`);

    return {
      userId: targetUserId,
      status,
    };
  }

  /**
   * Permanently delete user via deletion service.
   */
  async deleteUserPermanently(adminUser, targetUserId, options = {}) {
    const deletionService = require('./deletion.service');
    return deletionService.deleteUserPermanently(adminUser, targetUserId, options);
  }

  /**
   * Get platform statistics.
   */
  async getPlatformStats() {
    const totalUsers = await mysqlService.queryOne('SELECT COUNT(*) AS total FROM users');
    const candidateUsers = await mysqlService.queryOne(
      `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       WHERE r.name IN ('Candidate', 'Fresher')`
    );
    const totalRecruiters = await mysqlService.queryOne('SELECT COUNT(*) AS total FROM recruiter_profiles');
    const verifiedRecruiters = await mysqlService.queryOne(
      "SELECT COUNT(*) AS total FROM recruiter_profiles WHERE verification_status = 'verified'"
    );
    const pendingRecruiters = await mysqlService.queryOne(
      "SELECT COUNT(*) AS total FROM recruiter_profiles WHERE verification_status = 'pending'"
    );
    const onlineRecruiters = await mysqlService.queryOne(
      "SELECT COUNT(*) AS total FROM recruiter_availability WHERE status = 'ONLINE'"
    );
    const totalFiles = await mysqlService.queryOne('SELECT COUNT(*) AS total FROM user_files');

    let interviewStats = { total: 0, completed: 0, inProgress: 0, scheduled: 0, cancelled: 0 };
    try {
      const totalReqs = await mysqlService.queryOne('SELECT COUNT(*) AS total FROM interview_requests');
      const completedReqs = await mysqlService.queryOne("SELECT COUNT(*) AS total FROM interview_requests WHERE status = 'completed'");
      const inProgressReqs = await mysqlService.queryOne("SELECT COUNT(*) AS total FROM interview_requests WHERE status IN ('matching', 'offered')");
      const scheduledReqs = await mysqlService.queryOne("SELECT COUNT(*) AS total FROM interview_requests WHERE status IN ('in_progress', 'accepted')");
      const cancelledReqs = await mysqlService.queryOne("SELECT COUNT(*) AS total FROM interview_requests WHERE status = 'cancelled'");
      interviewStats = {
        total: totalReqs?.total || 0,
        completed: completedReqs?.total || 0,
        inProgress: inProgressReqs?.total || 0,
        scheduled: scheduledReqs?.total || 0,
        cancelled: cancelledReqs?.total || 0,
      };
    } catch {
      // Ignore if matching tables not initialized
    }

    return {
      totalUsers: totalUsers.total,
      candidates: candidateUsers?.total || 0,
      users: {
        total: totalUsers.total,
      },
      candidatesCount: {
        total: candidateUsers?.total || 0,
      },
      recruiters: {
        total: totalRecruiters.total,
        verified: verifiedRecruiters.total,
        pending: pendingRecruiters.total,
        online: onlineRecruiters.total,
      },
      interviews: interviewStats,
      storage: {
        totalFilesUploaded: totalFiles.total,
      },
    };
  }

  /**
   * List interview sessions for Admin interview monitoring.
   */
  async listInterviews({ page = 1, limit = 20, status = '', search = '' }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = [];
    const params = [];

    if (status && status !== 'ALL') {
      whereClauses.push('ir.status = ?');
      params.push(status);
    }

    if (search) {
      whereClauses.push('(cand_u.email LIKE ? OR cand_p.first_name LIKE ? OR cand_p.last_name LIKE ? OR ir.target_role LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) AS total
       FROM interview_requests ir
       JOIN users cand_u ON ir.fresher_id = cand_u.id
       LEFT JOIN user_profiles cand_p ON cand_u.id = cand_p.user_id
       ${whereSql}`,
      params
    );

    const interviews = await mysqlService.query(
      `SELECT ir.id, ir.room_id, ir.target_role, ir.difficulty, ir.status, ir.created_at, ir.updated_at,
              cand_u.id AS candidate_id, cand_u.email AS candidate_email,
              cand_p.first_name AS candidate_first_name, cand_p.last_name AS candidate_last_name, cand_p.avatar_url AS candidate_avatar,
              rec_u.id AS recruiter_id, rec_u.email AS recruiter_email,
              rec_p.first_name AS recruiter_first_name, rec_p.last_name AS recruiter_last_name,
              rp.company_name AS recruiter_company
       FROM interview_requests ir
       JOIN users cand_u ON ir.fresher_id = cand_u.id
       LEFT JOIN user_profiles cand_p ON cand_u.id = cand_p.user_id
       LEFT JOIN users rec_u ON ir.assigned_recruiter_id = rec_u.id
       LEFT JOIN user_profiles rec_p ON rec_u.id = rec_p.user_id
       LEFT JOIN recruiter_profiles rp ON rec_u.id = rp.user_id
       ${whereSql}
       ORDER BY ir.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return {
      total: countRow?.total || 0,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil((countRow?.total || 0) / limitNum),
      interviews: interviews.map((r) => ({
        id: r.id,
        roomId: r.room_id,
        targetRole: r.target_role,
        difficulty: r.difficulty,
        status: r.status,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        candidate: {
          id: r.candidate_id,
          name: `${r.candidate_first_name || ''} ${r.candidate_last_name || ''}`.trim() || r.candidate_email.split('@')[0],
          email: r.candidate_email,
          avatar: r.candidate_avatar,
        },
        recruiter: r.recruiter_id ? {
          id: r.recruiter_id,
          name: `${r.recruiter_first_name || ''} ${r.recruiter_last_name || ''}`.trim() || r.recruiter_email.split('@')[0],
          email: r.recruiter_email,
          company: r.recruiter_company || 'Corporate Partner',
        } : null,
      })),
    };
  }

  /**
   * Get real platform analytics aggregations.
   */
  async getPlatformAnalytics() {
    // 1. User registration trends by month
    const userTrends = await mysqlService.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*) AS count
       FROM users
       GROUP BY DATE_FORMAT(created_at, '%Y-%m')
       ORDER BY month ASC
       LIMIT 12`
    );

    // 2. Interview status breakdown
    const interviewBreakdown = await mysqlService.query(
      `SELECT status, COUNT(*) AS count
       FROM interview_requests
       GROUP BY status`
    );

    // 3. Target role distribution
    const roleDistribution = await mysqlService.query(
      `SELECT COALESCE(target_role, 'General Technical') AS role, COUNT(*) AS count
       FROM interview_requests
       GROUP BY target_role
       ORDER BY count DESC
       LIMIT 6`
    );

    // 4. Recruiter verification breakdown
    const recruiterVerification = await mysqlService.query(
      `SELECT verification_status, COUNT(*) AS count
       FROM recruiter_profiles
       GROUP BY verification_status`
    );

    // 5. Completion rate
    const totalReqsRow = await mysqlService.queryOne('SELECT COUNT(*) AS total FROM interview_requests');
    const completedReqsRow = await mysqlService.queryOne("SELECT COUNT(*) AS total FROM interview_requests WHERE status = 'completed'");
    const totalReqs = totalReqsRow?.total || 0;
    const completedReqs = completedReqsRow?.total || 0;
    const completionRate = totalReqs > 0 ? Math.round((completedReqs / totalReqs) * 100) : 0;

    return {
      userTrends: userTrends.map((t) => ({ label: t.month, count: t.count })),
      interviewBreakdown: interviewBreakdown.reduce((acc, row) => {
        acc[row.status] = row.count;
        return acc;
      }, {}),
      roleDistribution: roleDistribution.map((r) => ({ role: r.role, count: r.count })),
      recruiterVerification: recruiterVerification.reduce((acc, row) => {
        acc[row.verification_status] = row.count;
        return acc;
      }, {}),
      completionRate,
      totalInterviews: totalReqs,
      completedInterviews: completedReqs,
    };
  }

  /**
   * Fetch unified administrative audit logs.
   */
  async getUnifiedAuditLogs({ page = 1, limit = 20, action = '', search = '' }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = [];
    const params = [];

    if (action) {
      whereClauses.push('al.action = ?');
      params.push(action);
    }

    if (search) {
      whereClauses.push('(u.email LIKE ? OR al.action LIKE ? OR al.resource_type LIKE ? OR al.details LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) AS total
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ${whereSql}`,
      params
    );

    const logs = await mysqlService.query(
      `SELECT al.*, u.email AS actor_email, up.first_name AS actor_first_name, up.last_name AS actor_last_name
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}
       ORDER BY al.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return {
      total: countRow?.total || 0,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil((countRow?.total || 0) / limitNum),
      logs: logs.map((l) => {
        let parsedDetails = {};
        try {
          parsedDetails = typeof l.details === 'string' ? JSON.parse(l.details || '{}') : l.details;
        } catch {
          parsedDetails = { raw: l.details };
        }
        return {
          id: l.id,
          actor: {
            id: l.user_id,
            name: `${l.actor_first_name || ''} ${l.actor_last_name || ''}`.trim() || l.actor_email?.split('@')[0] || 'System',
            email: l.actor_email || 'system@mavi.ai',
          },
          action: l.action,
          resourceType: l.resource_type,
          resourceId: l.resource_id,
          ipAddress: l.ip_address || '127.0.0.1',
          details: parsedDetails,
          createdAt: l.created_at,
        };
      }),
    };
  }

  /**
   * Safe operational health diagnostics without credential leakage.
   * Enforces strict dependency-aware status calculation:
   * - HEALTHY: All critical dependencies (MySQL, MongoDB, Supabase) operational.
   * - DEGRADED: Non-critical dependency unavailable with documented fallback active.
   * - UNHEALTHY: Any critical database (MySQL or MongoDB) unavailable.
   */
  async getSystemHealthDetails() {
    const uptimeSeconds = Math.floor(process.uptime());
    const memory = process.memoryUsage();
    const hours = Math.floor(uptimeSeconds / 3600);
    const mins = Math.floor((uptimeSeconds % 3600) / 60);
    const uptimeFormatted = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    const heapUsedPct = Math.round((memory.heapUsed / memory.heapTotal) * 100);

    const withTimeout = (promise, ms, name) =>
      Promise.race([
        promise.catch((err) => ({
          status: 'unhealthy',
          error: err.message,
          responseTimeMs: ms,
        })),
        new Promise((resolve) =>
          setTimeout(() => resolve({ status: 'unhealthy', error: `${name} probe timed out after ${ms}ms`, responseTimeMs: ms }), ms)
        ),
      ]);

    const mongodbService = require('./mongodb.service');
    const supabaseService = require('./supabase.service');

    const [mysqlResult, mongoResult, supabaseResult] = await Promise.all([
      withTimeout(mysqlService.healthCheck(), 4000, 'MySQL'),
      withTimeout(mongodbService.healthCheck(), 4000, 'MongoDB'),
      withTimeout(supabaseService.healthCheck(), 4000, 'Supabase'),
    ]);

    const mysqlStatus = {
      status: mysqlResult.status === 'healthy' ? 'healthy' : 'unhealthy',
      latencyMs: mysqlResult.responseTimeMs ?? 0,
    };

    const mongoStatus = {
      status: mongoResult.status === 'healthy' ? 'healthy' : 'unhealthy',
      latencyMs: mongoResult.responseTimeMs ?? 0,
    };

    const supabaseStatus = {
      status: supabaseResult.status === 'healthy' ? 'healthy' : (supabaseService.isConfigured ? 'degraded' : 'unhealthy'),
      latencyMs: supabaseResult.responseTimeMs ?? 0,
    };

    // Calculate dependency-aware overall status:
    // Critical: MySQL & MongoDB must BOTH be healthy.
    let overallStatus = 'HEALTHY';
    let statusSummary = 'All critical and auxiliary systems operational';

    if (mysqlStatus.status !== 'healthy' || mongoStatus.status !== 'healthy') {
      overallStatus = 'UNHEALTHY';
      statusSummary = `Critical database failure: ${[
        mysqlStatus.status !== 'healthy' ? 'MySQL' : null,
        mongoStatus.status !== 'healthy' ? 'MongoDB' : null,
      ].filter(Boolean).join(' and ')} unavailable`;
    } else if (supabaseStatus.status !== 'healthy') {
      overallStatus = 'DEGRADED';
      statusSummary = 'Primary databases operational; Supabase probe degraded (cached auth fallback active)';
    }

    return {
      status: overallStatus.toLowerCase(),
      overallStatus,
      statusSummary,
      timestamp: new Date().toISOString(),
      uptimeSeconds,
      uptimeFormatted,
      nodeVersion: process.version,
      platform: process.platform,
      memory: {
        heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(memory.heapTotal / 1024 / 1024),
        heapUsedPct,
        rssMb: Math.round(memory.rss / 1024 / 1024),
      },
      databases: {
        mysql: mysqlStatus,
        mongodb: mongoStatus,
        supabase: supabaseStatus,
      },
      environment: process.env.NODE_ENV || 'development',
    };
  }

  /**
   * Retrieve platform settings.
   */
  async getPlatformSettings() {
    return {
      platform: {
        name: 'MaVi AI Interview Platform',
        version: 'v2.4.0 - Enterprise Edition',
        environment: process.env.NODE_ENV || 'production',
        maintenanceMode: false,
      },
      roles: {
        allowed: ['CANDIDATE', 'RECRUITER', 'ADMIN'],
        defaultRole: 'CANDIDATE',
      },
      verificationRules: {
        autoApproveRecruiters: false,
        requiredDocuments: ['Business Email', 'Company Website', 'LinkedIn Profile'],
        reviewSlaHours: 48,
      },
      interviewLimits: {
        maxConcurrentSessions: 50,
        maxQuestionsPerSession: 10,
        defaultDurationMinutes: 45,
      },
      storageLimits: {
        maxResumeSizeBytes: 10485760,
        allowedResumeFormats: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        maxAvatarSizeBytes: 2097152,
      },
      auditPolicy: {
        retentionDays: 365,
        immutableLedger: true,
      },
      // Backward compatibility fields
      platformName: 'MaVi AI Interview Platform',
      version: 'v2.4.0 - Enterprise Edition',
      canonicalRoles: ['CANDIDATE', 'RECRUITER', 'ADMIN'],
      features: {
        liveMatching: true,
        recruiterVerificationRequired: true,
        aiEvaluationEnabled: true,
        communityOversight: true,
      },
      governance: {
        maxDailyInterviewsPerCandidate: 5,
        offerTimeoutSeconds: 60,
        retentionDaysAuditLogs: 90,
      },
    };
  }
}

module.exports = new AdminService();
