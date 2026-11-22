const crypto = require('crypto');
const mongoose = require('mongoose');
const Interview = require('../models/Interview');
const Report = require('../models/Report');
const User = require('../models/User');
const mysqlService = require('./mysql.service');
const auditSecurityService = require('./auditSecurity.service');
const dualEvaluationSynthesisService = require('./dualEvaluationSynthesis.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Review Queue Service — Phase 6.5
 * Handles administrative review queue retrieval, session detail inspection,
 * dispute/adversarial resolution workflows, and immutable MySQL audit logging.
 */
class ReviewQueueService {
  /**
   * Retrieves paginated review queue items with filter, search, and status.
   *
   * @param {object} options
   * @param {'pending'|'resolved'|'all'} options.status
   * @param {'all'|'adversarial'|'confidence'|'divergence'|'dispute'} options.filter
   * @param {string} options.search
   * @param {number} options.page
   * @param {number} options.limit
   */
  async getReviewQueue({ status = 'pending', filter = 'all', search = '', page = 1, limit = 20 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    // 1. Build MongoDB query for Interview collection
    const query = {};

    if (status === 'pending') {
      query.$or = [
        {
          requiresHumanReview: true,
          $or: [
            { 'auditResolution.isResolved': false },
            { auditResolution: { $exists: false } },
            { 'auditResolution.isResolved': null },
          ],
        },
      ];
    } else if (status === 'resolved') {
      query['auditResolution.isResolved'] = true;
    } else {
      // 'all'
      query.$or = [
        { requiresHumanReview: true },
        { 'auditResolution.isResolved': true },
      ];
    }

    // Keyword filter on reviewReason or category/role
    if (filter === 'adversarial') {
      query.reviewReason = { $regex: /adversarial|injection|cheat/i };
    } else if (filter === 'confidence') {
      query.reviewReason = { $regex: /confidence/i };
    } else if (filter === 'divergence') {
      query.reviewReason = { $regex: /divergence/i };
    }

    // Text search on category or role
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { category: searchRegex },
        { role: searchRegex },
      ];
    }

    const total = await Interview.countDocuments(query);
    const interviews = await Interview.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // 2. Enrich items with Report data and candidate profile
    const items = await Promise.all(
      interviews.map(async (interview) => {
        const report = await Report.findOne({ interviewId: interview._id }).lean();

        // Candidate user information
        let candidateName = 'Candidate';
        let candidateEmail = '';
        if (interview.userId) {
          const userDoc = await User.findById(interview.userId).select('name email').lean();
          if (userDoc) {
            candidateName = userDoc.name || 'Candidate';
            candidateEmail = userDoc.email || '';
          } else {
            const mysqlUser = await mysqlService.queryOne(
              `SELECT u.email, p.first_name, p.last_name
               FROM users u
               LEFT JOIN user_profiles p ON u.id = p.user_id
               WHERE u.id = ? OR u.mongo_user_id = ?`,
              [interview.userId.toString(), interview.userId.toString()]
            );
            if (mysqlUser) {
              candidateEmail = mysqlUser.email || '';
              candidateName = `${mysqlUser.first_name || ''} ${mysqlUser.last_name || ''}`.trim() || 'Candidate';
            }
          }
        }

        // Determine flag type
        const combinedReason = `${interview.reviewReason || ''} ${report?.reviewReason || ''}`;
        let flagType = 'MANUAL_OR_DISPUTE';
        if (/adversarial|injection|cheat/i.test(combinedReason)) {
          flagType = 'ADVERSARIAL';
        } else if (/confidence/i.test(combinedReason)) {
          flagType = 'LOW_CONFIDENCE';
        } else if (/divergence/i.test(combinedReason) || report?.dualScorecard?.overallComparison?.agreementLevel === 'DIVERGENT') {
          flagType = 'SCORE_DIVERGENCE';
        } else if (/factual/i.test(combinedReason)) {
          flagType = 'FACTUAL_ERROR';
        }

        const isResolved = Boolean(interview.auditResolution?.isResolved || report?.auditResolution?.isResolved);

        return {
          interviewId: interview._id.toString(),
          candidate: {
            id: interview.userId ? interview.userId.toString() : null,
            name: candidateName,
            email: candidateEmail,
          },
          category: interview.category,
          role: interview.role,
          careerTrack: interview.careerTrack || 'UNSPECIFIED',
          experienceLevel: interview.experienceLevel || 'UNSPECIFIED',
          status: interview.status,
          overallScore: report?.overallScore ?? report?.scores?.overall ?? interview.overallScore ?? null,
          flagType,
          flagReason: interview.reviewReason || report?.reviewReason || 'Flagged for reviewer audit',
          requiresHumanReview: interview.requiresHumanReview ?? false,
          isResolved,
          auditResolution: report?.auditResolution || interview.auditResolution || null,
          hasDualEvaluation: Boolean(report?.dualScorecard?.hasDualEvaluation),
          dualAgreementLevel: report?.dualScorecard?.overallComparison?.agreementLevel || null,
          dualVariance: report?.dualScorecard?.overallComparison?.variance ?? null,
          createdAt: interview.createdAt,
          completedAt: interview.completedAt,
        };
      })
    );

    return {
      queue: items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  /**
   * Retrieves summary statistics for the Review Queue.
   */
  async getReviewQueueStats() {
    const [pendingCount, resolvedCount, divergentCount] = await Promise.all([
      Interview.countDocuments({
        requiresHumanReview: true,
        $or: [
          { 'auditResolution.isResolved': false },
          { auditResolution: { $exists: false } },
          { 'auditResolution.isResolved': null },
        ],
      }),
      Interview.countDocuments({ 'auditResolution.isResolved': true }),
      Report.countDocuments({
        'dualScorecard.hasDualEvaluation': true,
        'dualScorecard.overallComparison.agreementLevel': 'DIVERGENT',
      }),
    ]);

    // Breakdown from MySQL evaluation_audit_logs
    let adversarialCount = 0;
    let overrideCount = 0;
    let dismissedCount = 0;
    let reEvaluatedCount = 0;

    try {
      const rows = await mysqlService.query(`
        SELECT action, COUNT(*) as cnt
        FROM evaluation_audit_logs
        GROUP BY action
      `);
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const c = parseInt(row.cnt, 10) || 0;
          if (row.action === 'CONFIRM_ADVERSARIAL') adversarialCount = c;
          else if (row.action === 'OVERRIDE_SCORE') overrideCount = c;
          else if (row.action === 'DISMISS_FLAG') dismissedCount = c;
          else if (row.action === 'RE_EVALUATE') reEvaluatedCount = c;
        }
      }
    } catch (err) {
      logger.warn(`Could not query evaluation_audit_logs for stats: ${err.message}`);
    }

    return {
      pendingCount,
      resolvedCount,
      divergentCount,
      adversarialCount,
      overrideCount,
      dismissedCount,
      reEvaluatedCount,
      totalFlagged: pendingCount + resolvedCount,
    };
  }

  /**
   * Retrieves detailed information on a single interview session for reviewer inspection.
   *
   * @param {string} interviewId
   */
  async getReviewSessionDetails(interviewId) {
    if (!interviewId) throw ApiError.badRequest('interviewId is required');

    let interview = null;
    if (mongoose.isValidObjectId(interviewId)) {
      interview = await Interview.findById(interviewId).lean();
    }
    if (!interview) {
      interview = await Interview.findOne({ _id: interviewId }).lean();
    }
    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    const report = await Report.findOne({ interviewId: interview._id }).lean();

    // Candidate details
    let candidate = { id: interview.userId?.toString(), name: 'Candidate', email: '' };
    if (interview.userId) {
      const userDoc = await User.findById(interview.userId).select('name email avatar').lean();
      if (userDoc) {
        candidate.name = userDoc.name || 'Candidate';
        candidate.email = userDoc.email || '';
      } else {
        const mysqlUser = await mysqlService.queryOne(
          `SELECT u.email, p.first_name, p.last_name
           FROM users u
           LEFT JOIN user_profiles p ON u.id = p.user_id
           WHERE u.id = ? OR u.mongo_user_id = ?`,
          [interview.userId.toString(), interview.userId.toString()]
        );
        if (mysqlUser) {
          candidate.email = mysqlUser.email || '';
          candidate.name = `${mysqlUser.first_name || ''} ${mysqlUser.last_name || ''}`.trim() || 'Candidate';
        }
      }
    }

    // Historical audit logs from MySQL
    let auditLogs = [];
    try {
      auditLogs = await mysqlService.query(
        `SELECT l.id, l.audit_event_id, l.idempotency_key, l.interview_id, l.question_number, l.resolution_version,
                l.reviewer_id, l.reviewer_email, l.reviewer_name, l.reviewer_role, l.reviewer_ip,
                l.action, l.previous_score, l.original_score, l.adjusted_score, l.effective_score, l.score_delta,
                l.reason_code, l.reviewer_notes, l.created_at,
                u.email as current_reviewer_email, p.first_name, p.last_name
         FROM evaluation_audit_logs l
         LEFT JOIN users u ON l.reviewer_id = u.id
         LEFT JOIN user_profiles p ON u.id = p.user_id
         WHERE l.interview_id = ?
         ORDER BY l.resolution_version DESC, l.created_at DESC`,
        [interview._id.toString()]
      );
    } catch (err) {
      logger.warn(`Failed to retrieve audit logs for interview ${interview._id}: ${err.message}`);
    }

    // Extract flagged questions from questionSummaries or questions
    const qList = (report?.questionSummaries && report.questionSummaries.length > 0)
      ? report.questionSummaries
      : (report?.questions || []);

    const flaggedQuestions = qList.filter(
      (q) => q.requiresHumanReview || (q.evaluationLimitations && q.evaluationLimitations.length > 0)
    );

    // Phase 6.5.3 Self-Healing: Deep content-based audit reconciliation
    const mongoHistory = report?.auditResolutionHistory || [];
    const needsDeepReconciliation = auditLogs.length > 0 && (
      auditLogs.length !== mongoHistory.length ||
      auditLogs.some((l) => {
        const match = mongoHistory.find((h) => h.auditEventId === l.audit_event_id);
        if (!match) return true;
        return match.resolutionVersion !== l.resolution_version ||
               match.actionTaken !== l.action ||
               Number(match.adjustedScore) !== Number(l.adjusted_score) ||
               Number(match.effectiveScore) !== Number(l.effective_score);
      })
    );

    if (needsDeepReconciliation) {
      try {
        await this.reconcileAuditTrail(interview._id.toString());
      } catch (recErr) {
        logger.warn(`[ReviewQueue] Self-healing deep reconciliation failed on read: ${recErr.message}`);
      }
    }

    return {
      interview,
      report,
      candidate,
      auditLogs: auditLogs || [],
      flaggedQuestions,
      dualScorecard: report?.dualScorecard || null,
      auditResolution: report?.auditResolution || interview.auditResolution || null,
    };
  }

  /**
   * Resolves a flagged interview session or question.
   * Persists an immutable, append-only record to MySQL evaluation_audit_logs and updates MongoDB models.
   * Includes distributed lock acquisition, idempotency deduplication, question baseline isolation,
   * and duplicate-version collision rejection (409 Conflict).
   *
   * @param {string} interviewId
   * @param {object} resolutionData
   * @param {string} resolutionData.action 'CONFIRM_ADVERSARIAL' | 'OVERRIDE_SCORE' | 'DISMISS_FLAG' | 'RE_EVALUATE'
   * @param {string} resolutionData.reasonCode
   * @param {string} resolutionData.reviewerNotes
   * @param {number} [resolutionData.adjustedScore]
   * @param {number} [resolutionData.questionNumber]
   * @param {object} adminUser The authenticated admin user
   * @param {object} [requestContext={}] Context such as IP address
   */
  async resolveReviewSession(interviewId, resolutionData, adminUser, requestContext = {}) {
    if (!interviewId) throw ApiError.badRequest('interviewId is required');

    const { action, reasonCode, reviewerNotes, adjustedScore, questionNumber } = resolutionData;

    // 1. Validation
    const validActions = ['CONFIRM_ADVERSARIAL', 'OVERRIDE_SCORE', 'DISMISS_FLAG', 'RE_EVALUATE'];
    if (!action || !validActions.includes(action)) {
      throw ApiError.badRequest(
        `Invalid action: "${action}". Must be one of: ${validActions.join(', ')}`
      );
    }

    if (!reasonCode || typeof reasonCode !== 'string' || reasonCode.trim().length < 3) {
      throw ApiError.badRequest('reasonCode is mandatory (minimum 3 characters)');
    }

    if (!reviewerNotes || typeof reviewerNotes !== 'string' || reviewerNotes.trim().length < 10) {
      throw ApiError.badRequest('reviewerNotes is mandatory (minimum 10 characters detailing rationale)');
    }

    let parsedAdjustedScore = null;
    if (action === 'OVERRIDE_SCORE') {
      if (adjustedScore === undefined || adjustedScore === null || isNaN(Number(adjustedScore))) {
        throw ApiError.badRequest('adjustedScore is required and must be numeric for OVERRIDE_SCORE action');
      }
      parsedAdjustedScore = Number(parseFloat(adjustedScore).toFixed(1));
      if (parsedAdjustedScore < 0 || parsedAdjustedScore > 10) {
        throw ApiError.badRequest('adjustedScore must be between 0.0 and 10.0');
      }
    }

    // 2. Fetch Interview and Report
    let interview = null;
    if (mongoose.isValidObjectId(interviewId)) {
      interview = await Interview.findById(interviewId);
    }
    if (!interview) {
      interview = await Interview.findOne({ _id: interviewId });
    }
    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    let report = await Report.findOne({ interviewId: interview._id });
    if (!report) {
      // If report is not yet created, create a minimal container
      report = new Report({
        interviewId: interview._id,
        userId: interview.userId,
        overallScore: interview.overallScore || 0,
        questions: [],
        requiresHumanReview: interview.requiresHumanReview,
        reviewReason: interview.reviewReason,
      });
    }

    // 3. Resolve reviewer identity snapshot (immutable preservation)
    let reviewerId = adminUser.id || adminUser.uuid || adminUser._id?.toString() || null;
    let reviewerEmail = adminUser.email || '';
    let reviewerName = adminUser.name || '';
    let reviewerRole = adminUser.role || 'ADMIN';
    const reviewerIp = requestContext.ip || null;

    if (reviewerId) {
      const mysqlUser = await mysqlService.queryOne(
        `SELECT u.id, u.email, p.first_name, p.last_name
         FROM users u
         LEFT JOIN user_profiles p ON u.id = p.user_id
         WHERE u.id = ?`,
        [reviewerId]
      );
      if (mysqlUser) {
        reviewerId = mysqlUser.id;
        if (!reviewerEmail) reviewerEmail = mysqlUser.email;
        if (!reviewerName && (mysqlUser.first_name || mysqlUser.last_name)) {
          reviewerName = `${mysqlUser.first_name || ''} ${mysqlUser.last_name || ''}`.trim();
        }
      } else if (adminUser.email) {
        const byEmail = await mysqlService.queryOne(
          `SELECT u.id, u.email, p.first_name, p.last_name
           FROM users u
           LEFT JOIN user_profiles p ON u.id = p.user_id
           WHERE u.email = ?`,
          [adminUser.email]
        );
        if (byEmail) {
          reviewerId = byEmail.id;
          if (!reviewerEmail) reviewerEmail = byEmail.email;
          if (!reviewerName && (byEmail.first_name || byEmail.last_name)) {
            reviewerName = `${byEmail.first_name || ''} ${byEmail.last_name || ''}`.trim();
          }
        }
      }
    }
    if (!reviewerEmail) reviewerEmail = 'admin@maviai.local';
    if (!reviewerName) reviewerName = 'Administrator';

    const qNum = questionNumber ? parseInt(questionNumber, 10) : null;

    // 4. Derive or validate persistent MySQL-backed idempotency key
    const idempotencyKey =
      resolutionData.idempotencyKey ||
      requestContext.idempotencyKey ||
      auditSecurityService.generateDeterministicIdempotencyKey({
        interviewId: interview._id.toString(),
        reviewerId,
        reviewerEmail,
        action,
        reasonCode,
        questionNumber: qNum,
        adjustedScore: parsedAdjustedScore,
        reviewerNotes,
      });

    // Helper to format duplicate return payload
    const formatDuplicateResult = (rec) => {
      logger.info(
        `[ReviewQueue] Returning idempotent cached resolution for interview ${interview._id} (Event: ${rec.audit_event_id}, Key: ${rec.idempotency_key})`
      );
      return {
        success: true,
        auditLogId: rec.id,
        auditEventId: rec.audit_event_id,
        idempotencyKey: rec.idempotency_key || idempotencyKey,
        resolutionVersion: rec.resolution_version,
        interviewId: rec.interview_id || interview._id.toString(),
        action: rec.action,
        previousScore: rec.previous_score !== null ? Number(rec.previous_score) : null,
        originalScore: rec.original_score !== null ? Number(rec.original_score) : null,
        adjustedScore: rec.adjusted_score !== null ? Number(rec.adjusted_score) : null,
        effectiveScore: rec.effective_score !== null ? Number(rec.effective_score) : null,
        scoreDelta: rec.score_delta !== null ? Number(rec.score_delta) : null,
        isDuplicate: true,
        reviewer: {
          id: rec.reviewer_id,
          email: rec.reviewer_email,
          name: rec.reviewer_name,
          role: rec.reviewer_role,
        },
        auditResolution: report?.auditResolution || interview?.auditResolution,
      };
    };

    // 5. Distributed Lock Acquisition per Interview on a Dedicated Single Connection
    const lockKey = `audit_res_${interview._id.toString()}`;
    const connection = await mysqlService.getConnection();
    let lockAcquired = false;

    try {
      // Step A: Acquire lock on this exact connection
      const [lockRows] = await connection.query('SELECT GET_LOCK(?, 10) as acquired', [lockKey]);
      if (!lockRows || lockRows[0]?.acquired !== 1) {
        throw ApiError.conflict('CONCURRENT_AUDIT_RESOLUTION: Unable to acquire audit resolution lock for this session. Please retry.');
      }
      lockAcquired = true;

      // Step B: Check persistent idempotency key on this exact connection
      const [existingByKey] = await connection.query(
        'SELECT * FROM evaluation_audit_logs WHERE idempotency_key = ? LIMIT 1',
        [idempotencyKey]
      );
      if (existingByKey && existingByKey.length > 0) {
        return formatDuplicateResult(existingByKey[0]);
      }

      // Step C: Determine previousScore (immediate preceding score before this resolution)
      let previousScore = null;
      const allQuestions = (report.questionSummaries && report.questionSummaries.length > 0)
        ? report.questionSummaries
        : (report.questions || []);

      if (qNum && Array.isArray(allQuestions)) {
        const targetedQ = allQuestions.find((q) => q.questionNumber === qNum);
        if (targetedQ) {
          previousScore = targetedQ.score;
        }
      }
      if (previousScore === null || previousScore === undefined) {
        previousScore = report.overallScore ?? report.scores?.overall ?? interview.overallScore ?? null;
      }
      if (previousScore !== null && !isNaN(previousScore)) {
        previousScore = Number(parseFloat(previousScore).toFixed(1));
      }

      // Step D: Determine resolutionVersion on this exact connection
      const [maxVerRows] = await connection.query(
        'SELECT COALESCE(MAX(resolution_version), 0) as max_v FROM evaluation_audit_logs WHERE interview_id = ?',
        [interview._id.toString()]
      );
      const resolutionVersion = parseInt(maxVerRows[0]?.max_v || 0, 10) + 1;

      // Step E: Determine originalScore on this exact connection with per-question / session baseline isolation
      let originalScore = null;
      if (qNum) {
        const [firstQRows] = await connection.query(
          `SELECT original_score FROM evaluation_audit_logs
           WHERE interview_id = ? AND question_number = ?
           ORDER BY resolution_version ASC LIMIT 1`,
          [interview._id.toString(), qNum]
        );
        if (firstQRows && firstQRows.length > 0 && firstQRows[0].original_score !== null && !isNaN(firstQRows[0].original_score)) {
          originalScore = Number(parseFloat(firstQRows[0].original_score).toFixed(1));
        } else {
          originalScore = previousScore !== null ? previousScore : null;
        }
      } else {
        const [firstSessionRows] = await connection.query(
          `SELECT original_score FROM evaluation_audit_logs
           WHERE interview_id = ? AND question_number IS NULL
           ORDER BY resolution_version ASC LIMIT 1`,
          [interview._id.toString()]
        );
        if (firstSessionRows && firstSessionRows.length > 0 && firstSessionRows[0].original_score !== null && !isNaN(firstSessionRows[0].original_score)) {
          originalScore = Number(parseFloat(firstSessionRows[0].original_score).toFixed(1));
        } else {
          originalScore = previousScore !== null ? previousScore : null;
        }
      }

      // Step F: Compute explicit effectiveScore and scoreDelta semantics
      let effectiveScore = null;
      let scoreDelta = null;

      if (action === 'OVERRIDE_SCORE') {
        effectiveScore = parsedAdjustedScore;
        if (previousScore !== null) {
          scoreDelta = Number((parsedAdjustedScore - previousScore).toFixed(1));
        }
      } else if (action === 'CONFIRM_ADVERSARIAL') {
        effectiveScore = 0.0;
        if (previousScore !== null) {
          scoreDelta = Number((0.0 - previousScore).toFixed(1));
        }
      } else if (action === 'DISMISS_FLAG') {
        effectiveScore = previousScore;
        scoreDelta = 0.0;
      } else if (action === 'RE_EVALUATE') {
        effectiveScore = null;
        scoreDelta = null;
      }

      // Step G: Generate event and log identifiers
      const auditLogId = crypto.randomUUID();
      const auditEventId = crypto.randomUUID();

      // Step H: Insert immutable audit log record on this exact connection
      try {
        await connection.query(
          `INSERT INTO evaluation_audit_logs
            (id, audit_event_id, idempotency_key, interview_id, question_number, resolution_version,
             reviewer_id, reviewer_email, reviewer_name, reviewer_role, reviewer_ip,
             action, previous_score, original_score, adjusted_score, effective_score, score_delta,
             reason_code, reviewer_notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            auditLogId,
            auditEventId,
            idempotencyKey,
            interview._id.toString(),
            qNum || null,
            resolutionVersion,
            reviewerId,
            reviewerEmail,
            reviewerName,
            reviewerRole,
            reviewerIp,
            action,
            previousScore,
            originalScore,
            parsedAdjustedScore,
            effectiveScore,
            scoreDelta,
            reasonCode.trim().toUpperCase(),
            reviewerNotes.trim(),
          ]
        );
      } catch (insertErr) {
        if (/Duplicate entry.*uq_audit_idempotency_key/i.test(insertErr.message)) {
          const [dupRows] = await connection.query(
            'SELECT * FROM evaluation_audit_logs WHERE idempotency_key = ? LIMIT 1',
            [idempotencyKey]
          );
          if (dupRows && dupRows.length > 0) {
            return formatDuplicateResult(dupRows[0]);
          }
        }
        if (/Duplicate entry.*uq_audit_interview_version/i.test(insertErr.message)) {
          throw ApiError.conflict(
            'CONCURRENT_AUDIT_RESOLUTION: A concurrent reviewer resolution was committed for this session. Please reload to review the latest state.'
          );
        }
        throw insertErr;
      }

      logger.info(
        `[ReviewQueue] Recorded immutable audit log ${auditLogId} (Event: ${auditEventId}, v${resolutionVersion}) on session ${interview._id} by reviewer ${reviewerEmail}: ${action}`
      );

      // Helper to update question in an array
      const updateTargetQuestion = (arr, newScore, resAction, notes) => {
        if (!Array.isArray(arr)) return;
        const qIdx = arr.findIndex((q) => q.questionNumber === qNum);
        if (qIdx !== -1) {
          arr[qIdx].score = newScore;
          arr[qIdx].requiresHumanReview = false;
          arr[qIdx].auditResolution = {
            isResolved: true,
            actionTaken: resAction,
            adjustedScore: newScore,
            resolutionNotes: notes,
          };
        }
      };

      // 12. Execute action state transitions
      if (action === 'OVERRIDE_SCORE') {
        if (qNum) {
          updateTargetQuestion(report.questionSummaries, parsedAdjustedScore, action, reviewerNotes.trim());
          updateTargetQuestion(report.questions, parsedAdjustedScore, action, reviewerNotes.trim());

          const activeList = (report.questionSummaries && report.questionSummaries.length > 0)
            ? report.questionSummaries
            : report.questions;
          if (Array.isArray(activeList) && activeList.length > 0) {
            const totalQ = activeList.reduce((sum, item) => sum + (item.score || 0), 0);
            const computed = Number((totalQ / activeList.length).toFixed(1));
            report.overallScore = computed;
            if (report.scores) report.scores.overall = computed;
            interview.overallScore = computed;
          }
        } else {
          report.overallScore = parsedAdjustedScore;
          if (report.scores) report.scores.overall = parsedAdjustedScore;
          interview.overallScore = parsedAdjustedScore;
        }

        // If dual scorecard exists, trigger re-synthesis
        if (report.dualScorecard && report.dualScorecard.hasDualEvaluation && report.humanEvaluationId) {
          try {
            await dualEvaluationSynthesisService.linkAndSynthesize(
              report.interviewId.toString(),
              report.humanEvaluationId
            );
            logger.info(`[ReviewQueue] Automatically re-synthesized dual scorecard after score override`);
          } catch (synthErr) {
            logger.warn(`[ReviewQueue] Dual re-synthesis error: ${synthErr.message}`);
          }
        }
      } else if (action === 'CONFIRM_ADVERSARIAL') {
        report.isAdversarialConfirmed = true;
        if (qNum) {
          updateTargetQuestion(report.questionSummaries, 0, action, reviewerNotes.trim());
          updateTargetQuestion(report.questions, 0, action, reviewerNotes.trim());
          const activeList = (report.questionSummaries && report.questionSummaries.length > 0)
            ? report.questionSummaries
            : report.questions;
          if (Array.isArray(activeList) && activeList.length > 0) {
            const totalQ = activeList.reduce((sum, item) => sum + (item.score || 0), 0);
            const computed = Number((totalQ / activeList.length).toFixed(1));
            report.overallScore = computed;
            if (report.scores) report.scores.overall = computed;
            interview.overallScore = computed;
          }
        } else {
          report.overallScore = 0;
          if (report.scores) report.scores.overall = 0;
          interview.overallScore = 0;
        }
      } else if (action === 'DISMISS_FLAG') {
        report.requiresHumanReview = false;
        interview.requiresHumanReview = false;
        if (qNum) {
          if (Array.isArray(report.questionSummaries)) {
            const t = report.questionSummaries.find((q) => q.questionNumber === qNum);
            if (t) t.requiresHumanReview = false;
          }
          if (Array.isArray(report.questions)) {
            const t = report.questions.find((q) => q.questionNumber === qNum);
            if (t) t.requiresHumanReview = false;
          }
        } else {
          if (Array.isArray(report.questionSummaries)) {
            report.questionSummaries.forEach((q) => { q.requiresHumanReview = false; });
          }
          if (Array.isArray(report.questions)) {
            report.questions.forEach((q) => { q.requiresHumanReview = false; });
          }
        }
      } else if (action === 'RE_EVALUATE') {
        report.evaluationStatus = 'pending_reevaluation';
      }

      // 13. Build resolution payload and history snapshot
      const resolutionPayload = {
        isResolved: true,
        resolvedBy: reviewerEmail || reviewerId,
        resolvedAt: new Date(),
        actionTaken: action,
        reasonCode: reasonCode.trim().toUpperCase(),
        resolutionNotes: reviewerNotes.trim(),
        previousScore,
        originalScore,
        adjustedScore: parsedAdjustedScore,
        effectiveScore,
        scoreDelta,
        idempotencyKey,
        resolutionVersion,
        auditEventId,
        auditLogId,
      };

      const historyEntry = {
        auditLogId,
        auditEventId,
        idempotencyKey,
        resolutionVersion,
        actionTaken: action,
        reasonCode: reasonCode.trim().toUpperCase(),
        resolutionNotes: reviewerNotes.trim(),
        previousScore,
        originalScore,
        adjustedScore: resolutionPayload.adjustedScore,
        effectiveScore,
        scoreDelta,
        reviewerId: reviewerId || null,
        reviewerEmail,
        reviewerName,
        reviewerRole,
        reviewerIp,
        questionNumber: qNum || null,
        resolvedAt: resolutionPayload.resolvedAt,
      };

      // Update Report & Interview in MongoDB (resilient to Mongo transient network delay)
      try {
        report.auditResolution = resolutionPayload;
        report.requiresHumanReview = false;
        if (!Array.isArray(report.auditResolutionHistory)) {
          report.auditResolutionHistory = [];
        }
        report.auditResolutionHistory.push(historyEntry);
        await report.save();

        interview.requiresHumanReview = false;
        interview.auditResolution = resolutionPayload;
        if (!Array.isArray(interview.auditResolutionHistory)) {
          interview.auditResolutionHistory = [];
        }
        interview.auditResolutionHistory.push(historyEntry);
        await interview.save();
      } catch (mongoWriteErr) {
        logger.error(
          `[ReviewQueue] Non-fatal MongoDB write delay during resolution for session ${interview._id}: ${mongoWriteErr.message}. Authoritative audit log committed to MySQL.`
        );
      }

      return {
        success: true,
        auditLogId,
        auditEventId,
        idempotencyKey,
        resolutionVersion,
        interviewId: interview._id.toString(),
        action,
        previousScore,
        originalScore,
        adjustedScore: resolutionPayload.adjustedScore,
        effectiveScore,
        scoreDelta,
        reviewer: {
          id: reviewerId,
          email: reviewerEmail,
          name: reviewerName,
          role: reviewerRole,
        },
        auditResolution: resolutionPayload,
      };
    } finally {
      if (lockAcquired) {
        try {
          await connection.query('SELECT RELEASE_LOCK(?)', [lockKey]);
        } catch (releaseErr) {
          logger.warn(`Failed to release audit lock ${lockKey}: ${releaseErr.message}`);
        }
      }
      connection.release();
    }
  }

  /**
   * Reconciles MongoDB audit history and status against authoritative MySQL audit records.
   * Restores MongoDB state in the event of partial network disconnection or node failover.
   *
   * @param {string} interviewId
   */
  async reconcileAuditTrail(interviewId) {
    if (!interviewId) throw ApiError.badRequest('interviewId is required');

    const logs = await this.getInterviewAuditLogs(interviewId);
    if (!logs || logs.length === 0) return { reconciled: false, count: 0 };

    const report = await Report.findOne({ interviewId });
    const interview = await Interview.findById(interviewId);

    if (!report && !interview) return { reconciled: false, count: 0 };

    // Format logs in chronological ascending order (v1, v2...)
    const chronologicalLogs = [...logs].reverse();
    const historyEntries = chronologicalLogs.map((l) => ({
      auditLogId: l.id,
      auditEventId: l.audit_event_id,
      idempotencyKey: l.idempotency_key || null,
      resolutionVersion: l.resolution_version,
      actionTaken: l.action,
      reasonCode: l.reason_code,
      resolutionNotes: l.reviewer_notes,
      previousScore: l.previous_score !== null ? Number(l.previous_score) : null,
      originalScore: l.original_score !== null ? Number(l.original_score) : null,
      adjustedScore: l.adjusted_score !== null ? Number(l.adjusted_score) : null,
      effectiveScore: l.effective_score !== null ? Number(l.effective_score) : null,
      scoreDelta: l.score_delta !== null ? Number(l.score_delta) : null,
      reviewerId: l.reviewer_id || null,
      reviewerEmail: l.reviewer_email || l.current_reviewer_email || '',
      reviewerName: l.reviewer_name || '',
      reviewerRole: l.reviewer_role || 'ADMIN',
      reviewerIp: l.reviewer_ip || null,
      questionNumber: l.question_number || null,
      resolvedAt: l.created_at,
    }));

    const latest = logs[0]; // Ordered by resolution_version DESC
    const latestPayload = {
      isResolved: true,
      resolvedBy: latest.reviewer_email || latest.reviewer_id,
      resolvedAt: latest.created_at,
      actionTaken: latest.action,
      reasonCode: latest.reason_code,
      resolutionNotes: latest.reviewer_notes,
      previousScore: latest.previous_score !== null ? Number(latest.previous_score) : null,
      originalScore: latest.original_score !== null ? Number(latest.original_score) : null,
      adjustedScore: latest.adjusted_score !== null ? Number(latest.adjusted_score) : null,
      effectiveScore: latest.effective_score !== null ? Number(latest.effective_score) : null,
      scoreDelta: latest.score_delta !== null ? Number(latest.score_delta) : null,
      idempotencyKey: latest.idempotency_key || null,
      resolutionVersion: latest.resolution_version,
      auditEventId: latest.audit_event_id,
      auditLogId: latest.id,
    };

    if (report) {
      report.auditResolution = latestPayload;
      report.auditResolutionHistory = historyEntries;
      report.requiresHumanReview = false;
      await report.save();
    }

    if (interview) {
      interview.auditResolution = latestPayload;
      interview.auditResolutionHistory = historyEntries;
      interview.requiresHumanReview = false;
      await interview.save();
    }

    logger.info(`[ReviewQueue] Deep reconciled ${historyEntries.length} audit history records for session ${interviewId}`);
    return { reconciled: true, count: historyEntries.length, latest: latestPayload };
  }

  /**
   * Retrieves audit logs for an interview session from MySQL.
   *
   * @param {string} interviewId
   */
  async getInterviewAuditLogs(interviewId) {
    if (!interviewId) throw ApiError.badRequest('interviewId is required');

    return await mysqlService.query(
      `SELECT l.id, l.audit_event_id, l.idempotency_key, l.interview_id, l.question_number, l.resolution_version,
              l.reviewer_id, l.reviewer_email, l.reviewer_name, l.reviewer_role, l.reviewer_ip,
              l.action, l.previous_score, l.original_score, l.adjusted_score, l.effective_score, l.score_delta,
              l.reason_code, l.reviewer_notes, l.created_at,
              u.email as current_reviewer_email, p.first_name, p.last_name
       FROM evaluation_audit_logs l
       LEFT JOIN users u ON l.reviewer_id = u.id
       LEFT JOIN user_profiles p ON u.id = p.user_id
       WHERE l.interview_id = ?
       ORDER BY l.resolution_version DESC, l.created_at DESC`,
      [interviewId.toString()]
    );
  }
}

module.exports = new ReviewQueueService();
