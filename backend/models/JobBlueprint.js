const mongoose = require('mongoose');

const blueprintQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    questionText: { type: String, required: true, trim: true },
    competency: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['technical', 'behavioral', 'communication', 'system_design', 'domain'],
      default: 'technical',
    },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
    },
    rationale: { type: String, default: '' },
    expectedTopics: { type: [String], default: [] },
  },
  { _id: false }
);

const jobBlueprintSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Blueprint title is required'],
      trim: true,
      maxlength: 200,
    },
    targetRole: {
      type: String,
      required: [true, 'Target role is required'],
      trim: true,
      maxlength: 140,
    },
    companyName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    sourceType: {
      type: String,
      enum: ['pasted_jd', 'role_recommendation'],
      default: 'pasted_jd',
    },
    jobDescriptionText: {
      type: String,
      default: '',
      maxlength: 15000,
    },
    sourceBasis: {
      type: String,
      default: '',
    },
    responsibilities: { type: [String], default: [] },
    requiredTechnicalSkills: { type: [String], default: [] },
    preferredSkills: { type: [String], default: [] },
    tools: { type: [String], default: [] },
    technicalCompetencies: { type: [String], default: [] },
    behavioralCompetencies: { type: [String], default: [] },
    communicationRequirements: { type: [String], default: [] },
    recommendedQuestions: {
      type: [blueprintQuestionSchema],
      default: [],
    },
    resumeAlignmentSnapshot: {
      hasResume: { type: Boolean, default: false },
      resumeVersion: { type: Number, default: null },
      matchedSkills: { type: [String], default: [] },
      missingSkills: { type: [String], default: [] },
      matchPercentage: { type: Number, min: 0, max: 100, default: null },
      summary: { type: String, default: '' },
    },
    skillGapSnapshot: {
      available: { type: Boolean, default: false },
      readinessScore: { type: Number, min: 0, max: 100, default: null },
      matchedCoreSkills: { type: [String], default: [] },
      criticalMissingSkills: { type: [String], default: [] },
    },
    userNotes: {
      type: String,
      default: '',
      maxlength: 4000,
    },
    linkedInterviewIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
      },
    ],
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobApplication',
      default: null,
      index: true,
    },
  },
  { timestamps: true }
);

jobBlueprintSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('JobBlueprint', jobBlueprintSchema);
