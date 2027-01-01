const mongoose = require('mongoose');

const syncErrorSchema = new mongoose.Schema(
  {
    index: { type: Number, default: null },
    externalId: { type: String, trim: true, default: '', maxlength: 180 },
    code: { type: String, trim: true, default: '', maxlength: 80 },
    message: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { _id: false }
);

const opportunitySyncLogSchema = new mongoose.Schema(
  {
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OpportunitySource',
      default: null,
      index: true,
    },
    sourceName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    adapterType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    triggerType: {
      type: String,
      enum: ['manual', 'scheduled', 'admin_import'],
      default: 'manual',
    },
    triggeredBySupabaseId: {
      type: String,
      trim: true,
      default: null,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'partial', 'failed', 'rate_limited', 'unconfigured', 'skipped_locked'],
      default: 'running',
      index: true,
    },
    fetchedCount: { type: Number, default: 0 },
    createdCount: { type: Number, default: 0 },
    updatedCount: { type: Number, default: 0 },
    duplicateSkippedCount: { type: Number, default: 0 },
    duplicateFlaggedCount: { type: Number, default: 0 },
    expiredCount: { type: Number, default: 0 },
    unavailableCount: { type: Number, default: 0 },
    invalidCount: { type: Number, default: 0 },
    retryAttempt: { type: Number, default: 0 },
    errors: {
      type: [syncErrorSchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
  }
);

opportunitySyncLogSchema.index({ startedAt: -1 });

const OpportunitySyncLog = mongoose.model('OpportunitySyncLog', opportunitySyncLogSchema);

module.exports = OpportunitySyncLog;
