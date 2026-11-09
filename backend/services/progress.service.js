const mongoose = require('mongoose');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const Interview = require('../models/Interview');
const HRSession = require('../models/HrSession');
const CodeSubmission = require('../models/CodeSubmission');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Progress Service — Analytics & Performance Tracking
 * Aggregates authentic practice records across MySQL and MongoDB Atlas:
 * - Technical AI Mock Interviews (MongoDB Interview)
 * - Behavioral HR Simulator (MongoDB HRSession)
 * - Coding Playground (MongoDB CodeSubmission)
 * - Live AI / Recruiter Interviews (MongoDB LiveInterviewSession & MySQL interview_requests)
 * - Official Evaluations (MySQL interview_evaluations)
 * - AI Resume ATS Health (MongoDB ResumeAnalysis)
 */
class ProgressService {
  /**
   * Helper: Resolve user identifiers across MySQL (UUID) and MongoDB (ObjectId/String).
   */
  async _resolveUserIds(userContextOrId) {
    let userUuid = null;
    let mongoId = null;

    if (typeof userContextOrId === 'object' && userContextOrId !== null) {
      userUuid = userContextOrId.id || userContextOrId.uuid;
      mongoId = userContextOrId.mongoId || userContextOrId._id;
    } else if (typeof userContextOrId === 'string') {
      if (userContextOrId.length === 36) {
        userUuid = userContextOrId;
      } else if (mongoose.Types.ObjectId.isValid(userContextOrId)) {
        mongoId = userContextOrId;
      }
    }

    // If only one is present, resolve the other from MySQL/Mongo
    if (userUuid && !mongoId) {
      try {
        const uRow = await mysqlService.queryOne('SELECT mongo_user_id FROM users WHERE id = ?', [userUuid]);
        if (uRow?.mongo_user_id) {
          mongoId = uRow.mongo_user_id;
        }
      } catch (e) {
        logger.warn(`Could not resolve mongoId for userUuid ${userUuid}: ${e.message}`);
      }
    } else if (mongoId && !userUuid) {
      try {
        const uRow = await mysqlService.queryOne('SELECT id FROM users WHERE mongo_user_id = ?', [String(mongoId)]);
        if (uRow?.id) {
          userUuid = uRow.id;
        }
      } catch (e) {
        logger.warn(`Could not resolve userUuid for mongoId ${mongoId}: ${e.message}`);
      }
    }

    return { userUuid: userUuid ? String(userUuid) : null, mongoId };
  }

  /**
   * Get the full, genuine dashboard data for a candidate.
   *
   * @param {object|string} userContext - req.user object or user identifier
   * @returns {object} Dashboard data containing overview, stats, resume, launchHub, categories
   */
  async getDashboard(userContext) {
    const { userUuid, mongoId } = await this._resolveUserIds(userContext);

    if (!userUuid && !mongoId) {
      throw ApiError.unauthorized('Candidate authentication context not found');
    }

    // 1. Fetch Technical AI Mock Interviews from MongoDB
    let technicalMocks = [];
    if (mongoId) {
      technicalMocks = await Interview.find({ userId: mongoId }).sort({ createdAt: -1 }).lean();
    }

    // 2. Fetch Behavioral HR Simulator Sessions from MongoDB
    const hrQuery = [];
    if (mongoId) hrQuery.push({ userId: mongoId });
    if (userUuid) hrQuery.push({ userId: userUuid });
    const hrSessions = hrQuery.length > 0
      ? await HRSession.find({ $or: hrQuery }).sort({ createdAt: -1 }).lean()
      : [];

    // 3. Fetch Live Interview Sessions from MongoDB
    let liveSessions = [];
    if (mongoId) {
      liveSessions = await LiveInterviewSession.find({ userId: mongoId }).sort({ createdAt: -1 }).lean();
    }

    // 4. Fetch Coding Playground Submissions from MongoDB
    const codeQuery = [];
    if (mongoId) codeQuery.push({ userId: mongoId });
    if (userUuid) codeQuery.push({ userUuid: userUuid });
    const codeSubmissions = codeQuery.length > 0
      ? await CodeSubmission.find({ $or: codeQuery }).sort({ createdAt: -1 }).lean()
      : [];

    // 5. Fetch MySQL Interview Requests & Evaluations
    let mysqlRequests = [];
    let mysqlEvaluations = [];
    let expertBookings = [];
    let expertEvaluations = [];
    if (userUuid) {
      try {
        mysqlRequests = await mysqlService.query(
          'SELECT * FROM interview_requests WHERE fresher_id = ? ORDER BY created_at DESC',
          [userUuid]
        );
        mysqlEvaluations = await mysqlService.query(
          'SELECT * FROM interview_evaluations WHERE fresher_id = ? ORDER BY created_at DESC',
          [userUuid]
        );
        expertBookings = await mysqlService.query(
          'SELECT * FROM interviewer_bookings WHERE candidate_id = ? ORDER BY created_at DESC',
          [userUuid]
        );
        expertEvaluations = await mysqlService.query(
          'SELECT * FROM interviewer_evaluations WHERE candidate_id = ? ORDER BY created_at DESC',
          [userUuid]
        );
      } catch (dbErr) {
        logger.warn(`Could not query MySQL interview data: ${dbErr.message}`);
      }
    }

    // 6. Fetch Latest Resume Analysis from MongoDB
    let latestResume = null;
    const resumeQuery = [];
    if (userUuid) resumeQuery.push({ userId: userUuid });
    if (mongoId) resumeQuery.push({ userId: String(mongoId) });
    if (resumeQuery.length > 0) {
      latestResume = await ResumeAnalysis.findOne({ $or: resumeQuery })
        .sort({ versionNumber: -1, createdAt: -1 })
        .lean();
    }

    // ─── 7. Compute Authentic Metrics ──────────────────────────────────

    // A. Completed AI Mocks Count
    const completedTechnicalMocks = technicalMocks.filter((m) => m.status === 'completed');
    const completedHrSessions = hrSessions.filter((s) => s.status === 'completed');
    const completedLiveSessions = liveSessions.filter((l) => l.status === 'completed');

    // MySQL completed requests that are not duplicate live sessions
    const liveRoomIds = new Set(liveSessions.map((l) => l.roomId).filter(Boolean));
    const completedMysqlRequests = mysqlRequests.filter(
      (r) => r.status === 'completed' && (!r.room_id || !liveRoomIds.has(r.room_id))
    );
    const completedExpertBookings = expertBookings.filter((b) => b.status === 'completed');

    const completedAiMocks =
      completedTechnicalMocks.length +
      completedHrSessions.length +
      completedLiveSessions.length +
      completedMysqlRequests.length +
      completedExpertBookings.length;

    // B. Authentic Average Score (normalized to 0–100 scale)
    const validScores = [];

    // Technical Mocks: overallScore is 0-10 -> normalize to 0-100
    for (const m of completedTechnicalMocks) {
      if (typeof m.overallScore === 'number' && m.overallScore >= 0) {
        validScores.push({ score: m.overallScore * 10, category: m.category || 'Technical', date: m.completedAt || m.createdAt });
      }
    }

    // HR Sessions: summary.overallScore is 0-100
    for (const h of completedHrSessions) {
      const score = h.summary?.overallScore;
      if (typeof score === 'number' && score >= 0) {
        validScores.push({ score, category: h.category || 'Behavioral HR', date: h.updatedAt || h.createdAt });
      }
    }

    // Live Sessions: evaluation.score is 0-10 -> normalize to 0-100
    for (const l of completedLiveSessions) {
      const score = l.evaluation?.score;
      if (typeof score === 'number' && score >= 0) {
        validScores.push({ score: score * 10, category: l.category || 'Live Recruiter', date: l.completedAt || l.createdAt });
      }
    }

    // MySQL Evaluations: overall_score is 0-10 -> normalize to 0-100
    for (const e of mysqlEvaluations) {
      const score = parseFloat(e.overall_score);
      if (!isNaN(score) && score >= 0) {
        validScores.push({ score: score * 10, category: 'Recruiter Evaluation', date: e.created_at });
      }
    }

    // Expert Interview Evaluations: overall_score is 0-10 -> normalize to 0-100
    for (const ee of expertEvaluations) {
      const score = parseFloat(ee.overall_score);
      if (!isNaN(score) && score >= 0) {
        validScores.push({ score: score * 10, category: 'Expert Interview', date: ee.created_at });
      }
    }

    let averageScore = null;
    let highestScore = 0;
    let lowestScore = 0;

    if (validScores.length > 0) {
      const sum = validScores.reduce((acc, item) => acc + item.score, 0);
      averageScore = Math.round((sum / validScores.length) * 10) / 10;
      highestScore = Math.round(Math.max(...validScores.map((s) => s.score)) * 10) / 10;
      lowestScore = Math.round(Math.min(...validScores.map((s) => s.score)) * 10) / 10;
    }

    // C. Practice Time (in seconds)
    let totalPracticeSeconds = 0;

    // Technical Mocks
    for (const m of technicalMocks) {
      if (m.duration && typeof m.duration === 'number') {
        totalPracticeSeconds += m.duration;
      } else if (m.completedAt && m.startedAt) {
        totalPracticeSeconds += Math.max(0, Math.round((new Date(m.completedAt) - new Date(m.startedAt)) / 1000));
      } else if (m.status === 'completed') {
        totalPracticeSeconds += 300; // conservative 5 mins estimate
      }
    }

    // HR Simulator Sessions
    for (const h of hrSessions) {
      if (h.duration && typeof h.duration === 'number') {
        totalPracticeSeconds += h.duration;
      } else if (Array.isArray(h.transcript) && h.transcript.length >= 2) {
        const firstTime = new Date(h.transcript[0].timestamp || h.createdAt).getTime();
        const lastTime = new Date(h.transcript[h.transcript.length - 1].timestamp || h.updatedAt).getTime();
        const diffSec = Math.round((lastTime - firstTime) / 1000);
        totalPracticeSeconds += diffSec > 10 && diffSec < 7200 ? diffSec : 300;
      } else if (h.status === 'completed') {
        totalPracticeSeconds += 300;
      }
    }

    // Live Sessions
    for (const l of liveSessions) {
      if (l.mediaMetadata?.duration && typeof l.mediaMetadata.duration === 'number') {
        totalPracticeSeconds += l.mediaMetadata.duration;
      } else if (l.completedAt && l.startedAt) {
        totalPracticeSeconds += Math.max(0, Math.round((new Date(l.completedAt) - new Date(l.startedAt)) / 1000));
      }
    }

    // Coding Playground Submissions
    for (const c of codeSubmissions) {
      if (c.execution?.elapsedMs) {
        totalPracticeSeconds += Math.round(c.execution.elapsedMs / 1000) + 120; // execution + 2m coding time
      } else {
        totalPracticeSeconds += 120;
      }
    }

    // Expert Interviews
    for (const eb of completedExpertBookings) {
      totalPracticeSeconds += (eb.duration_minutes || 45) * 60;
    }

    const practiceTimeMinutes = Math.round(totalPracticeSeconds / 60);
    const durationFormatted = this._formatDuration(totalPracticeSeconds);

    // D. Consecutive Practice Streak Days
    const activityDateStrings = new Set();

    const recordDate = (dateVal) => {
      if (!dateVal) return;
      try {
        const d = new Date(dateVal);
        if (!isNaN(d.getTime())) {
          activityDateStrings.add(d.toISOString().slice(0, 10));
        }
      } catch (e) {}
    };

    technicalMocks.forEach((m) => { recordDate(m.completedAt || m.createdAt); });
    hrSessions.forEach((h) => { recordDate(h.updatedAt || h.createdAt); });
    liveSessions.forEach((l) => { recordDate(l.completedAt || l.createdAt); });
    codeSubmissions.forEach((c) => { recordDate(c.createdAt); });
    mysqlRequests.forEach((r) => { recordDate(r.created_at); });
    expertBookings.forEach((eb) => { recordDate(eb.completed_at || eb.scheduled_date || eb.created_at); });
    if (latestResume) { recordDate(latestResume.updatedAt || latestResume.createdAt); }

    const practiceStreakDays = this._calculateStreak(activityDateStrings);

    // E. AI Interview Launch Hub Specific Data
    const latestTechnical = completedTechnicalMocks[0] || technicalMocks[0] || null;
    const latestHr = completedHrSessions[0] || hrSessions[0] || null;
    const latestCode = codeSubmissions[0] || null;

    const launchHub = {
      technical: {
        completedCount: completedTechnicalMocks.length,
        lastPracticeDate: latestTechnical ? (latestTechnical.completedAt || latestTechnical.createdAt) : null,
        latestScore: latestTechnical && typeof latestTechnical.overallScore === 'number'
          ? `${Math.round(latestTechnical.overallScore * 10)}%`
          : null,
      },
      behavioral: {
        completedCount: completedHrSessions.length,
        lastPracticeDate: latestHr ? (latestHr.updatedAt || latestHr.createdAt) : null,
        latestScore: latestHr && latestHr.summary?.overallScore
          ? `${latestHr.summary.overallScore}%`
          : null,
      },
      coding: {
        submissionCount: codeSubmissions.length,
        lastPracticeDate: latestCode ? latestCode.createdAt : null,
      },
      resume: {
        atsScore: latestResume?.atsScore ?? null,
        status: latestResume?.status || (latestResume ? 'COMPLETED' : 'NO_RESUME'),
        lastAnalyzedAt: latestResume ? (latestResume.updatedAt || latestResume.createdAt) : null,
        fileName: latestResume?.fileName || null,
      },
    };

    // F. Category Performance Breakdown
    const categoryMap = new Map();

    const recordCategoryScore = (category, score, date) => {
      const cat = category || 'General';
      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, { attempts: 0, totalScore: 0, highest: 0, lastDate: date });
      }
      const entry = categoryMap.get(cat);
      entry.attempts += 1;
      entry.totalScore += score;
      if (score > entry.highest) entry.highest = score;
      if (date && (!entry.lastDate || new Date(date) > new Date(entry.lastDate))) {
        entry.lastDate = date;
      }
    };

    for (const s of validScores) {
      recordCategoryScore(s.category, s.score, s.date);
    }

    const categoryPerformance = Array.from(categoryMap.entries()).map(([category, data]) => {
      const avg = Math.round((data.totalScore / data.attempts) * 10) / 10;
      return {
        category,
        totalAttempts: data.attempts,
        averageScore: avg,
        highestScore: Math.round(data.highest * 10) / 10,
        lastAttemptDate: data.lastDate,
        level: avg >= 80 ? 'excellent' : avg >= 65 ? 'good' : avg >= 45 ? 'average' : 'needs_improvement',
      };
    }).sort((a, b) => b.averageScore - a.averageScore);

    // G. Question Difficulty Performance & Completion Rate
    const totalStarted = technicalMocks.length;
    const totalCompleted = completedTechnicalMocks.length;
    const interviewCompletionRate = totalStarted > 0
      ? Math.round((totalCompleted / totalStarted) * 100)
      : 100;

    const difficultyMap = new Map();
    completedTechnicalMocks.forEach((m) => {
      const diff = (m.difficulty || 'beginner').toLowerCase();
      if (!difficultyMap.has(diff)) {
        difficultyMap.set(diff, { attempts: 0, totalScore: 0, highest: 0 });
      }
      const entry = difficultyMap.get(diff);
      entry.attempts += 1;
      const score = typeof m.overallScore === 'number' ? m.overallScore * 10 : 0;
      entry.totalScore += score;
      if (score > entry.highest) entry.highest = score;
    });

    const difficultyPerformance = ['beginner', 'intermediate', 'advanced'].map((lvl) => {
      const data = difficultyMap.get(lvl) || { attempts: 0, totalScore: 0, highest: 0 };
      const avg = data.attempts > 0 ? Math.round((data.totalScore / data.attempts) * 10) / 10 : null;
      return {
        difficulty: lvl,
        totalAttempts: data.attempts,
        averageScore: avg,
        highestScore: data.attempts > 0 ? Math.round(data.highest * 10) / 10 : null,
      };
    });

    // H. Improvement Trends Across Completed Interviews
    let improvementTrend = {
      direction: 'stable',
      delta: 0,
      earliestAverage: null,
      latestAverage: null,
    };
    if (validScores.length >= 2) {
      const sorted = [...validScores].sort((a, b) => new Date(a.date) - new Date(b.date));
      const sliceSize = Math.min(3, Math.floor(sorted.length / 2));
      const earliestSlice = sorted.slice(0, sliceSize);
      const latestSlice = sorted.slice(-sliceSize);
      const earliestAvg = earliestSlice.reduce((sum, s) => sum + s.score, 0) / sliceSize;
      const latestAvg = latestSlice.reduce((sum, s) => sum + s.score, 0) / sliceSize;
      const delta = Math.round((latestAvg - earliestAvg) * 10) / 10;
      improvementTrend = {
        direction: delta > 2 ? 'improving' : delta < -2 ? 'declining' : 'stable',
        delta,
        earliestAverage: Math.round(earliestAvg * 10) / 10,
        latestAverage: Math.round(latestAvg * 10) / 10,
      };
    }

    // I. Recent Activity Feed
    const recentActivity = [];
    validScores.slice(0, 10).forEach((s) => {
      recentActivity.push({
        type: 'evaluation',
        title: `${s.category} Evaluation`,
        score: s.score,
        date: s.date,
      });
    });

    if (latestResume) {
      recentActivity.push({
        type: 'resume',
        title: `Resume ATS Audit (${latestResume.atsScore || 0}/100)`,
        score: latestResume.atsScore,
        date: latestResume.updatedAt || latestResume.createdAt,
      });
    }

    // Sort recent activity descending
    recentActivity.sort((a, b) => new Date(b.date) - new Date(a.date));

    // J. Synchronize MongoDB PerformanceMetrics in background
    if (mongoId) {
      this._syncPerformanceMetrics(mongoId, {
        totalInterviews: completedAiMocks,
        averageScore: averageScore || 0,
        highestScore,
        lowestScore,
        currentStreak: practiceStreakDays,
        totalDuration: totalPracticeSeconds,
        recentScores: validScores.slice(-10).map((v) => ({
          score: v.score / 10,
          category: v.category,
          date: v.date,
        })),
        categoryPerformance: categoryPerformance.map((c) => ({
          category: c.category,
          totalAttempts: c.totalAttempts,
          averageScore: c.averageScore / 10,
          highestScore: c.highestScore / 10,
          lastAttemptDate: c.lastAttemptDate,
        })),
      }).catch((err) => logger.warn(`PerformanceMetrics background sync warning: ${err.message}`));
    }

    // Return unified contract
    return {
      overview: {
        totalInterviews: completedAiMocks,
        completedAiMocks,
        completionRate: interviewCompletionRate,
        averageScore, // authentic average or null
        highestScore: averageScore !== null ? highestScore : null,
        lowestScore: averageScore !== null ? lowestScore : null,
        currentStreak: practiceStreakDays,
        practiceStreakDays,
        longestStreak: practiceStreakDays,
        totalDuration: totalPracticeSeconds,
        totalDurationMinutes: practiceTimeMinutes,
        totalDurationFormatted: durationFormatted,
        difficultyPerformance,
        improvementTrend,
      },
      stats: {
        completedAiMocks,
        completionRate: interviewCompletionRate,
        averageScore,
        practiceTimeMinutes,
        practiceStreakDays,
      },
      resume: {
        processingStatus: latestResume?.status || (latestResume ? 'COMPLETED' : 'NO_RESUME'),
        atsScore: latestResume?.atsScore ?? null,
        lastAnalyzedAt: latestResume ? (latestResume.updatedAt || latestResume.createdAt) : null,
        fileName: latestResume?.fileName || null,
      },
      launchHub,
      recentScores: validScores.slice(-10),
      categoryPerformance,
      difficultyPerformance,
      improvementTrend,
      completionRate: interviewCompletionRate,
      recentActivity: recentActivity.slice(0, 10),
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Get score trend data for charting.
   */
  async getScoreTrend(userContext, limit = 20) {
    const dashboard = await this.getDashboard(userContext);
    const trend = (dashboard.recentScores || [])
      .slice(-Math.min(limit, 20))
      .map((s, idx) => ({
        index: idx + 1,
        score: s.score,
        category: s.category,
        date: s.date,
      }));

    return { trend };
  }

  /**
   * Get detailed category breakdown.
   */
  async getCategoryBreakdown(userContext) {
    const dashboard = await this.getDashboard(userContext);
    return { categories: dashboard.categoryPerformance || [] };
  }

  /**
   * Get streak and activity info.
   */
  async getStreakInfo(userContext) {
    const dashboard = await this.getDashboard(userContext);
    return {
      currentStreak: dashboard.overview.currentStreak,
      longestStreak: dashboard.overview.longestStreak,
      lastPracticeDate: dashboard.lastUpdated,
      isActiveToday: dashboard.overview.currentStreak > 0,
    };
  }

  // ─── Private Helpers ──────────────────────────────────

  /**
   * Calculate consecutive practice days up to today.
   * If candidate practiced today, streak starts today.
   * If yesterday was active but today has no practice yet, streak remains active until end of today.
   * If > 1 calendar day has passed without practice, streak resets to 0.
   */
  _calculateStreak(dateStringsSet) {
    if (!dateStringsSet || dateStringsSet.size === 0) return 0;

    const dates = Array.from(dateStringsSet).sort().reverse();
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);

    const yesterday = new Date(Date.now() - 86400000);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);

    let streak = 0;
    let checkDate;

    if (dates.includes(todayStr)) {
      streak = 1;
      checkDate = new Date(Date.now() - 86400000);
    } else if (dates.includes(yesterdayStr)) {
      streak = 1;
      checkDate = new Date(Date.now() - 2 * 86400000);
    } else {
      return 0; // Streak broken
    }

    // Traverse backwards day-by-day
    while (true) {
      const dateStr = checkDate.toISOString().slice(0, 10);
      if (dates.includes(dateStr)) {
        streak += 1;
        checkDate = new Date(checkDate.getTime() - 86400000);
      } else {
        break;
      }
    }

    return streak;
  }

  _formatDuration(seconds) {
    if (!seconds || seconds <= 0) return '0 mins';
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h`;
    if (mins > 0) return `${mins} mins`;
    return '< 1 min';
  }

  async _syncPerformanceMetrics(mongoId, payload) {
    try {
      await PerformanceMetrics.findOneAndUpdate(
        { userId: mongoId },
        {
          $set: {
            totalInterviews: payload.totalInterviews,
            averageScore: payload.averageScore,
            highestScore: payload.highestScore,
            lowestScore: payload.lowestScore,
            currentStreak: payload.currentStreak,
            totalDuration: payload.totalDuration,
            recentScores: payload.recentScores,
            categoryPerformance: payload.categoryPerformance,
            lastInterviewDate: new Date(),
          },
        },
        { upsert: true }
      );
    } catch (e) {
      logger.warn(`Could not sync PerformanceMetrics: ${e.message}`);
    }
  }
}

module.exports = new ProgressService();
