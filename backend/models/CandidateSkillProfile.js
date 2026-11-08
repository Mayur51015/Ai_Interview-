const mongoose = require('mongoose');

const skillEvidenceSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ['coding_assessment', 'technical_interview', 'project_evidence', 'project', 'resume', 'human_interview', 'manual_assessment'],
      required: true,
    },
    sourceReference: { type: String, default: '' },
    evidenceSummary: { type: String, default: '' },
    proficiencyScore: { type: Number, default: 0 },
    confidence: { type: Number, default: 0 },
    recencyDate: { type: String, default: '' },
  },
  { _id: false }
);

const competencyItemSchema = new mongoose.Schema(
  {
    skillId: { type: String, required: true },
    canonicalName: { type: String, required: true },
    category: { type: String, required: true },
    classification: {
      type: String,
      enum: ['DEMONSTRATED', 'DEVELOPING', 'NEEDS_ASSESSMENT', 'JOB_REQUIREMENT_GAP'],
      required: true,
    },
    compositeScore: { type: Number, required: true },
    confidence: { type: Number, required: true },
    sourcesCount: { type: Number, default: 0 },
    sources: [skillEvidenceSchema],
    recommendationHint: { type: String, default: '' },
  },
  { _id: false }
);

const categorySummarySchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    categoryLabel: { type: String, default: '' },
    skillsCount: { type: Number, default: 0 },
    averageProficiency: { type: Number, default: 0 },
    demonstratedCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const candidateSkillProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    candidateUuid: {
      type: String,
      required: false,
      index: true,
    },
    analysisId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    competencies: [competencyItemSchema],
    categoryBreakdown: [categorySummarySchema],
    overallConfidence: {
      type: Number,
      default: 0,
    },
    totalSkillsEvaluated: {
      type: Number,
      default: 0,
    },
    demonstratedCount: {
      type: Number,
      default: 0,
    },
    developingCount: {
      type: Number,
      default: 0,
    },
    needsAssessmentCount: {
      type: Number,
      default: 0,
    },
    evidenceSummary: {
      codingSubmissionsCount: { type: Number, default: 0 },
      interviewsCount: { type: Number, default: 0 },
      projectsCount: { type: Number, default: 0 },
      hasResume: { type: Boolean, default: false },
    },
    disclaimer: {
      type: String,
      default:
        'This competency analysis and skill-gap report is an evidence-based diagnostic tool designed to guide personal learning and interview preparation. It must never be presented or relied upon as a definitive hiring decision or guaranteed measure of professional ability.',
    },
    analyzedAt: {
      type: Date,
      default: Date.now,
    },
    isLatest: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Optimize query for candidate's latest profile
candidateSkillProfileSchema.index({ userId: 1, isLatest: 1 });
candidateSkillProfileSchema.index({ candidateUuid: 1, isLatest: 1 });

module.exports = mongoose.model('CandidateSkillProfile', candidateSkillProfileSchema);
