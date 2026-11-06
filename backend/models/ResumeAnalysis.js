const mongoose = require('mongoose');

/**
 * ResumeAnalysis — MongoDB Document Schema
 * Stores comprehensive AI resume intelligence, ATS scorecards, JD match results, and tailored questions.
 */
const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: String, // Supabase UUID string or ObjectId string
      required: true,
      index: true,
    },
    targetRole: {
      type: String,
      default: 'Software Engineer',
    },
    fileName: {
      type: String,
      default: '',
    },
    fileId: {
      type: String,
      default: null,
    },
    fileUrl: {
      type: String,
      default: null,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    wordCount: {
      type: Number,
      default: 0,
    },
    rawText: {
      type: String,
      default: '',
    },
    candidateInfo: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      github: { type: String, default: '' },
    },
    atsScore: {
      type: Number,
      default: 70,
      min: 0,
      max: 100,
    },
    summary: {
      type: String,
      default: '',
    },
    skills: {
      technical: { type: [String], default: [] },
      soft: { type: [String], default: [] },
      tools: { type: [String], default: [] },
    },
    sections: {
      hasEducation: { type: Boolean, default: false },
      hasExperience: { type: Boolean, default: false },
      hasProjects: { type: Boolean, default: false },
      hasSkills: { type: Boolean, default: false },
      hasContact: { type: Boolean, default: false },
    },
    workExperienceHighlights: {
      type: [String],
      default: [],
    },
    atsFeedback: {
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      missingEssentialSections: { type: [String], default: [] },
    },
    lastJdMatch: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    tailoredQuestions: {
      type: Array,
      default: [],
    },
  },
  {
    timestamps: true,
    strict: false,
  }
);

resumeAnalysisSchema.index({ userId: 1, createdAt: -1 });

// Ensure any old compiled schema is purged
if (mongoose.models && mongoose.models.ResumeAnalysis) {
  delete mongoose.models.ResumeAnalysis;
}

module.exports = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
