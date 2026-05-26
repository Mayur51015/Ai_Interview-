const PerformanceMetrics = require('../models/PerformanceMetrics');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Progress Service — analytics and performance tracking.
 * Reads from the pre-computed PerformanceMetrics collection
 * and provides dashboard-ready data.
 */
class ProgressService {
  /**
   * Get the full dashboard data for a user.
   *
   * @param {string} userId
   * @returns {object} Dashboard data with metrics, trends, categories
   */
  async getDashboard(userId) {
    let metrics = await PerformanceMetrics.findOne({ userId });

    if (!metrics) {
      metrics = await PerformanceMetrics.create({ userId });
    }

    return {
      overview: {
        totalInterviews: metrics.totalInterviews,
        averageScore: Math.round(metrics.averageScore * 10) / 10,
        highestScore: metrics.highestScore,
        lowestScore: metrics.totalInterviews > 0 ? metrics.lowestScore : 0,
        currentStreak: metrics.currentStreak,
        longestStreak: metrics.longestStreak,
        totalDuration: metrics.totalDuration,
        totalDurationFormatted: this._formatDuration(metrics.totalDuration),
      },
      recentScores: metrics.recentScores.slice(-10).map((s) => ({
        interviewId: s.interviewId,
        score: s.score,
        category: s.category,
        date: s.date,
      })),
      categoryPerformance: metrics.categoryPerformance.map((c) => ({
        category: c.category,
        totalAttempts: c.totalAttempts,
        averageScore: Math.round(c.averageScore * 10) / 10,
        highestScore: c.highestScore,
        lastAttemptDate: c.lastAttemptDate,
      })),
      strengths: metrics.strengths,
      weaknesses: metrics.weaknesses,
    };
  }

  /**
   * Get score trend data for charting.
   * Returns the last N interview scores in chronological order.
   *
   * @param {string} userId
   * @param {number} limit - Number of data points (max 20)
   * @returns {Array} Score trend data
   */
  async getScoreTrend(userId, limit = 20) {
    const metrics = await PerformanceMetrics.findOne({ userId });

    if (!metrics || metrics.recentScores.length === 0) {
      return { trend: [], message: 'No interview data yet' };
    }

    const trend = metrics.recentScores
      .slice(-Math.min(limit, 20))
      .map((s) => ({
        interviewId: s.interviewId,
        score: s.score,
        category: s.category,
        date: s.date,
      }));

    return { trend };
  }

  /**
   * Get detailed category breakdown with per-category stats.
   *
   * @param {string} userId
   * @returns {object} Category performance data
   */
  async getCategoryBreakdown(userId) {
    const metrics = await PerformanceMetrics.findOne({ userId });

    if (!metrics || metrics.categoryPerformance.length === 0) {
      return { categories: [], message: 'No category data yet' };
    }

    const categories = metrics.categoryPerformance
      .map((c) => ({
        category: c.category,
        totalAttempts: c.totalAttempts,
        averageScore: Math.round(c.averageScore * 10) / 10,
        highestScore: c.highestScore,
        lastAttemptDate: c.lastAttemptDate,
        level: c.averageScore >= 8 ? 'excellent' : c.averageScore >= 6 ? 'good' : c.averageScore >= 4 ? 'average' : 'needs_improvement',
      }))
      .sort((a, b) => b.averageScore - a.averageScore);

    return { categories };
  }

  /**
   * Get streak and activity data.
   *
   * @param {string} userId
   * @returns {object} Streak info and recent activity dates
   */
  async getStreakInfo(userId) {
    const metrics = await PerformanceMetrics.findOne({ userId });

    if (!metrics) {
      return {
        currentStreak: 0,
        longestStreak: 0,
        lastInterviewDate: null,
        isActiveToday: false,
      };
    }

    const now = new Date();
    const lastDate = metrics.lastInterviewDate;
    const isActiveToday = lastDate
      ? now.toDateString() === lastDate.toDateString()
      : false;

    return {
      currentStreak: metrics.currentStreak,
      longestStreak: metrics.longestStreak,
      lastInterviewDate: metrics.lastInterviewDate,
      isActiveToday,
    };
  }

  // ─── Private Helpers ──────────────────────────────────

  _formatDuration(seconds) {
    if (!seconds || seconds === 0) return '0m';
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  }
}

module.exports = new ProgressService();
