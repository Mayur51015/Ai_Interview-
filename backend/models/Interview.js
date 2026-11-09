const mongoose = require('mongoose');
const { INTERVIEW_STATUS, DIFFICULTY_LEVELS } = require('../utils/constants');

/**
 * Interview Schema — represents a single interview session.
 * Contains metadata about the session, generated questions, and status.
 *
 * Questions are embedded as sub-documents for atomic reads.
 * Answers are stored in the separate Response collection for granular analytics.
 */
const questionSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true },
    questionText: { type: String, required: true },
    expectedTopics: [String], // Key topics the answer should cover
    idealAnswer: {
      type: String,
      default: '',
    },
    difficulty: {
      type: String,
      enum: Object.values(DIFFICULTY_LEVELS),
      default: DIFFICULTY_LEVELS.BEGINNER,
    },
    isFollowUp: {
      type: Boolean,
      default: false,
    },
    parentQuestionNumber: {
      type: Number,
      default: null,
    },
    parentQuestionId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    followUpReason: {
      type: String,
      default: '',
    },
    followUpType: {
      type: String,
      enum: ['probe_missing', 'deep_dive', 'simplify_foundation', 'clarify_ambiguity', null],
      default: null,
    },
  },
  { _id: true }
);

const interviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: [true, 'Interview category is required'],
      trim: true,
    },
    role: {
      type: String,
      required: [true, 'Target role is required'],
      trim: true,
    },
    difficulty: {
      type: String,
      enum: Object.values(DIFFICULTY_LEVELS),
      default: DIFFICULTY_LEVELS.BEGINNER,
    },
    totalQuestions: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
    adaptiveMode: {
      type: Boolean,
      default: true,
    },
    maxFollowUpsTotal: {
      type: Number,
      default: 3,
      min: 0,
      max: 10,
    },
    followUpsGeneratedCount: {
      type: Number,
      default: 0,
    },
    questions: [questionSchema],
    currentQuestionIndex: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(INTERVIEW_STATUS),
      default: INTERVIEW_STATUS.PENDING,
    },
    startedAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    // Overall scores computed after completion
    overallScore: {
      type: Number,
      min: 0,
      max: 10,
    },
    duration: {
      type: Number, // in seconds
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fetching user's interviews efficiently
interviewSchema.index({ userId: 1, createdAt: -1 });
interviewSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('Interview', interviewSchema);
