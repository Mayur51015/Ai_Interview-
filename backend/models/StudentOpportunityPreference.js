const mongoose = require('mongoose');

const notInterestedSchema = new mongoose.Schema(
  {
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const studentOpportunityPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    preferredRoles: {
      type: [String],
      default: [],
    },
    preferredTracks: {
      type: [String],
      default: [],
    },
    preferredOpportunityTypes: {
      type: [String],
      enum: ['job', 'internship'],
      default: ['job', 'internship'],
    },
    preferredLocations: {
      type: [String],
      default: [],
    },
    workModes: {
      type: [String],
      enum: ['remote', 'hybrid', 'onsite', 'flexible'],
      default: [],
    },
    preferredIndustries: {
      type: [String],
      default: [],
    },
    desiredSkills: {
      type: [String],
      default: [],
    },
    preferredExperienceLevel: {
      type: String,
      enum: ['fresher', 'entry', 'junior', 'mid', 'senior', 'any'],
      default: 'any',
    },
    internshipDurationMonths: {
      type: Number,
      default: null,
      min: 1,
      max: 24,
    },
    graduationYear: {
      type: Number,
      default: null,
      min: 1990,
      max: 2040,
    },
    highestEducation: {
      type: String,
      trim: true,
      default: '',
      maxlength: 140,
    },
    notificationPreferences: {
      enabled: { type: Boolean, default: true },
      highMatchThreshold: { type: Number, default: 75, min: 40, max: 100 },
      notifyNewMatches: { type: Boolean, default: true },
      notifyDeadlineHours: { type: Number, default: 72, min: 12, max: 336 },
      frequency: {
        type: String,
        enum: ['immediate', 'daily'],
        default: 'immediate',
      },
    },
    dismissedOpportunityIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Opportunity' }],
      default: [],
    },
    notInterestedEntries: {
      type: [notInterestedSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const StudentOpportunityPreference = mongoose.model(
  'StudentOpportunityPreference',
  studentOpportunityPreferenceSchema
);

module.exports = StudentOpportunityPreference;
