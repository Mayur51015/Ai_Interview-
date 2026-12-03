const mongoose = require('mongoose');
const crypto = require('crypto');

/**
 * ResumeAnalysis — MongoDB Document Schema
 * Stores comprehensive AI resume intelligence, version history, ATS scorecards,
 * structured extraction (Work Experience, Projects, Education, Certifications, Skills),
 * JD match results, and tailored questions.
 */
const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: String, // Supabase UUID string or ObjectId string
      required: true,
      index: true,
    },
    versionNumber: {
      type: Number,
      default: 1,
      index: true,
    },
    versionId: {
      type: String,
      default: () => crypto.randomUUID(),
      index: true,
    },
    isLatest: {
      type: Boolean,
      default: false,
      index: true,
    },
    isLatestAttempt: {
      type: Boolean,
      default: true,
      index: true,
    },
    isLatestSuccessful: {
      type: Boolean,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['UPLOADED', 'EXTRACTING', 'EXTRACTED', 'ANALYZING', 'COMPLETED', 'RETRYABLE_FAILURE', 'FAILED'],
      default: 'UPLOADED',
      index: true,
    },
    extractionQuality: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'POOR', 'UNREADABLE'],
      default: 'HIGH',
    },
    isPartial: {
      type: Boolean,
      default: false,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    lastRetryAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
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
      linkedin: { type: String, default: '' },
      github: { type: String, default: '' },
      portfolio: { type: String, default: '' },
    },
    atsScore: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    scoreBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    summary: {
      type: String,
      default: '',
    },
    skills: {
      languages: { type: [String], default: [] },
      frameworks: { type: [String], default: [] },
      databases: { type: [String], default: [] },
      cloudAndDevops: { type: [String], default: [] },
      tools: { type: [String], default: [] },
      soft: { type: [String], default: [] },
      technical: { type: [String], default: [] },
    },
    sections: {
      hasContact: { type: Boolean, default: false },
      hasSummary: { type: Boolean, default: false },
      hasExperience: { type: Boolean, default: false },
      hasSkills: { type: Boolean, default: false },
      hasProjects: { type: Boolean, default: false },
      hasEducation: { type: Boolean, default: false },
      hasCertifications: { type: Boolean, default: false },
    },
    workExperience: [
      {
        title: { type: String, default: '' },
        role: { type: String, default: '' },
        company: { type: String, default: '' },
        startDate: { type: String, default: '' },
        endDate: { type: String, default: '' },
        duration: { type: String, default: '' },
        isCurrent: { type: Boolean, default: false },
        responsibilities: { type: [String], default: [] },
        highlights: { type: [String], default: [] },
      },
    ],
    workExperienceHighlights: {
      type: [String],
      default: [],
    },
    projects: [
      {
        title: { type: String, default: '' },
        technologies: { type: [String], default: [] },
        techStack: { type: [String], default: [] },
        description: { type: String, default: '' },
        highlights: { type: [String], default: [] },
        link: { type: String, default: '' },
      },
    ],
    education: [
      {
        degree: { type: String, default: '' },
        institution: { type: String, default: '' },
        year: { type: String, default: '' },
        graduationYear: { type: Number, default: null },
        gpaOrScore: { type: String, default: '' },
      },
    ],
    certifications: [
      {
        name: { type: String, default: '' },
        issuer: { type: String, default: '' },
        year: { type: String, default: '' },
        credentialUrl: { type: String, default: '' },
      },
    ],
    achievements: {
      type: [String],
      default: [],
    },
    spokenLanguages: {
      type: [String],
      default: [],
    },
    relevantDomains: {
      type: [String],
      default: [],
    },
    quantifiableMetrics: {
      type: [String],
      default: [],
    },
    extractionMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    profileSync: {
      status: {
        type: String,
        enum: ['PENDING_REVIEW', 'PARTIALLY_SYNCED', 'SYNCED', 'DISMISSED', 'FAILED'],
        default: 'PENDING_REVIEW',
      },
      lastPreviewedAt: { type: Date, default: null },
      lastSyncedAt: { type: Date, default: null },
      lastSyncId: { type: String, default: null },
      syncCount: { type: Number, default: 0 },
      lastAppliedSummary: { type: mongoose.Schema.Types.Mixed, default: null },
      lastError: { type: String, default: null },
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
    extractedSkillDetails: {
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
resumeAnalysisSchema.index({ userId: 1, versionNumber: -1 }, { unique: true });
resumeAnalysisSchema.index({ userId: 1, isLatest: 1 });
resumeAnalysisSchema.index({ userId: 1, isLatestSuccessful: 1 });
resumeAnalysisSchema.index({ userId: 1, isLatestAttempt: 1 });

// Ensure any old compiled schema is purged
if (mongoose.models && mongoose.models.ResumeAnalysis) {
  delete mongoose.models.ResumeAnalysis;
}

module.exports = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
