const mongoose = require('mongoose');

const REASSESSMENT_STATUSES = [
  'IN_PROGRESS',
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'REASSESSMENT_REQUESTED',
  'REASSESSMENT_APPROVED',
  'REASSESSMENT_REQUIRED',
  'INVALIDATED',
];

const assessmentAttemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      unique: true,
      index: true,
    },
    attemptNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    parentAttemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentAttempt',
      default: null,
    },
    reassessmentOfInterviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      default: null,
    },
    assessmentMode: {
      type: String,
      enum: ['practice', 'verified'],
      default: 'verified',
      index: true,
    },
    policyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentPolicy',
      default: null,
    },
    policySnapshot: {
      name: { type: String, default: 'Standard Verified Assessment Policy' },
      requireScreenShare: { type: Boolean, default: true },
      requireSystemAudio: { type: Boolean, default: false },
      requireFullscreen: { type: Boolean, default: true },
      monitorTabVisibility: { type: Boolean, default: true },
      monitorCameraPermission: { type: Boolean, default: false },
      monitorMicrophonePermission: { type: Boolean, default: false },
      monitorNetwork: { type: Boolean, default: true },
      pauseOnMandatoryScreenShareStop: { type: Boolean, default: true },
      recordingEnabled: { type: Boolean, default: false },
      softWarningThreshold: { type: Number, default: 1 },
      strongWarningThreshold: { type: Number, default: 2 },
      adminReviewFlagThreshold: { type: Number, default: 4 },
      maxAllowedPauseSeconds: { type: Number, default: 300 },
      dataRetentionDays: { type: Number, default: 30 },
    },
    consent: {
      accepted: { type: Boolean, default: false },
      acceptedAt: { type: Date, default: null },
      recordingConsentAccepted: { type: Boolean, default: false },
      preflightPassed: { type: Boolean, default: false },
      browserSupportedScreenShare: { type: Boolean, default: false },
      capabilitiesSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    timing: {
      startedAt: { type: Date, default: Date.now },
      pausedAt: { type: Date, default: null },
      totalPausedSeconds: { type: Number, default: 0, min: 0 },
      durationMinutes: { type: Number, default: 30, min: 5, max: 180 },
      serverDeadlineAt: { type: Date, required: true },
      submittedAt: { type: Date, default: null },
      expiredSubmission: { type: Boolean, default: false },
    },
    monitoringState: {
      screenShareStatus: {
        type: String,
        enum: ['not_required', 'pending', 'active', 'stopped', 'denied', 'unsupported'],
        default: 'pending',
      },
      fullscreenStatus: {
        type: String,
        enum: ['not_required', 'pending', 'active', 'exited', 'unsupported'],
        default: 'pending',
      },
      cameraStatus: {
        type: String,
        enum: ['not_required', 'pending', 'active', 'lost', 'denied', 'unavailable'],
        default: 'not_required',
      },
      microphoneStatus: {
        type: String,
        enum: ['not_required', 'pending', 'active', 'lost', 'denied', 'unavailable'],
        default: 'not_required',
      },
      networkStatus: {
        type: String,
        enum: ['online', 'disconnected'],
        default: 'online',
      },
      isPaused: { type: Boolean, default: false },
      pauseReason: { type: String, default: '' },
      activeInterruptionStartedAt: { type: Date, default: null },
      activeInterruptionType: { type: String, default: '' },
    },
    counters: {
      tabHiddenCount: { type: Number, default: 0 },
      tabVisibleCount: { type: Number, default: 0 },
      totalTabAwaySeconds: { type: Number, default: 0 },
      fullscreenExitCount: { type: Number, default: 0 },
      screenShareStopCount: { type: Number, default: 0 },
      cameraLostCount: { type: Number, default: 0 },
      microphoneLostCount: { type: Number, default: 0 },
      networkDisconnectCount: { type: Number, default: 0 },
      totalEventsCount: { type: Number, default: 0 },
      warningCount: { type: Number, default: 0 },
      unacknowledgedWarningsCount: { type: Number, default: 0 },
    },
    reviewStatus: {
      type: String,
      enum: REASSESSMENT_STATUSES,
      default: 'IN_PROGRESS',
      index: true,
    },
    flaggedForAdminReview: {
      type: Boolean,
      default: false,
      index: true,
    },
    flagReason: {
      type: String,
      default: '',
    },
    reassessmentRequest: {
      requestedAt: { type: Date, default: null },
      reason: { type: String, default: '' },
      candidateExplanation: { type: String, default: '' },
    },
    adminDecision: {
      decidedBy: { type: String, default: null },
      decidedByEmail: { type: String, default: '' },
      decidedAt: { type: Date, default: null },
      decision: { type: String, default: '' },
      explanation: { type: String, default: '' },
      approvedNewInterviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', default: null },
      approvedNewAttemptId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssessmentAttempt', default: null },
      reassessmentSlotAvailable: { type: Boolean, default: false },
    },
    retention: {
      retentionExpiresAt: { type: Date, default: null },
      evidenceDeletedAt: { type: Date, default: null },
      deletedBy: { type: String, default: null },
    },
  },
  { timestamps: true }
);

assessmentAttemptSchema.index({ userId: 1, createdAt: -1 });
assessmentAttemptSchema.index({ reviewStatus: 1, flaggedForAdminReview: 1, createdAt: -1 });

const AssessmentAttempt = mongoose.model('AssessmentAttempt', assessmentAttemptSchema);
AssessmentAttempt.REASSESSMENT_STATUSES = REASSESSMENT_STATUSES;

module.exports = AssessmentAttempt;
