const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

// Configurable weights for recruiter ranking (AC-LC-3)
const WEIGHTS = {
  SKILL_COMPATIBILITY: 0.40,
  AVAILABILITY_RECENCY: 0.25,
  WORKLOAD_BALANCE: 0.15,
  HISTORICAL_RATING: 0.10,
  TIMEZONE_COMPATIBILITY: 0.10,
};

const OFFER_TIMEOUT_SECONDS = 60; // 60s sequential dispatch window (AC-LC-4)
const HEARTBEAT_TIMEOUT_SECONDS = 90; // 90s offline threshold (AC-LC-2)

class MatchingService {
  /**
   * Sweeps stale recruiter heartbeats (>90s) and marks them OFFLINE.
   */
  async sweepStaleHeartbeats() {
    try {
      const result = await mysqlService.query(
        `UPDATE recruiter_availability
         SET status = 'OFFLINE'
         WHERE status = 'ONLINE'
         AND last_heartbeat < (CURRENT_TIMESTAMP - INTERVAL ? SECOND)`,
        [HEARTBEAT_TIMEOUT_SECONDS]
      );
      if (result.affectedRows > 0) {
        logger.info(`Swept ${result.affectedRows} inactive recruiters to OFFLINE (heartbeat > 90s)`);
      }
    } catch (err) {
      logger.error(`Error sweeping stale heartbeats: ${err.message}`);
    }
  }

  /**
   * Sweeps expired offers (>60s) and triggers rollover to next eligible recruiter.
   */
  async sweepExpiredOffers() {
    try {
      const expiredAssignments = await mysqlService.query(
        `SELECT id, request_id, recruiter_id
         FROM interview_assignments
         WHERE status = 'offered'
         AND expires_at < CURRENT_TIMESTAMP`
      );

      for (const assign of expiredAssignments) {
        logger.info(`Offer ${assign.id} for request ${assign.request_id} timed out (60s). Rolling over.`);
        await this.handleOfferTimeout(assign.id);
      }
    } catch (err) {
      logger.error(`Error sweeping expired offers: ${err.message}`);
    }
  }

  /**
   * Create an on-demand live mock interview request by a Fresher.
   */
  async createInterviewRequest(fresherId, {
    targetRole,
    difficulty = 'intermediate',
    skillsRequired = [],
    notes = '',
  }) {
    if (!targetRole) {
      throw ApiError.badRequest('Target role is required for live connect matching');
    }

    // 1. Check if fresher already has an active request
    const existing = await mysqlService.queryOne(
      `SELECT id, status, room_id FROM interview_requests
       WHERE fresher_id = ?
       AND status IN ('pending', 'matching', 'offered', 'accepted', 'in_progress')
       ORDER BY created_at DESC LIMIT 1`,
      [fresherId]
    );

    if (existing) {
      throw ApiError.conflict(
        `You already have an active interview request in status '${existing.status}'.`,
        { requestId: existing.id, status: existing.status, roomId: existing.room_id }
      );
    }

    const requestId = crypto.randomUUID();
    const skillsJson = JSON.stringify(Array.isArray(skillsRequired) ? skillsRequired : []);

    await mysqlService.query(
      `INSERT INTO interview_requests
       (id, fresher_id, target_role, difficulty, skills_required, notes, status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, 'matching', CURRENT_TIMESTAMP + INTERVAL 15 MINUTE)`,
      [requestId, fresherId, targetRole, difficulty, skillsJson, notes]
    );

    logger.info(`Created live interview request ${requestId} for fresher ${fresherId} (${targetRole})`);

    // 2. Dispatch offer to best-ranked recruiter immediately
    const dispatchResult = await this.dispatchNextOffer(requestId);

    return {
      requestId,
      status: dispatchResult.status,
      targetRole,
      difficulty,
      skillsRequired,
      assignedOffer: dispatchResult.offer || null,
      message: dispatchResult.message,
    };
  }

  /**
   * Ranks and dispatches sequential offer to the top-ranked eligible recruiter.
   */
  async dispatchNextOffer(requestId) {
    // 1. Sweep stale heartbeats first to ensure fresh pool
    await this.sweepStaleHeartbeats();

    // 2. Load request details
    const request = await mysqlService.queryOne(
      'SELECT * FROM interview_requests WHERE id = ?',
      [requestId]
    );

    if (!request) {
      throw ApiError.notFound('Interview request not found');
    }

    if (['accepted', 'in_progress', 'completed', 'cancelled'].includes(request.status)) {
      return { status: request.status, message: `Request is already in status ${request.status}` };
    }

    // Parse required skills
    let reqSkills = [];
    try {
      reqSkills = typeof request.skills_required === 'string'
        ? JSON.parse(request.skills_required)
        : (request.skills_required || []);
    } catch {
      reqSkills = [];
    }

    // 3. Find eligible recruiters
    const eligibleRecruiters = await mysqlService.query(
      `SELECT rp.id AS recruiter_profile_id, rp.user_id, rp.company_name, rp.job_title,
              rp.experience_years, rp.rating, rp.total_interviews,
              ra.last_heartbeat, ra.max_daily_interviews
       FROM recruiter_profiles rp
       JOIN recruiter_availability ra ON rp.user_id = ra.user_id
       WHERE rp.verification_status = 'verified'
       AND ra.status = 'ONLINE'
       AND ra.last_heartbeat >= (CURRENT_TIMESTAMP - INTERVAL ? SECOND)
       AND rp.user_id != ? -- Fresher cannot interview themselves
       AND rp.user_id NOT IN (
           -- Exclude recruiters already offered/declined for this request
           SELECT recruiter_id FROM interview_assignments WHERE request_id = ?
       )
       AND rp.user_id NOT IN (
           -- Exclude recruiters currently engaged in an active offer
           SELECT recruiter_id FROM interview_assignments
           WHERE status = 'offered' AND expires_at > CURRENT_TIMESTAMP
       )
       AND rp.user_id NOT IN (
           -- Exclude recruiters currently in an in-progress or accepted interview
           SELECT assigned_recruiter_id FROM interview_requests
           WHERE status IN ('accepted', 'in_progress') AND assigned_recruiter_id IS NOT NULL
       )`,
      [HEARTBEAT_TIMEOUT_SECONDS, request.fresher_id, requestId]
    );

    if (eligibleRecruiters.length === 0) {
      // Check if any offers are currently pending response
      const pendingOffer = await mysqlService.queryOne(
        `SELECT id, recruiter_id, expires_at FROM interview_assignments
         WHERE request_id = ? AND status = 'offered' AND expires_at > CURRENT_TIMESTAMP`,
        [requestId]
      );

      if (pendingOffer) {
        return {
          status: 'offered',
          offer: {
            assignmentId: pendingOffer.id,
            expiresAt: pendingOffer.expires_at,
          },
          message: 'Offer dispatched and awaiting recruiter acceptance.',
        };
      }

      // No eligible recruiters available
      await mysqlService.query(
        "UPDATE interview_requests SET status = 'no_match' WHERE id = ? AND status IN ('pending', 'matching')",
        [requestId]
      );

      return {
        status: 'no_match',
        message: 'No verified recruiters are currently available online. Please try again shortly.',
      };
    }

    // 4. Score each eligible recruiter using the 5-point weighted algorithm
    const scoredCandidates = [];

    for (const rec of eligibleRecruiters) {
      // Fetch skills for this recruiter
      const skillRows = await mysqlService.query(
        'SELECT skill_name FROM recruiter_skills WHERE recruiter_id = ?',
        [rec.recruiter_profile_id]
      );
      const recSkills = skillRows.map((s) => s.skill_name.toLowerCase());

      // Criterion 1: Skill Compatibility (40%)
      let skillScore = 70; // baseline for role
      if (reqSkills.length > 0) {
        const matches = reqSkills.filter((reqS) =>
          recSkills.some((rs) => rs.includes(reqS.toLowerCase()) || reqS.toLowerCase().includes(rs))
        ).length;
        skillScore = Math.round((matches / reqSkills.length) * 100);
      } else if (rec.job_title?.toLowerCase().includes(request.target_role.toLowerCase())) {
        skillScore = 95;
      }

      // Criterion 2: Availability Recency / Idle Time (25%)
      const secondsSinceHeartbeat = Math.max(
        0,
        Math.floor((Date.now() - new Date(rec.last_heartbeat).getTime()) / 1000)
      );
      const availabilityScore = Math.max(0, Math.min(100, Math.round(100 - (secondsSinceHeartbeat / 90) * 30)));

      // Criterion 3: Workload Balance (15%)
      const todayInterviewsRow = await mysqlService.queryOne(
        `SELECT COUNT(*) AS countToday FROM interview_requests
         WHERE assigned_recruiter_id = ?
         AND status IN ('accepted', 'in_progress', 'completed')
         AND DATE(created_at) = CURDATE()`,
        [rec.user_id]
      );
      const interviewsToday = todayInterviewsRow?.countToday || 0;
      const maxDaily = rec.max_daily_interviews || 5;
      const workloadScore = Math.max(0, Math.min(100, Math.round(((maxDaily - interviewsToday) / maxDaily) * 100)));

      // Criterion 4: Historical Reliability & Rating (10%)
      const rating = Number(rec.rating) || 5.0;
      const ratingScore = Math.min(100, Math.round((rating / 5.0) * 100));

      // Criterion 5: Timezone Compatibility (10%)
      const timezoneScore = 90;

      // Total Weighted Score
      const totalScore = Math.round(
        (skillScore * WEIGHTS.SKILL_COMPATIBILITY) +
        (availabilityScore * WEIGHTS.AVAILABILITY_RECENCY) +
        (workloadScore * WEIGHTS.WORKLOAD_BALANCE) +
        (ratingScore * WEIGHTS.HISTORICAL_RATING) +
        (timezoneScore * WEIGHTS.TIMEZONE_COMPATIBILITY)
      );

      scoredCandidates.push({
        recruiterId: rec.user_id,
        recruiterProfileId: rec.recruiter_profile_id,
        companyName: rec.company_name,
        jobTitle: rec.job_title,
        rating,
        totalScore,
        breakdown: {
          skillScore,
          availabilityScore,
          workloadScore,
          ratingScore,
          timezoneScore,
        },
      });
    }

    // Sort descending by totalScore
    scoredCandidates.sort((a, b) => b.totalScore - a.totalScore);
    const topCandidate = scoredCandidates[0];

    // 5. Atomic dispatch of offer to #1 candidate
    const assignmentId = crypto.randomUUID();

    await mysqlService.transaction(async (conn) => {
      // Insert assignment offer using MySQL interval to avoid timezone skew
      await conn.execute(
        `INSERT INTO interview_assignments
         (id, request_id, recruiter_id, status, rank_score, score_breakdown, expires_at)
         VALUES (?, ?, ?, 'offered', ?, ?, CURRENT_TIMESTAMP + INTERVAL ? SECOND)`,
        [
          assignmentId,
          requestId,
          topCandidate.recruiterId,
          topCandidate.totalScore,
          JSON.stringify(topCandidate.breakdown),
          OFFER_TIMEOUT_SECONDS,
        ]
      );

      // Update request status to 'offered'
      await conn.execute(
        "UPDATE interview_requests SET status = 'offered' WHERE id = ?",
        [requestId]
      );

      // Log decision for audit & telemetry
      await conn.execute(
        `INSERT INTO matching_logs
         (request_id, eligible_candidates_count, selected_recruiter_id, ranking_payload, decision_reason)
         VALUES (?, ?, ?, ?, ?)`,
        [
          requestId,
          eligibleRecruiters.length,
          topCandidate.recruiterId,
          JSON.stringify(scoredCandidates.slice(0, 5)),
          `Top candidate ranked with score ${topCandidate.totalScore}`,
        ]
      );
    });

    logger.info(
      `Dispatched offer ${assignmentId} for request ${requestId} to recruiter ${topCandidate.recruiterId} (score: ${topCandidate.totalScore}, expires in ${OFFER_TIMEOUT_SECONDS}s)`
    );

    // Push real-time notification to recruiter (Phase 10)
    try {
      const notificationService = require('./notification.service');
      await notificationService.createNotification({
        userId: topCandidate.recruiterId,
        type: 'interview_offer',
        title: 'New Live Interview Match!',
        message: `You have received a new interview offer for "${request.target_role}". Accept within ${OFFER_TIMEOUT_SECONDS}s.`,
        link: '/live-interview',
        metadata: {
          requestId,
          assignmentId,
          targetRole: request.target_role,
          difficulty: request.difficulty,
        },
      });
    } catch (notifErr) {
      logger.warn(`Failed to deliver offer notification to recruiter ${topCandidate.recruiterId}: ${notifErr.message}`);
    }

    return {
      status: 'offered',
      offer: {
        assignmentId,
        recruiterId: topCandidate.recruiterId,
        rankScore: topCandidate.totalScore,
        expiresInSeconds: OFFER_TIMEOUT_SECONDS,
      },
      message: `Interview offer dispatched to verified recruiter from ${topCandidate.companyName}. Waiting for acceptance.`,
    };
  }

  /**
   * Recruiter accepts or declines an assigned interview offer.
   * Concurrency-safe: uses MySQL transaction with row-level locking (AC-LC-5).
   */
  async respondToOffer(recruiterId, assignmentId, { accept }) {
    return await mysqlService.transaction(async (conn) => {
      // 1. Lock and fetch the assignment record using FOR UPDATE with SQL expiration check
      const [assignments] = await conn.execute(
        `SELECT *, (expires_at > CURRENT_TIMESTAMP) AS is_active
         FROM interview_assignments
         WHERE id = ? FOR UPDATE`,
        [assignmentId]
      );

      if (assignments.length === 0) {
        throw ApiError.notFound('Interview offer assignment not found');
      }

      const assignment = assignments[0];

      if (assignment.recruiter_id !== recruiterId) {
        throw ApiError.forbidden('You are not authorized to respond to this offer');
      }

      if (assignment.status !== 'offered') {
        throw ApiError.conflict(
          `Offer is no longer active (current status: ${assignment.status})`
        );
      }

      // Check expiry using SQL evaluation
      if (!assignment.is_active) {
        await conn.execute(
          "UPDATE interview_assignments SET status = 'expired' WHERE id = ?",
          [assignmentId]
        );
        throw ApiError.badRequest('This interview offer has expired (60-second acceptance window passed).');
      }

      // Lock and fetch the underlying request
      const [requests] = await conn.execute(
        'SELECT * FROM interview_requests WHERE id = ? FOR UPDATE',
        [assignment.request_id]
      );

      if (requests.length === 0) {
        throw ApiError.notFound('Associated interview request not found');
      }

      const request = requests[0];

      if (['accepted', 'in_progress', 'completed', 'cancelled'].includes(request.status)) {
        throw ApiError.conflict(`Interview request is already ${request.status}.`);
      }

      // --- CASE A: DECLINE ---
      if (!accept) {
        await conn.execute(
          `UPDATE interview_assignments
           SET status = 'declined', responded_at = CURRENT_TIMESTAMP,
               response_time_seconds = TIMESTAMPDIFF(SECOND, offered_at, CURRENT_TIMESTAMP)
           WHERE id = ?`,
          [assignmentId]
        );

        logger.info(`Recruiter ${recruiterId} declined offer ${assignmentId} for request ${request.id}`);

        // Asynchronously roll over to next eligible recruiter
        setImmediate(() => {
          this.dispatchNextOffer(request.id).catch((err) =>
            logger.error(`Rollover error after decline: ${err.message}`)
          );
        });

        return {
          accepted: false,
          status: 'declined',
          message: 'You have declined this interview request.',
        };
      }

      // --- CASE B: ACCEPT ---
      // Check recruiter availability: ensure recruiter is not already BUSY
      const [availRows] = await conn.execute(
        'SELECT status FROM recruiter_availability WHERE user_id = ? FOR UPDATE',
        [recruiterId]
      );

      if (availRows.length > 0 && availRows[0].status === 'BUSY') {
        throw ApiError.conflict('Cannot accept: you are already marked BUSY in another interview session.');
      }

      const roomId = crypto.randomUUID();

      // 1. Mark assignment accepted
      await conn.execute(
        `UPDATE interview_assignments
         SET status = 'accepted', responded_at = CURRENT_TIMESTAMP,
             response_time_seconds = TIMESTAMPDIFF(SECOND, offered_at, CURRENT_TIMESTAMP)
         WHERE id = ?`,
        [assignmentId]
      );

      // 2. Mark request accepted with assigned recruiter and roomId
      await conn.execute(
        `UPDATE interview_requests
         SET status = 'accepted', assigned_recruiter_id = ?, room_id = ?
         WHERE id = ?`,
        [recruiterId, roomId, request.id]
      );

      // 3. Set recruiter status to BUSY
      await conn.execute(
        `UPDATE recruiter_availability
         SET status = 'BUSY', active_session_id = ?
         WHERE user_id = ?`,
        [roomId, recruiterId]
      );

      // 4. Increment recruiter completed interview counter
      await conn.execute(
        `UPDATE recruiter_profiles
         SET total_interviews = total_interviews + 1
         WHERE user_id = ?`,
        [recruiterId]
      );

      // 5. Cancel any other pending offers for this request
      await conn.execute(
        `UPDATE interview_assignments
         SET status = 'cancelled'
         WHERE request_id = ? AND id != ? AND status = 'offered'`,
        [request.id, assignmentId]
      );

      logger.info(
        `Recruiter ${recruiterId} ACCEPTED request ${request.id}. Room provisioned: ${roomId}`
      );

      // Notify the fresher that recruiter has accepted and room is ready (Phase 10)
      setImmediate(async () => {
        try {
          const notificationService = require('./notification.service');
          const recruiterProfile = await mysqlService.queryOne(
            'SELECT company_name, job_title FROM recruiter_profiles WHERE user_id = ?',
            [recruiterId]
          );
          const recruiterCompany = recruiterProfile?.company_name || 'an industry expert';
          await notificationService.createNotification({
            userId: request.fresher_id,
            type: 'interview_accepted',
            title: 'Recruiter Found & Interview Accepted!',
            message: `A verified recruiter from ${recruiterCompany} has accepted your request for "${request.target_role}". Your live video room is ready!`,
            link: `/live/${roomId}`,
            metadata: {
              requestId: request.id,
              roomId,
              targetRole: request.target_role,
              recruiterCompany,
            },
          });
        } catch (notifErr) {
          logger.warn(`Failed to notify fresher of accepted offer: ${notifErr.message}`);
        }
      });

      return {
        accepted: true,
        status: 'accepted',
        requestId: request.id,
        roomId,
        targetRole: request.target_role,
        difficulty: request.difficulty,
        message: 'Interview request accepted! Proceeding to the Live Video Room.',
      };
    });
  }

  /**
   * Handle offer timeout (called by sweep or timer).
   */
  async handleOfferTimeout(assignmentId) {
    const assignment = await mysqlService.queryOne(
      "SELECT * FROM interview_assignments WHERE id = ? AND status = 'offered'",
      [assignmentId]
    );

    if (!assignment) return;

    await mysqlService.query(
      "UPDATE interview_assignments SET status = 'expired' WHERE id = ?",
      [assignmentId]
    );

    // Roll over to next eligible recruiter
    await this.dispatchNextOffer(assignment.request_id);
  }

  /**
   * Cancel an interview request by fresher.
   */
  async cancelInterviewRequest(fresherId, requestId) {
    return await mysqlService.transaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT * FROM interview_requests WHERE id = ? FOR UPDATE',
        [requestId]
      );

      if (rows.length === 0) throw ApiError.notFound('Request not found');
      const req = rows[0];

      if (req.fresher_id !== fresherId) {
        throw ApiError.forbidden('You can only cancel your own interview requests');
      }

      if (['completed', 'cancelled'].includes(req.status)) {
        throw ApiError.badRequest(`Request is already ${req.status}`);
      }

      await conn.execute(
        "UPDATE interview_requests SET status = 'cancelled' WHERE id = ?",
        [requestId]
      );

      // Cancel any active offers
      await conn.execute(
        "UPDATE interview_assignments SET status = 'cancelled' WHERE request_id = ? AND status = 'offered'",
        [requestId]
      );

      // If recruiter was already accepted, free them from BUSY
      if (req.assigned_recruiter_id) {
        await conn.execute(
          "UPDATE recruiter_availability SET status = 'ONLINE', active_session_id = NULL WHERE user_id = ? AND status = 'BUSY'",
          [req.assigned_recruiter_id]
        );
      }

      return { cancelled: true, message: 'Interview request cancelled successfully.' };
    });
  }

  /**
   * Get active incoming offer for a recruiter.
   */
  async getActiveOfferForRecruiter(recruiterId) {
    const offer = await mysqlService.queryOne(
      `SELECT ia.id AS assignment_id, ia.request_id, ia.rank_score, ia.expires_at, ia.created_at,
              ir.target_role, ir.difficulty, ir.skills_required, ir.notes,
              up.first_name AS candidate_name, up.avatar_url AS candidate_avatar,
              TIMESTAMPDIFF(SECOND, CURRENT_TIMESTAMP, ia.expires_at) AS seconds_remaining
       FROM interview_assignments ia
       JOIN interview_requests ir ON ia.request_id = ir.id
       JOIN users u ON ir.fresher_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ia.recruiter_id = ?
       AND ia.status = 'offered'
       AND ia.expires_at > CURRENT_TIMESTAMP
       ORDER BY ia.created_at DESC LIMIT 1`,
      [recruiterId]
    );

    if (!offer) return null;

    let skills = [];
    try {
      skills = typeof offer.skills_required === 'string'
        ? JSON.parse(offer.skills_required)
        : (offer.skills_required || []);
    } catch {
      skills = [];
    }

    return {
      assignmentId: offer.assignment_id,
      requestId: offer.request_id,
      targetRole: offer.target_role,
      difficulty: offer.difficulty,
      skillsRequired: skills,
      notes: offer.notes,
      candidateName: offer.candidate_name || 'Aspiring Candidate',
      candidateAvatar: offer.candidate_avatar,
      secondsRemaining: Math.max(0, offer.seconds_remaining || 0),
      expiresAt: offer.expires_at,
    };
  }

  /**
   * Get request status for fresher polling or websocket updates.
   */
  async getRequestStatus(fresherId, requestId) {
    const request = await mysqlService.queryOne(
      `SELECT ir.*,
              rp.company_name AS recruiter_company,
              rp.job_title AS recruiter_title,
              rp.rating AS recruiter_rating,
              up.first_name AS recruiter_first_name,
              up.last_name AS recruiter_last_name,
              up.avatar_url AS recruiter_avatar
       FROM interview_requests ir
       LEFT JOIN recruiter_profiles rp ON ir.assigned_recruiter_id = rp.user_id
       LEFT JOIN user_profiles up ON ir.assigned_recruiter_id = up.user_id
       WHERE ir.id = ?`,
      [requestId]
    );

    if (!request) throw ApiError.notFound('Interview request not found');
    if (request.fresher_id !== fresherId) throw ApiError.forbidden('Access denied');

    return {
      requestId: request.id,
      status: request.status,
      targetRole: request.target_role,
      difficulty: request.difficulty,
      roomId: request.room_id,
      recruiter: request.assigned_recruiter_id
        ? {
            id: request.assigned_recruiter_id,
            name: `${request.recruiter_first_name || ''} ${request.recruiter_last_name || ''}`.trim() || 'Verified Recruiter',
            company: request.recruiter_company,
            title: request.recruiter_title,
            rating: request.recruiter_rating,
            avatar: request.recruiter_avatar,
          }
        : null,
      createdAt: request.created_at,
      updatedAt: request.updated_at,
    };
  }

  /**
   * Get all recent/active interview requests for a fresher.
   */
  async getMyRequests(fresherId) {
    const rows = await mysqlService.query(
      `SELECT ir.*,
              rp.company_name AS recruiter_company,
              rp.job_title AS recruiter_title,
              rp.rating AS recruiter_rating,
              up.first_name AS recruiter_first_name,
              up.last_name AS recruiter_last_name,
              up.avatar_url AS recruiter_avatar
       FROM interview_requests ir
       LEFT JOIN recruiter_profiles rp ON ir.assigned_recruiter_id = rp.user_id
       LEFT JOIN user_profiles up ON ir.assigned_recruiter_id = up.user_id
       WHERE ir.fresher_id = ?
       ORDER BY ir.created_at DESC
       LIMIT 10`,
      [fresherId]
    );

    return rows.map((request) => ({
      requestId: request.id,
      status: request.status,
      targetRole: request.target_role,
      difficulty: request.difficulty,
      roomId: request.room_id,
      expiresAt: request.expires_at,
      recruiter: request.assigned_recruiter_id
        ? {
            id: request.assigned_recruiter_id,
            name: `${request.recruiter_first_name || ''} ${request.recruiter_last_name || ''}`.trim() || 'Verified Recruiter',
            company: request.recruiter_company,
            title: request.recruiter_title,
            rating: request.recruiter_rating,
            avatar: request.recruiter_avatar,
          }
        : null,
      createdAt: request.created_at,
      updatedAt: request.updated_at,
    }));
  }
}

module.exports = new MatchingService();
