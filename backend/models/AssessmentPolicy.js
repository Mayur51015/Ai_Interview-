const mongoose = require('mongoose');

const assessmentPolicySchema = new mongoose.Schema(
  {
    policyKey: {
      type: String,
      required: true,
      unique: true,
      default: 'default_verified_policy',
      trim: true,
    },
    name: {
      type: String,
      required: true,
      default: 'Standard Verified Assessment Policy',
      trim: true,
    },
    requireScreenShare: { type: Boolean, default: true },
    requireSystemAudio: { type: Boolean, default: false },
    requireFullscreen: { type: Boolean, default: true },
    monitorTabVisibility: { type: Boolean, default: true },
    monitorCameraPermission: { type: Boolean, default: false },
    monitorMicrophonePermission: { type: Boolean, default: false },
    monitorNetwork: { type: Boolean, default: true },
    pauseOnMandatoryScreenShareStop: { type: Boolean, default: true },
    recordingEnabled: { type: Boolean, default: false },
    softWarningThreshold: { type: Number, min: 1, max: 20, default: 1 },
    strongWarningThreshold: { type: Number, min: 1, max: 30, default: 2 },
    adminReviewFlagThreshold: { type: Number, min: 2, max: 50, default: 4 },
    maxAllowedPauseSeconds: { type: Number, min: 60, max: 3600, default: 300 },
    dataRetentionDays: { type: Number, min: 1, max: 365, default: 30 },
    purposeNotice: {
      type: String,
      default:
        'Verified Assessment Mode logs browser visibility transitions, fullscreen status, screen-share active status, permitted device connection status, and network interruptions strictly to maintain assessment integrity.',
    },
    retentionNotice: {
      type: String,
      default:
        'Integrity telemetry is encrypted, access-controlled, never shared via public URLs, and retained for the configured retention period in accordance with applicable Indian data-protection standards.',
    },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AssessmentPolicy', assessmentPolicySchema);
