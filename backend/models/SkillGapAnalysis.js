const mongoose = require('mongoose');

const evaluatedRequirementSchema = new mongoose.Schema(
  {
    skillId: { type: String, required: true },
    canonicalName: { type: String, required: true },
    importance: { type: String, enum: ['CORE', 'IMPORTANT', 'NICE_TO_HAVE', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'], default: 'IMPORTANT' },
    requiredProficiency: { type: Number, required: true },
    candidateProficiency: { type: Number, default: 0 },
    proficiencyGap: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['MET', 'PARTIAL', 'PARTIALLY_MET', 'GAP', 'CRITICAL_GAP', 'UNASSESSED'],
      required: true,
    },
    confidence: { type: Number, default: 0 },
    evidenceCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const recommendationItemSchema = new mongoose.Schema(
  {
    recommendationId: { type: String, required: true },
    skillId: { type: String, required: true },
    skillName: { type: String, required: true },
    targetRole: { type: String, default: '' },
    priority: { type: String, enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'], required: true },
    estimatedEffort: { type: String, default: '1-2 weeks' },
    suggestedAction: { type: String, required: true },
    targetPlatformModule: {
      type: String,
      enum: ['coding_playground', 'technical_interview', 'hr_simulator', 'resume_builder', 'general'],
      default: 'technical_interview',
      required: true,
    },
    actionUrl: { type: String, default: '/interview', required: true },
    rationale: { type: String, default: '' },
    prerequisites: [{ type: String }],
  },
  { _id: false }
);

const skillGapAnalysisSchema = new mongoose.Schema(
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
      index: true,
    },
    targetRole: {
      type: String,
      required: true,
      index: true,
    },
    roleProfile: {
      roleId: String,
      roleTitle: String,
      description: String,
      seniority: String,
    },
    roleAlignmentScore: {
      type: Number,
      required: true,
      default: 0,
    },
    gapBreakdown: {
      totalRequiredSkills: { type: Number, default: 0 },
      metRequirementsCount: { type: Number, default: 0 },
      partialRequirementsCount: { type: Number, default: 0 },
      criticalGapsCount: { type: Number, default: 0 },
      unassessedRequirementsCount: { type: Number, default: 0 },
    },
    evaluatedRequirements: [evaluatedRequirementSchema],
    recommendations: [recommendationItemSchema],
    executiveSummary: {
      type: String,
      default: '',
    },
    actionPlanBrief: [{ type: String }],
    disclaimer: {
      type: String,
      default:
        'This competency analysis and skill-gap report is an evidence-based diagnostic tool designed to guide personal learning and interview preparation. It must never be presented or relied upon as a definitive hiring decision or guaranteed measure of professional ability.',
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

skillGapAnalysisSchema.index({ userId: 1, targetRole: 1, isLatest: 1 });
skillGapAnalysisSchema.index({ candidateUuid: 1, targetRole: 1, isLatest: 1 });

module.exports = mongoose.model('SkillGapAnalysis', skillGapAnalysisSchema);
