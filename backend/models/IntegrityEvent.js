const mongoose = require('mongoose');

const INTEGRITY_EVENT_TYPES = [
  'TAB_HIDDEN',
  'TAB_VISIBLE',
  'FULLSCREEN_EXIT',
  'FULLSCREEN_ENTER',
  'SCREEN_SHARE_STARTED',
  'SCREEN_SHARE_STOPPED',
  'CAMERA_PERMISSION_LOST',
  'CAMERA_PERMISSION_RESTORED',
  'MICROPHONE_PERMISSION_LOST',
  'MICROPHONE_PERMISSION_RESTORED',
  'NETWORK_DISCONNECTED',
  'NETWORK_RECONNECTED',
  'ASSESSMENT_PAUSED',
  'ASSESSMENT_RESUMED',
  'ASSESSMENT_SUBMITTED',
  'WARNING_ACKNOWLEDGED',
];

const integrityEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      default: null,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      index: true,
    },
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentAttempt',
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: INTEGRITY_EVENT_TYPES,
      required: true,
      index: true,
    },
    clientTimestamp: {
      type: Date,
      default: null,
    },
    eventTimestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    durationSeconds: {
      type: Number,
      min: 0,
      default: null,
    },
    metadataSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    encryptedMetadata: {
      iv: { type: String },
      authTag: { type: String },
      ciphertext: { type: String },
      algorithm: { type: String },
      keyVersion: { type: String },
    },
    verificationStatus: {
      type: String,
      enum: ['SERVER_VALIDATED', 'SERVER_PAIR_COMPUTED', 'CLIENT_SIGNAL_UNVERIFIED'],
      default: 'CLIENT_SIGNAL_UNVERIFIED',
    },
    warningLevel: {
      type: String,
      enum: ['none', 'soft', 'strong', 'review_flag'],
      default: 'none',
    },
    warningMessage: {
      type: String,
      default: '',
    },
    requiresAcknowledgement: {
      type: Boolean,
      default: false,
    },
    acknowledged: {
      type: Boolean,
      default: false,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

integrityEventSchema.index({ attemptId: 1, eventTimestamp: 1 });
integrityEventSchema.index(
  { attemptId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

const IntegrityEvent = mongoose.model('IntegrityEvent', integrityEventSchema);
IntegrityEvent.INTEGRITY_EVENT_TYPES = INTEGRITY_EVENT_TYPES;

module.exports = IntegrityEvent;
