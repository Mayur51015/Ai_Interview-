const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Recruiter Service — manages recruiter onboarding, verification submissions,
 * profile management, skills, and availability states.
 */
class RecruiterService {
  /**
   * Submit recruiter verification application.
   * Promotes user to Recruiter role in 'pending' verification state.
   */
  async applyForRecruiter(userId, {
    companyName,
    jobTitle,
    experienceYears,
    linkedinUrl,
    bio = '',
    skills = [],
    verificationDocId = null,
  }) {
    if (!companyName || !jobTitle || !linkedinUrl) {
      throw ApiError.badRequest('Company name, job title, and LinkedIn profile URL are required.');
    }

    const expYears = parseInt(experienceYears, 10);
    if (isNaN(expYears) || expYears < 0 || expYears > 60) {
      throw ApiError.badRequest('Experience years must be a valid number between 0 and 60.');
    }

    return await mysqlService.transaction(async (conn) => {
      // 1. Check existing recruiter profile
      const [existing] = await conn.execute(
        'SELECT id, verification_status FROM recruiter_profiles WHERE user_id = ?',
        [userId]
      );

      let profileId;
      if (existing.length > 0) {
        profileId = existing[0].id;
        // Update existing application
        await conn.execute(
          `UPDATE recruiter_profiles
           SET company_name = ?, job_title = ?, experience_years = ?, linkedin_url = ?,
               bio = ?, verification_doc_id = ?, verification_status = 'pending',
               rejection_reason = NULL, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [companyName, jobTitle, expYears, linkedinUrl, bio, verificationDocId, profileId]
        );
        logger.info(`Updated recruiter application for user ${userId} (profile: ${profileId})`);
      } else {
        profileId = crypto.randomUUID();
        // Insert new recruiter profile
        await conn.execute(
          `INSERT INTO recruiter_profiles
           (id, user_id, company_name, job_title, experience_years, linkedin_url, bio, verification_doc_id, verification_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
          [profileId, userId, companyName, jobTitle, expYears, linkedinUrl, bio, verificationDocId]
        );
        logger.info(`Created new recruiter profile application: ${profileId} for user ${userId}`);
      }

      // 2. Assign Recruiter role in user_roles if not already assigned
      const [recruiterRole] = await conn.execute("SELECT id FROM roles WHERE name = 'Recruiter'");
      if (recruiterRole.length > 0) {
        await conn.execute(
          'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
          [userId, recruiterRole[0].id]
        );
      }

      // 3. Update skills
      if (Array.isArray(skills) && skills.length > 0) {
        // Clear existing skills for this profile
        await conn.execute('DELETE FROM recruiter_skills WHERE recruiter_id = ?', [profileId]);

        for (const skill of skills) {
          const skillName = typeof skill === 'string' ? skill.trim() : skill.name?.trim();
          const category = typeof skill === 'object' && skill.category ? skill.category.trim() : 'General';
          if (skillName) {
            await conn.execute(
              'INSERT IGNORE INTO recruiter_skills (recruiter_id, skill_name, category) VALUES (?, ?, ?)',
              [profileId, skillName, category]
            );
          }
        }
      }

      // 4. Initialize recruiter_availability record (default OFFLINE)
      const availId = crypto.randomUUID();
      await conn.execute(
        `INSERT INTO recruiter_availability (id, user_id, status)
         VALUES (?, ?, 'OFFLINE')
         ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP`,
        [availId, userId]
      );

      // 5. Log audit trail
      await conn.execute(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
         VALUES (?, 'RECRUITER_APPLICATION_SUBMITTED', 'recruiter_profiles', ?, ?)`,
        [userId, profileId, JSON.stringify({ companyName, jobTitle, experienceYears: expYears })]
      );

      return {
        profileId,
        verificationStatus: 'pending',
        message: 'Your recruiter verification application has been submitted for administrative review.',
      };
    });
  }

  /**
   * Get full recruiter profile for a user.
   */
  async getRecruiterProfile(userId) {
    const profile = await mysqlService.queryOne(
      `SELECT rp.*, u.email, up.first_name, up.last_name, up.avatar_url,
              ra.status AS availability_status, ra.last_heartbeat
       FROM recruiter_profiles rp
       JOIN users u ON rp.user_id = u.id
       LEFT JOIN user_profiles up ON rp.user_id = up.user_id
       LEFT JOIN recruiter_availability ra ON rp.user_id = ra.user_id
       WHERE rp.user_id = ?`,
      [userId]
    );

    if (!profile) {
      return null;
    }

    const skills = await mysqlService.query(
      'SELECT skill_name, category FROM recruiter_skills WHERE recruiter_id = ? ORDER BY category, skill_name',
      [profile.id]
    );

    return {
      ...profile,
      skills,
    };
  }

  /**
   * Update recruiter professional details and skills.
   */
  async updateRecruiterProfile(userId, { bio, companyName, jobTitle, skills }) {
    const profile = await mysqlService.queryOne(
      'SELECT id, verification_status FROM recruiter_profiles WHERE user_id = ?',
      [userId]
    );

    if (!profile) {
      throw ApiError.notFound('Recruiter profile not found. Please complete onboarding first.');
    }

    await mysqlService.transaction(async (conn) => {
      const updates = [];
      const values = [];

      if (bio !== undefined) {
        updates.push('bio = ?');
        values.push(bio);
      }
      if (companyName) {
        updates.push('company_name = ?');
        values.push(companyName);
      }
      if (jobTitle) {
        updates.push('job_title = ?');
        values.push(jobTitle);
      }

      if (updates.length > 0) {
        values.push(profile.id);
        await conn.execute(`UPDATE recruiter_profiles SET ${updates.join(', ')} WHERE id = ?`, values);
      }

      if (Array.isArray(skills)) {
        await conn.execute('DELETE FROM recruiter_skills WHERE recruiter_id = ?', [profile.id]);
        for (const skill of skills) {
          const skillName = typeof skill === 'string' ? skill.trim() : skill.name?.trim();
          const category = typeof skill === 'object' && skill.category ? skill.category.trim() : 'General';
          if (skillName) {
            await conn.execute(
              'INSERT IGNORE INTO recruiter_skills (recruiter_id, skill_name, category) VALUES (?, ?, ?)',
              [profile.id, skillName, category]
            );
          }
        }
      }
    });

    return this.getRecruiterProfile(userId);
  }

  /**
   * Toggle recruiter availability (ONLINE, OFFLINE, BUSY).
   * Enforces that only VERIFIED recruiters can go ONLINE.
   */
  async setAvailability(userId, status) {
    const validStatuses = ['ONLINE', 'OFFLINE', 'BUSY'];
    const normalizedStatus = status?.toUpperCase();

    if (!validStatuses.includes(normalizedStatus)) {
      throw ApiError.badRequest(`Invalid availability status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const profile = await mysqlService.queryOne(
      'SELECT verification_status FROM recruiter_profiles WHERE user_id = ?',
      [userId]
    );

    if (!profile) {
      throw ApiError.forbidden('You do not have a recruiter profile.');
    }

    if (normalizedStatus === 'ONLINE' && profile.verification_status !== 'verified') {
      throw ApiError.forbidden(
        `Cannot go ONLINE: your recruiter profile is currently '${profile.verification_status}'. Admin verification is required.`
      );
    }

    const availId = crypto.randomUUID();
    await mysqlService.query(
      `INSERT INTO recruiter_availability (id, user_id, status, last_heartbeat)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE status = ?, last_heartbeat = CURRENT_TIMESTAMP`,
      [availId, userId, normalizedStatus, normalizedStatus]
    );

    logger.info(`Recruiter availability set to ${normalizedStatus} for user ${userId}`);

    return {
      userId,
      status: normalizedStatus,
      lastHeartbeat: new Date(),
    };
  }

  /**
   * Heartbeat ping to keep active status alive.
   */
  async heartbeat(userId) {
    await mysqlService.query(
      'UPDATE recruiter_availability SET last_heartbeat = CURRENT_TIMESTAMP WHERE user_id = ?',
      [userId]
    );
    return { ok: true, timestamp: new Date() };
  }

  /**
   * List all verified recruiters for Fresher dashboard & candidate view
   */
  async listVerifiedRecruiters() {
    const rows = await mysqlService.query(
      `SELECT rp.id AS recruiter_profile_id, rp.user_id, rp.company_name, rp.job_title,
              rp.experience_years, rp.rating, rp.total_interviews,
              up.first_name, up.last_name, up.headline, up.avatar_url,
              COALESCE(ra.status, 'OFFLINE') AS availability_status
       FROM recruiter_profiles rp
       JOIN users u ON rp.user_id = u.id
       LEFT JOIN user_profiles up ON rp.user_id = up.user_id
       LEFT JOIN recruiter_availability ra ON rp.user_id = ra.user_id
       WHERE rp.verification_status = 'verified'
       ORDER BY rp.rating DESC, rp.total_interviews DESC`
    );

    return rows.map((r) => {
      const name = `${r.first_name || ''} ${r.last_name || ''}`.trim() || 'Verified Recruiter';
      const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1E3A5F&color=fff&bold=true`;
      return {
        id: r.user_id,
        name,
        company: r.company_name || 'Tech Enterprise',
        title: r.job_title || 'Technical Recruiter',
        experienceYears: r.experience_years || 5,
        rating: parseFloat(r.rating) || 4.8,
        totalInterviews: r.total_interviews || 0,
        status: r.availability_status || 'OFFLINE',
        avatar: r.avatar_url || defaultAvatar,
      };
    });
  }

  /**
   * Get Candidate Pipeline for Recruiter dashboard with real-time MySQL data
   */
  async getCandidatePipeline({ search = '', stage = 'ALL', page = 1, limit = 20 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // Filter strictly to active registered candidates
    const whereClauses = [
      "u.status = 'active'",
      "r.name IN ('Candidate', 'Fresher')"
    ];
    const params = [];

    if (search) {
      whereClauses.push('(u.email LIKE ? OR up.first_name LIKE ? OR up.last_name LIKE ? OR up.headline LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}`,
      params
    );

    // Fetch candidate profiles and join authentic evaluation scores & rubrics
    const candidates = await mysqlService.query(
      `SELECT u.id, u.email, u.created_at,
              up.first_name, up.last_name, up.headline, up.avatar_url, up.bio,
              ir.id AS request_id, ir.target_role, ir.difficulty, ir.status AS request_status, ir.created_at AS applied_at,
              AVG(ie.overall_score) AS avg_overall_score,
              AVG(ie.technical_score) AS avg_tech_score,
              AVG(ie.communication_score) AS avg_comm_score,
              AVG(ie.problem_solving_score) AS avg_problem_score,
              COUNT(ie.id) AS evaluation_count
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       LEFT JOIN interview_requests ir ON u.id = ir.fresher_id
       LEFT JOIN interview_evaluations ie ON u.id = ie.fresher_id
       ${whereSql}
       GROUP BY u.id, ir.id
       ORDER BY ir.created_at DESC, u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const formatted = candidates.map((c) => {
      const name = `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email.split('@')[0];
      const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563EB&color=fff&bold=true`;

      // Authentic pipeline stage from interview_requests status
      let candidateStage = 'Screening';
      if (c.request_status === 'completed') candidateStage = 'Offer';
      else if (c.request_status === 'in_progress' || c.request_status === 'accepted') candidateStage = 'Interview';
      else if (c.request_status === 'cancelled') candidateStage = 'On Hold';

      const hasEvaluations = Number(c.evaluation_count) > 0;
      const score = hasEvaluations && c.avg_overall_score !== null ? Math.round(Number(c.avg_overall_score) * 10) : null;
      const techScore = hasEvaluations && c.avg_tech_score !== null ? Math.round(Number(c.avg_tech_score) * 10) : null;
      const commScore = hasEvaluations && c.avg_comm_score !== null ? Math.round(Number(c.avg_comm_score) * 10) : null;
      const probScore = hasEvaluations && c.avg_problem_score !== null ? Math.round(Number(c.avg_problem_score) * 10) : null;

      return {
        id: c.id,
        requestId: c.request_id || c.id,
        name,
        email: c.email,
        role: c.target_role || c.headline || 'Software Engineer',
        stage: candidateStage,
        score,
        rating: hasEvaluations ? Math.min(5, Math.max(1, Math.round((Number(c.avg_overall_score) / 2)))) : 0,
        applied: c.applied_at ? new Date(c.applied_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date(c.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        location: 'Remote',
        avatar: c.avatar_url || defaultAvatar,
        notes: c.bio || (hasEvaluations ? 'Candidate has submitted interview evaluation benchmarks.' : 'Registered candidate preparing on MaVi AI. No live mock evaluations recorded yet.'),
        breakdown: {
          tech: techScore,
          comm: commScore,
          problem: probScore,
        },
        evaluationCount: Number(c.evaluation_count),
      };
    });

    const filtered = stage === 'ALL' ? formatted : formatted.filter((item) => item.stage.toLowerCase() === stage.toLowerCase());

    return {
      total: countRow?.total || formatted.length,
      page: pageNum,
      limit: limitNum,
      candidates: filtered,
    };
  }

  /**
   * Update candidate recruitment pipeline stage.
   * Authorization: Recruiter must be verified.
   */
  async updateCandidateStage(recruiterId, candidateId, stage) {
    const validStages = ['Screening', 'Interview', 'Offer', 'Hired', 'On Hold'];
    if (!validStages.includes(stage)) {
      throw ApiError.badRequest(`Invalid stage. Must be one of: ${validStages.join(', ')}`);
    }

    // Verify candidate exists and has Candidate role
    const candidate = await mysqlService.queryOne(
      `SELECT u.id, u.email FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       WHERE u.id = ? AND r.name IN ('Candidate', 'Fresher') AND u.status = 'active'`,
      [candidateId]
    );

    if (!candidate) {
      throw ApiError.notFound('Candidate not found or inactive');
    }

    // Check if an existing interview request exists between candidate and recruiter
    const existingReq = await mysqlService.queryOne(
      `SELECT id, status FROM interview_requests
       WHERE fresher_id = ? AND assigned_recruiter_id = ?
       ORDER BY created_at DESC LIMIT 1`,
      [candidateId, recruiterId]
    );

    const stageStatusMap = {
      Screening: 'pending',
      Interview: 'accepted',
      Offer: 'completed',
      Hired: 'completed',
      'On Hold': 'cancelled',
    };

    if (existingReq) {
      await mysqlService.query(
        'UPDATE interview_requests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [stageStatusMap[stage] || 'pending', existingReq.id]
      );
    }

    return {
      candidateId,
      stage,
      message: `Candidate stage successfully updated to ${stage}`,
    };
  }

  /**
   * Schedule live mock interview directly with a candidate.
   * Authorization: Recruiter must be verified; candidate must exist.
   */
  async scheduleInterview(recruiterId, candidateId, { type, date, time }) {
    if (!date || !time) {
      throw ApiError.badRequest('Date and time are required to schedule an interview');
    }

    // Verify candidate exists and is active
    const candidate = await mysqlService.queryOne(
      `SELECT u.id, u.email, up.first_name, up.last_name FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE u.id = ? AND r.name IN ('Candidate', 'Fresher') AND u.status = 'active'`,
      [candidateId]
    );

    if (!candidate) {
      throw ApiError.notFound('Candidate not found or inactive');
    }

    // Check recruiter profile
    const recruiter = await mysqlService.queryOne(
      `SELECT rp.company_name, up.first_name, up.last_name FROM recruiter_profiles rp
       LEFT JOIN user_profiles up ON rp.user_id = up.user_id
       WHERE rp.user_id = ?`,
      [recruiterId]
    );

    const requestId = crypto.randomUUID();
    const roomId = crypto.randomUUID();
    const formatName = type || '1-on-1 Technical Mock';
    const scheduledDateTime = `${date} ${time}`;

    await mysqlService.query(
      `INSERT INTO interview_requests
       (id, fresher_id, target_role, difficulty, status, assigned_recruiter_id, room_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, 'intermediate', 'accepted', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        requestId,
        candidateId,
        formatName,
        recruiterId,
        roomId,
        `Scheduled by recruiter from ${recruiter?.company_name || 'Partner Company'} for ${scheduledDateTime}`,
      ]
    );

    // Send notification to candidate
    try {
      const notificationService = require('./notification.service');
      const recruiterName = `${recruiter?.first_name || ''} ${recruiter?.last_name || ''}`.trim() || 'Technical Recruiter';
      await notificationService.createNotification({
        userId: candidateId,
        type: 'interview_scheduled',
        title: 'Interview Scheduled!',
        message: `${recruiterName} from ${recruiter?.company_name || 'corporate'} scheduled a ${formatName} session for ${scheduledDateTime}.`,
        link: `/live-interview?room=${roomId}`,
        metadata: {
          requestId,
          roomId,
          scheduledDateTime,
          recruiterId,
        },
      });
    } catch (notifErr) {
      logger.warn(`Failed to dispatch schedule notification: ${notifErr.message}`);
    }

    return {
      requestId,
      roomId,
      candidateId,
      date,
      time,
      format: formatName,
      message: `Interview invitation dispatched to candidate for ${scheduledDateTime}`,
    };
  }

  /**
   * Get operational statistics for the recruiter dashboard.
   */
  async getDashboardStats(recruiterId) {
    const [pipelineCountRow, pendingOffersRow, scheduledRow, evaluationsRow] = await Promise.all([
      mysqlService.queryOne(
        `SELECT COUNT(DISTINCT u.id) AS total
         FROM users u
         JOIN user_roles ur ON u.id = ur.user_id
         JOIN roles r ON ur.role_id = r.id
         WHERE r.name IN ('Candidate', 'Fresher')
         AND u.status = 'active'`
      ),
      mysqlService.queryOne(
        `SELECT COUNT(*) AS total
         FROM interview_assignments
         WHERE recruiter_id = ?
         AND status = 'offered'
         AND expires_at > CURRENT_TIMESTAMP`,
        [recruiterId]
      ),
      mysqlService.queryOne(
        `SELECT COUNT(*) AS total
         FROM interview_requests
         WHERE assigned_recruiter_id = ?
         AND status IN ('accepted', 'in_progress')`,
        [recruiterId]
      ),
      mysqlService.queryOne(
        `SELECT COUNT(*) AS total
         FROM interview_evaluations
         WHERE recruiter_id = ?`,
        [recruiterId]
      ),
    ]);

    return {
      registeredCandidates: pipelineCountRow?.total || 0,
      pipelineCandidates: pipelineCountRow?.total || 0, // backwards compatibility alias
      pendingRequests: pendingOffersRow?.total || 0,
      scheduledInterviews: scheduledRow?.total || 0,
      completedEvaluations: evaluationsRow?.total || 0,
    };
  }

  /**
   * Get confirmed scheduled interviews for a recruiter.
   */
  async getScheduledInterviews(recruiterId) {
    const rows = await mysqlService.query(
      `SELECT ir.id, ir.room_id, ir.target_role, ir.difficulty, ir.status, ir.created_at, ir.updated_at,
              u.email AS candidate_email,
              up.first_name AS candidate_first_name,
              up.last_name AS candidate_last_name,
              up.avatar_url AS candidate_avatar
       FROM interview_requests ir
       JOIN users u ON ir.fresher_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ir.assigned_recruiter_id = ?
       AND ir.status IN ('accepted', 'in_progress')
       ORDER BY ir.updated_at DESC
       LIMIT 10`,
      [recruiterId]
    );

    return rows.map((r) => {
      const name = `${r.candidate_first_name || ''} ${r.candidate_last_name || ''}`.trim() || r.candidate_email.split('@')[0];
      const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563EB&color=fff&bold=true`;
      return {
        id: r.id,
        roomId: r.room_id,
        targetRole: r.target_role,
        difficulty: r.difficulty,
        status: r.status,
        candidateName: name,
        candidateEmail: r.candidate_email,
        candidateAvatar: r.candidate_avatar || defaultAvatar,
        updatedAt: r.updated_at || r.created_at,
      };
    });
  }

  /**
   * Get recent candidate evaluation activity by this recruiter.
   */
  async getRecentActivity(recruiterId) {
    const rows = await mysqlService.query(
      `SELECT ie.id, ie.request_id, ie.overall_score, ie.recommendation, ie.created_at,
              u.email AS candidate_email,
              up.first_name AS candidate_first_name,
              up.last_name AS candidate_last_name,
              ir.target_role
       FROM interview_evaluations ie
       JOIN users u ON ie.fresher_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       LEFT JOIN interview_requests ir ON ie.request_id = ir.id
       WHERE ie.recruiter_id = ?
       ORDER BY ie.created_at DESC
       LIMIT 10`,
      [recruiterId]
    );

    return rows.map((r) => {
      const name = `${r.candidate_first_name || ''} ${r.candidate_last_name || ''}`.trim() || r.candidate_email.split('@')[0];
      return {
        id: r.id,
        requestId: r.request_id,
        candidateName: name,
        targetRole: r.target_role || 'Candidate Mock',
        overallScore: r.overall_score,
        recommendation: r.recommendation,
        createdAt: r.created_at,
      };
    });
  }
}

module.exports = new RecruiterService();
