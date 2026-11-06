const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const MongoUser = require('../models/User');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

class EvaluationService {
  /**
   * Recruiter submits a structured post-interview rubric evaluation for candidate. (AC-REP-1)
   */
  async submitEvaluation(recruiterUserId, requestId, evaluationData) {
    const {
      technicalScore,
      communicationScore,
      problemSolvingScore,
      overallScore,
      recommendation = 'hire',
      strengths = [],
      growthAreas = [],
      actionableFeedback,
    } = evaluationData;

    if (!actionableFeedback || !actionableFeedback.trim()) {
      throw ApiError.badRequest('Actionable feedback is required for candidate evaluation');
    }

    // 1. Fetch and validate interview request
    const request = await mysqlService.queryOne(
      'SELECT id, fresher_id, assigned_recruiter_id, status, target_role FROM interview_requests WHERE id = ?',
      [requestId]
    );

    if (!request) {
      throw ApiError.notFound('Interview request not found');
    }

    if (request.assigned_recruiter_id !== recruiterUserId) {
      throw ApiError.forbidden('You are not the assigned recruiter for this interview request');
    }

    // Check if already evaluated
    const existing = await mysqlService.queryOne(
      'SELECT id FROM interview_evaluations WHERE request_id = ?',
      [requestId]
    );
    if (existing) {
      throw ApiError.conflict('An evaluation has already been submitted for this interview session');
    }

    // Validate numeric scores (0 to 10)
    const tScore = Math.max(0, Math.min(10, parseFloat(technicalScore) || 0));
    const cScore = Math.max(0, Math.min(10, parseFloat(communicationScore) || 0));
    const pScore = Math.max(0, Math.min(10, parseFloat(problemSolvingScore) || 0));
    const oScore = overallScore !== undefined
      ? Math.max(0, Math.min(10, parseFloat(overallScore) || 0))
      : Math.round(((tScore * 0.4) + (pScore * 0.3) + (cScore * 0.3)) * 10) / 10;

    const evalId = crypto.randomUUID();

    // 2. Insert into MySQL interview_evaluations
    await mysqlService.transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO interview_evaluations (
          id, request_id, recruiter_id, fresher_id,
          technical_score, communication_score, problem_solving_score, overall_score,
          recommendation, strengths, growth_areas, actionable_feedback
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          evalId,
          requestId,
          recruiterUserId,
          request.fresher_id,
          tScore,
          cScore,
          pScore,
          oScore,
          recommendation,
          JSON.stringify(Array.isArray(strengths) ? strengths : []),
          JSON.stringify(Array.isArray(growthAreas) ? growthAreas : []),
          actionableFeedback.trim(),
        ]
      );

      // Update interview_requests status to completed
      await conn.execute(
        "UPDATE interview_requests SET status = 'completed' WHERE id = ?",
        [requestId]
      );

      // Update recruiter total_interviews count
      await conn.execute(
        'UPDATE recruiter_profiles SET total_interviews = total_interviews + 1 WHERE user_id = ?',
        [recruiterUserId]
      );
    });

    logger.info(`Recruiter ${recruiterUserId} submitted evaluation for request ${requestId} (Score: ${oScore})`);

    // 3. Update candidate's PerformanceMetrics in MongoDB (AC-REP-3)
    try {
      await this._updateFresherMetrics(request.fresher_id, oScore, request.target_role, strengths, growthAreas);
    } catch (metricErr) {
      logger.warn(`Failed to update MongoDB PerformanceMetrics for fresher ${request.fresher_id}: ${metricErr.message}`);
    }

    // 4. Dispatch real-time notification to Fresher (Phase 10)
    try {
      const notificationService = require('./notification.service');
      await notificationService.createNotification({
        userId: request.fresher_id,
        type: 'evaluation_ready',
        title: 'Interview Evaluation Ready',
        message: `Your interviewer has submitted your evaluation report for "${request.target_role}". Overall Readiness: ${oScore}/10.`,
        link: `/reports/${requestId}`,
        metadata: {
          requestId,
          overallScore: oScore,
          recommendation,
        },
      });
    } catch (notifErr) {
      logger.warn(`Failed to notify fresher of evaluation: ${notifErr.message}`);
    }

    return this.getEvaluationReport(recruiterUserId, requestId);
  }

  /**
   * Fresher submits a rating & review for the recruiter. (AC-REP-2)
   */
  async submitRecruiterReview(fresherUserId, requestId, reviewData) {
    const {
      rating,
      punctualityRating = 5,
      helpfulnessRating = 5,
      feedbackQualityRating = 5,
      reviewText,
    } = reviewData;

    const parsedRating = parseInt(rating, 10);
    if (!parsedRating || parsedRating < 1 || parsedRating > 5) {
      throw ApiError.badRequest('Rating must be an integer between 1 and 5 stars');
    }

    // 1. Fetch and validate interview request
    const request = await mysqlService.queryOne(
      'SELECT id, fresher_id, assigned_recruiter_id, status FROM interview_requests WHERE id = ?',
      [requestId]
    );

    if (!request) {
      throw ApiError.notFound('Interview request not found');
    }

    if (request.fresher_id !== fresherUserId) {
      throw ApiError.forbidden('You are not authorized to rate this interview session');
    }

    if (!request.assigned_recruiter_id) {
      throw ApiError.badRequest('No recruiter was assigned to this request');
    }

    // Check if already reviewed
    const existing = await mysqlService.queryOne(
      'SELECT id FROM recruiter_reviews WHERE request_id = ?',
      [requestId]
    );
    if (existing) {
      throw ApiError.conflict('You have already submitted a review for this interview session');
    }

    const reviewId = crypto.randomUUID();
    const pRating = Math.max(1, Math.min(5, parseInt(punctualityRating, 10) || 5));
    const hRating = Math.max(1, Math.min(5, parseInt(helpfulnessRating, 10) || 5));
    const fRating = Math.max(1, Math.min(5, parseInt(feedbackQualityRating, 10) || 5));

    // 2. Insert into MySQL recruiter_reviews
    await mysqlService.query(
      `INSERT INTO recruiter_reviews (
        id, request_id, fresher_id, recruiter_id,
        rating, punctuality_rating, helpfulness_rating, feedback_quality_rating, review_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reviewId,
        requestId,
        fresherUserId,
        request.assigned_recruiter_id,
        parsedRating,
        pRating,
        hRating,
        fRating,
        reviewText ? reviewText.trim() : null,
      ]
    );

    logger.info(`Fresher ${fresherUserId} submitted ${parsedRating}-star review for recruiter ${request.assigned_recruiter_id}`);

    // 3. Dynamically re-calculate Recruiter's public rating (AC-REP-3)
    const stats = await mysqlService.queryOne(
      'SELECT AVG(rating) as avg_rating, COUNT(*) as review_count FROM recruiter_reviews WHERE recruiter_id = ?',
      [request.assigned_recruiter_id]
    );

    if (stats && stats.avg_rating !== null) {
      const newRating = Math.round(parseFloat(stats.avg_rating) * 100) / 100;
      await mysqlService.query(
        'UPDATE recruiter_profiles SET rating = ? WHERE user_id = ?',
        [newRating, request.assigned_recruiter_id]
      );
      logger.info(`Updated recruiter ${request.assigned_recruiter_id} public rating to ${newRating} (${stats.review_count} reviews)`);
    }

    // 4. Dispatch real-time notification to Recruiter (Phase 10)
    try {
      const notificationService = require('./notification.service');
      await notificationService.createNotification({
        userId: request.assigned_recruiter_id,
        type: 'evaluation_ready',
        title: 'New Candidate Review Received',
        message: `A candidate has submitted a ${parsedRating}-star review for your recent interview session.`,
        link: `/reports/${requestId}`,
        metadata: {
          requestId,
          rating: parsedRating,
        },
      });
    } catch (notifErr) {
      logger.warn(`Failed to notify recruiter of review: ${notifErr.message}`);
    }

    return {
      reviewId,
      rating: parsedRating,
      updatedRecruiterRating: stats ? Math.round(parseFloat(stats.avg_rating) * 100) / 100 : parsedRating,
    };
  }

  /**
   * Retrieves complete consolidated evaluation report for an interview request.
   */
  async getEvaluationReport(requestingUserId, requestId) {
    const request = await mysqlService.queryOne(
      `SELECT r.*,
              f.email AS fresher_email,
              fp.first_name AS fresher_first_name, fp.last_name AS fresher_last_name, fp.headline AS fresher_headline, fp.avatar_url AS fresher_avatar,
              rec.email AS recruiter_email,
              rp.company_name AS recruiter_company, rp.job_title AS recruiter_title, rp.rating AS recruiter_rating,
              rp_user.first_name AS recruiter_first_name, rp_user.last_name AS recruiter_last_name, rp_user.avatar_url AS recruiter_avatar
       FROM interview_requests r
       LEFT JOIN users f ON r.fresher_id = f.id
       LEFT JOIN user_profiles fp ON f.id = fp.user_id
       LEFT JOIN users rec ON r.assigned_recruiter_id = rec.id
       LEFT JOIN recruiter_profiles rp ON rec.id = rp.user_id
       LEFT JOIN user_profiles rp_user ON rec.id = rp_user.user_id
       WHERE r.id = ?`,
      [requestId]
    );

    if (!request) {
      throw ApiError.notFound('Interview request not found');
    }

    // Authorization: Fresher, Recruiter, or Admin
    const isFresher = request.fresher_id === requestingUserId;
    const isRecruiter = request.assigned_recruiter_id === requestingUserId;

    if (!isFresher && !isRecruiter) {
      // Check admin status
      const userRole = await mysqlService.queryOne(
        `SELECT r.name FROM roles r
         JOIN user_roles ur ON r.id = ur.role_id
         WHERE ur.user_id = ? AND r.name IN ('Admin', 'Super Admin')`,
        [requestingUserId]
      );
      if (!userRole) {
        throw ApiError.forbidden('You are not authorized to view this interview report');
      }
    }

    // Fetch recruiter evaluation
    const evaluation = await mysqlService.queryOne(
      'SELECT * FROM interview_evaluations WHERE request_id = ?',
      [requestId]
    );

    // Fetch fresher review
    const review = await mysqlService.queryOne(
      'SELECT * FROM recruiter_reviews WHERE request_id = ?',
      [requestId]
    );

    return {
      request: {
        id: request.id,
        targetRole: request.target_role,
        difficulty: request.difficulty,
        skillsRequired: typeof request.skills_required === 'string' ? JSON.parse(request.skills_required) : request.skills_required,
        status: request.status,
        roomId: request.room_id,
        createdAt: request.created_at,
        updatedAt: request.updated_at,
      },
      fresher: {
        id: request.fresher_id,
        name: [request.fresher_first_name, request.fresher_last_name].filter(Boolean).join(' ') || request.fresher_email,
        headline: request.fresher_headline,
        avatarUrl: request.fresher_avatar,
      },
      recruiter: request.assigned_recruiter_id ? {
        id: request.assigned_recruiter_id,
        name: [request.recruiter_first_name, request.recruiter_last_name].filter(Boolean).join(' ') || request.recruiter_email,
        company: request.recruiter_company,
        jobTitle: request.recruiter_title,
        rating: request.recruiter_rating,
        avatarUrl: request.recruiter_avatar,
      } : null,
      evaluation: evaluation ? {
        id: evaluation.id,
        technicalScore: parseFloat(evaluation.technical_score),
        communicationScore: parseFloat(evaluation.communication_score),
        problemSolvingScore: parseFloat(evaluation.problem_solving_score),
        overallScore: parseFloat(evaluation.overall_score),
        recommendation: evaluation.recommendation,
        strengths: typeof evaluation.strengths === 'string' ? JSON.parse(evaluation.strengths) : evaluation.strengths || [],
        growthAreas: typeof evaluation.growth_areas === 'string' ? JSON.parse(evaluation.growth_areas) : evaluation.growth_areas || [],
        actionableFeedback: evaluation.actionable_feedback,
        createdAt: evaluation.created_at,
      } : null,
      review: review ? {
        id: review.id,
        rating: review.rating,
        punctualityRating: review.punctuality_rating,
        helpfulnessRating: review.helpfulness_rating,
        feedbackQualityRating: review.feedback_quality_rating,
        reviewText: review.review_text,
        createdAt: review.created_at,
      } : null,
    };
  }

  /**
   * Lists interview evaluations for a candidate.
   */
  async listCandidateEvaluations(fresherUserId, { page = 1, limit = 10 }) {
    const offset = (page - 1) * limit;

    const rows = await mysqlService.query(
      `SELECT e.*,
              r.target_role, r.difficulty, r.room_id,
              rp.company_name AS recruiter_company, rp.job_title AS recruiter_title,
              u.email AS recruiter_email,
              up.first_name AS recruiter_first_name, up.last_name AS recruiter_last_name
       FROM interview_evaluations e
       JOIN interview_requests r ON e.request_id = r.id
       JOIN users u ON e.recruiter_id = u.id
       LEFT JOIN recruiter_profiles rp ON u.id = rp.user_id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE e.fresher_id = ?
       ORDER BY e.created_at DESC
       LIMIT ? OFFSET ?`,
      [fresherUserId, limit, offset]
    );

    const countRow = await mysqlService.queryOne(
      'SELECT COUNT(*) as total FROM interview_evaluations WHERE fresher_id = ?',
      [fresherUserId]
    );

    const total = countRow?.total || 0;

    return {
      evaluations: rows.map((row) => ({
        id: row.id,
        requestId: row.request_id,
        targetRole: row.target_role,
        difficulty: row.difficulty,
        technicalScore: parseFloat(row.technical_score),
        communicationScore: parseFloat(row.communication_score),
        problemSolvingScore: parseFloat(row.problem_solving_score),
        overallScore: parseFloat(row.overall_score),
        recommendation: row.recommendation,
        strengths: typeof row.strengths === 'string' ? JSON.parse(row.strengths) : row.strengths,
        growthAreas: typeof row.growth_areas === 'string' ? JSON.parse(row.growth_areas) : row.growth_areas,
        actionableFeedback: row.actionable_feedback,
        recruiter: {
          id: row.recruiter_id,
          name: [row.recruiter_first_name, row.recruiter_last_name].filter(Boolean).join(' ') || row.recruiter_email,
          company: row.recruiter_company,
          jobTitle: row.recruiter_title,
        },
        createdAt: row.created_at,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Helper: Updates PerformanceMetrics in MongoDB.
   */
  async _updateFresherMetrics(fresherUserId, score, category, strengths = [], growthAreas = []) {
    // 1. Resolve MongoDB User ID
    const userRow = await mysqlService.queryOne(
      'SELECT mongo_user_id, email FROM users WHERE id = ?',
      [fresherUserId]
    );

    let mongoUserId = userRow?.mongo_user_id;
    if (!mongoUserId) {
      const mUser = await MongoUser.findOne({ email: userRow?.email });
      if (mUser) mongoUserId = mUser._id;
    }

    if (!mongoUserId) return;

    let metrics = await PerformanceMetrics.findOne({ userId: mongoUserId });
    if (!metrics) {
      metrics = await PerformanceMetrics.create({ userId: mongoUserId });
    }

    const prevTotal = metrics.totalInterviews || 0;
    const newTotal = prevTotal + 1;
    const prevAvg = metrics.averageScore || 0;
    const newAvg = Math.round((((prevAvg * prevTotal) + score) / newTotal) * 10) / 10;

    metrics.totalInterviews = newTotal;
    metrics.averageScore = newAvg;
    metrics.highestScore = Math.max(metrics.highestScore || 0, score);
    metrics.lowestScore = prevTotal === 0 ? score : Math.min(metrics.lowestScore || 10, score);
    metrics.lastInterviewDate = new Date();

    // Push to recentScores
    metrics.recentScores.push({
      score,
      category: category || 'General',
      date: new Date(),
    });

    if (metrics.recentScores.length > 20) {
      metrics.recentScores = metrics.recentScores.slice(-20);
    }

    // Merge strengths and growth areas
    if (Array.isArray(strengths) && strengths.length > 0) {
      metrics.strengths = Array.from(new Set([...(metrics.strengths || []), ...strengths])).slice(0, 10);
    }
    if (Array.isArray(growthAreas) && growthAreas.length > 0) {
      metrics.weaknesses = Array.from(new Set([...(metrics.weaknesses || []), ...growthAreas])).slice(0, 10);
    }

    await metrics.save();
    logger.info(`Updated MongoDB PerformanceMetrics for user ${mongoUserId} (Total: ${newTotal}, Avg: ${newAvg})`);
  }
}

module.exports = new EvaluationService();

