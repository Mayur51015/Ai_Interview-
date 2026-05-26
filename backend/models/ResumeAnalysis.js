const mongoose = require('mongoose');

/**
 * ResumeAnalysis — stores AI-generated analysis for a user resume.
 */
const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    targetRole: {
      type: String,
      required: true,
    },
    rawText: {
      type: String,
      default: '',
    },
    skillSummary: {
      type: String,
      default: '',
    },
    skillsDetected: {
      type: [String],
      default: [],
    },
    missingSkills: {
      type: [String],
      default: [],
    },
    weakSections: [
      {
        section: String,
        issue: String,
      },
    ],
    resumeScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    recommendations: {
      type: [String],
      default: [],
    },
    analysisNotes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

resumeAnalysisSchema.index({ userId: 1, targetRole: 1 });

module.exports = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
