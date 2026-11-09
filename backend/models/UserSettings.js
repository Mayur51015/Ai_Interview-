const mongoose = require('mongoose');

/**
 * UserSettings Schema — manages comprehensive user preferences, notification rules,
 * appearance options, regional preferences, and privacy controls.
 * Linked 1:1 with User via userId.
 */
const userSettingsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },

    // Notification Preferences
    notifications: {
      emailInterviewReminders: { type: Boolean, default: true },
      inAppInterviewReminders: { type: Boolean, default: true },
      emailInterviewerBooking: { type: Boolean, default: true },
      inAppInterviewerBooking: { type: Boolean, default: true },
      emailCommunityActivity: { type: Boolean, default: true },
      inAppCommunityActivity: { type: Boolean, default: true },
      emailRecruiterUpdates: { type: Boolean, default: true },
      inAppRecruiterUpdates: { type: Boolean, default: true },
      emailPlatformAnnouncements: { type: Boolean, default: true },
      digestFrequency: {
        type: String,
        enum: ['instant', 'daily', 'weekly', 'never'],
        default: 'daily',
      },
    },

    // Appearance Settings
    appearance: {
      theme: {
        type: String,
        enum: ['light', 'dark', 'system'],
        default: 'light',
      },
      fontSize: {
        type: String,
        enum: ['normal', 'compact', 'large'],
        default: 'normal',
      },
    },

    // Regional & Functional Preferences
    preferences: {
      language: { type: String, default: 'en-US' },
      timezone: { type: String, default: 'UTC' },
      dateFormat: {
        type: String,
        enum: ['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'],
        default: 'MM/DD/YYYY',
      },
      timeFormat: {
        type: String,
        enum: ['12h', '24h'],
        default: '12h',
      },
      defaultInterviewType: {
        type: String,
        enum: ['technical', 'behavioral', 'hr', 'system_design'],
        default: 'technical',
      },
    },

    // Privacy Controls
    privacy: {
      profileVisibility: {
        type: String,
        enum: ['public', 'recruiters_only', 'private'],
        default: 'public',
      },
      showStatsInCommunity: { type: Boolean, default: true },
      anonymousCommunity: { type: Boolean, default: false },
      allowAnalytics: { type: Boolean, default: true },
    },

    // Contact & Profile Preferences
    account: {
      phone: { type: String, trim: true, default: '' },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('UserSettings', userSettingsSchema);
