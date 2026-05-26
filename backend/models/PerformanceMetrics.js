const mongoose = require('mongoose');

/**
 * PerformanceMetrics Schema — pre-computed aggregate performance data per user.
 * Updated after each interview completion to avoid expensive aggregation queries.
 *
 * This is the primary data source for the Dashboard.
 */
const performanceMetricsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Core metrics
    totalInterviews: {
      type: Number,
      default: 0,
    },
    averageScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    highestScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    lowestScore: {
      type: Number,
      default: 10,
      min: 0,
      max: 10,
    },
    // Recent scores for trend line (last 20 interviews)
    recentScores: [
      {
        interviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview' },
        score: Number,
        category: String,
        date: Date,
      },
    ],
    // Category-level breakdown for strength/weakness analysis
    categoryPerformance: [
      {
        category: { type: String, required: true },
        totalAttempts: { type: Number, default: 0 },
        averageScore: { type: Number, default: 0 },
        highestScore: { type: Number, default: 0 },
        lastAttemptDate: Date,
      },
    ],
    // Identified strengths and weaknesses (updated after each interview)
    strengths: {
      type: [String],
      default: [],
    },
    weaknesses: {
      type: [String],
      default: [],
    },
    // Streak tracking
    currentStreak: {
      type: Number,
      default: 0,
    },
    longestStreak: {
      type: Number,
      default: 0,
    },
    lastInterviewDate: {
      type: Date,
    },
    // Total time spent in interviews (seconds)
    totalDuration: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('PerformanceMetrics', performanceMetricsSchema);
