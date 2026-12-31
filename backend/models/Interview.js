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
    questionId: {
      type: String,
      trim: true,
      default: '',
    },
    questionNumber: { type: Number, required: true },
    questionText: { type: String, required: true },
    questionType: {
      type: String,
      enum: ['AUDIO_VIDEO_TEXT', 'SCENARIO_BASED', 'CODE_EXPLAIN', 'CASE_ANALYSIS', 'BEHAVIORAL_STAR'],
      default: 'AUDIO_VIDEO_TEXT',
    },
    competency: {
      type: String,
      trim: true,
      default: '',
    },
    expectedTopics: [String], // Key topics the answer should cover
    expectedAnswerSignals: {
      type: [String],
      default: [],
    },
    idealAnswer: {
      type: String,
      default: '',
    },
    followUpIntent: {
      type: String,
      trim: true,
      default: '',
    },
    estimatedTimeSeconds: {
      type: Number,
      min: 30,
      max: 1800,
      default: 180,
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
    probeFocus: {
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
    blueprintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobBlueprint',
      default: null,
      index: true,
    },
    blueprintTitle: {
      type: String,
      default: '',
      trim: true,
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
    careerTrack: {
      type: String,
      enum: ['TECHNICAL', 'NON_TECHNICAL', 'UNSPECIFIED'],
      default: 'UNSPECIFIED',
      index: true,
    },
    experienceLevel: {
      type: String,
      enum: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP', 'UNSPECIFIED'],
      default: 'UNSPECIFIED',
      index: true,
    },
    configurationId: {
      type: String,
      default: null,
      index: true,
    },
    interviewType: {
      type: String,
      default: null,
    },
    competencies: [
      {
        type: String,
        trim: true,
      },
    ],
    targetDurationMinutes: {
      type: Number,
      default: 30,
    },
    questionFormat: {
      type: String,
      default: 'AUDIO_VIDEO_TEXT',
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
    requiresHumanReview: {
      type: Boolean,
      default: false,
    },
    reviewReason: {
      type: String,
      default: '',
    },
    // Phase 6.5 & 6.5.1: Human Reviewer Audit Resolution & History
    auditResolution: {
      isResolved: { type: Boolean, default: false, index: true },
      resolvedBy: { type: String, default: null },
      resolvedAt: { type: Date, default: null },
      actionTaken: {
        type: String,
        enum: ['CONFIRM_ADVERSARIAL', 'OVERRIDE_SCORE', 'DISMISS_FLAG', 'RE_EVALUATE', null],
        default: null,
      },
      reasonCode: { type: String, default: '' },
      resolutionNotes: { type: String, default: '' },
      previousScore: { type: Number, default: null },
      originalScore: { type: Number, default: null },
      adjustedScore: { type: Number, default: null },
      effectiveScore: { type: Number, default: null },
      scoreDelta: { type: Number, default: null },
      idempotencyKey: { type: String, default: null },
      resolutionVersion: { type: Number, default: 1 },
      auditEventId: { type: String, default: null },
      auditLogId: { type: String, default: null },
    },
    auditResolutionHistory: [
      {
        auditLogId: { type: String, required: true },
        auditEventId: { type: String, required: true },
        idempotencyKey: { type: String, default: null },
        resolutionVersion: { type: Number, required: true },
        actionTaken: { type: String, required: true },
        reasonCode: { type: String, default: '' },
        resolutionNotes: { type: String, default: '' },
        previousScore: { type: Number, default: null },
        originalScore: { type: Number, default: null },
        adjustedScore: { type: Number, default: null },
        effectiveScore: { type: Number, default: null },
        scoreDelta: { type: Number, default: null },
        reviewerId: { type: String, default: null },
        reviewerEmail: { type: String, default: '' },
        reviewerName: { type: String, default: '' },
        reviewerRole: { type: String, default: 'ADMIN' },
        reviewerIp: { type: String, default: null },
        questionNumber: { type: Number, default: null },
        resolvedAt: { type: Date, default: Date.now },
      },
    ],
    duration: {
      type: Number, // in seconds
    },
    assessmentMode: {
      type: String,
      enum: ['practice', 'verified'],
      default: 'practice',
      index: true,
    },
    integrityAttemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentAttempt',
      default: null,
      index: true,
    },
    attemptNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    reassessmentOfInterviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      default: null,
    },
    serverDeadlineAt: {
      type: Date,
      default: null,
    },
    generationVersion: {
      type: String,
      default: null,
    },
    generationMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fetching user's interviews efficiently
interviewSchema.index({ userId: 1, createdAt: -1 });
interviewSchema.index({ userId: 1, status: 1 });

// Database-level uniqueness: at most ONE active in-progress interview per candidate
interviewSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: INTERVIEW_STATUS.IN_PROGRESS },
    name: 'unique_active_in_progress_interview',
  }
);

module.exports = mongoose.model('Interview', interviewSchema);
