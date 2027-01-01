const mongoose = require('mongoose');

const factorScoreSchema = new mongoose.Schema(
  {
    score: { type: Number, default: null },
    weight: { type: Number, required: true },
    available: { type: Boolean, default: false },
    explanation: { type: String, trim: true, default: '', maxlength: 400 },
    evidenceSource: { type: String, trim: true, default: '', maxlength: 120 },
  },
  { _id: false }
);

const eligibilityCheckItemSchema = new mongoose.Schema(
  {
    criterion: { type: String, trim: true, required: true, maxlength: 120 },
    status: {
      type: String,
      enum: ['met', 'missing_info', 'not_met'],
      required: true,
    },
    message: { type: String, trim: true, default: '', maxlength: 300 },
  },
  { _id: false }
);

const matchedSkillDetailSchema = new mongoose.Schema(
  {
    skill: { type: String, trim: true, required: true, maxlength: 120 },
    proofLevel: {
      type: String,
      enum: ['demonstrated', 'self_reported', 'ai_extracted'],
      required: true,
    },
    sourceLabel: { type: String, trim: true, default: '', maxlength: 120 },
  },
  { _id: false }
);

const opportunityMatchSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      required: true,
      index: true,
    },
    overallScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    availableWeightSum: {
      type: Number,
      default: 0,
    },
    factorScores: {
      technicalSkills: { type: factorScoreSchema, default: () => ({ weight: 0.3 }) },
      careerRole: { type: factorScoreSchema, default: () => ({ weight: 0.2 }) },
      education: { type: factorScoreSchema, default: () => ({ weight: 0.15 }) },
      projectRelevance: { type: factorScoreSchema, default: () => ({ weight: 0.15 }) },
      experience: { type: factorScoreSchema, default: () => ({ weight: 0.1 }) },
      location: { type: factorScoreSchema, default: () => ({ weight: 0.05 }) },
      employmentPreference: { type: factorScoreSchema, default: () => ({ weight: 0.05 }) },
    },
    eligibility: {
      status: {
        type: String,
        enum: ['eligible', 'potentially_eligible_missing_info', 'not_eligible'],
        default: 'eligible',
      },
      checks: {
        type: [eligibilityCheckItemSchema],
        default: [],
      },
    },
    skillComparison: {
      matchedSkills: { type: [matchedSkillDetailSchema], default: [] },
      missingRequiredSkills: { type: [String], default: [] },
      missingPreferredSkills: { type: [String], default: [] },
      projectAlignedSkills: { type: [String], default: [] },
    },
    reasons: {
      type: [String],
      default: [],
    },
    profileSnapshotHash: {
      type: String,
      trim: true,
      default: '',
    },
    computedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

opportunityMatchSchema.index({ userId: 1, opportunityId: 1 }, { unique: true });
opportunityMatchSchema.index({ userId: 1, overallScore: -1 });

const OpportunityMatch = mongoose.model('OpportunityMatch', opportunityMatchSchema);

module.exports = OpportunityMatch;
