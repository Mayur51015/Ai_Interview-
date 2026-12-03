const mongoose = require('mongoose');
const { TRACKS, EXPERIENCE_LEVELS } = require('../utils/taxonomy');

/**
 * Work Experience Sub-schema
 * Supports both individual contributor and senior/leadership career profiles.
 */
const workExperienceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    location: { type: String, default: '', trim: true },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    duration: { type: String, default: '' },
    isCurrent: { type: Boolean, default: false },
    responsibilities: { type: [String], default: [] },
    achievements: { type: [String], default: [] },
    teamSize: { type: Number, default: null }, // Leadership & management scale
    leadershipScope: { type: String, default: '', trim: true }, // e.g. "Lead 8 engineers & 2 PMs"
    source: {
      type: String,
      enum: ['manual', 'resume_extracted', 'resume_confirmed'],
      default: 'manual',
    },
    sourceResumeVersionId: { type: String, default: null },
    confirmedAt: { type: Date, default: null },
  },
  { _id: true }
);

/**
 * Certification Sub-schema
 */
const certificationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    issuer: { type: String, required: true, trim: true },
    year: { type: String, default: '' },
    issueDate: { type: String, default: '' },
    credentialUrl: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['manual', 'resume_extracted', 'resume_confirmed'],
      default: 'manual',
    },
    sourceResumeVersionId: { type: String, default: null },
    confirmedAt: { type: Date, default: null },
  },
  { _id: true }
);

/**
 * Education History Sub-schema (supports multi-degree sync alongside legacy education object)
 */
const educationEntrySchema = new mongoose.Schema(
  {
    degree: { type: String, required: true, trim: true },
    institution: { type: String, required: true, trim: true },
    graduationYear: { type: Number, default: null },
    year: { type: String, default: '' },
    gpaOrScore: { type: String, default: '' },
    source: {
      type: String,
      enum: ['manual', 'resume_extracted', 'resume_confirmed'],
      default: 'manual',
    },
    sourceResumeVersionId: { type: String, default: null },
    confirmedAt: { type: Date, default: null },
  },
  { _id: true }
);

/**
 * Project Sub-schema
 * Fully accommodates technical implementations, non-technical business deliverables,
 * campaigns, and operational restructuring.
 */
const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    role: { type: String, default: '', trim: true },
    techStack: { type: [String], default: [] }, // Preserved for technical software engineering projects
    toolsUsed: { type: [String], default: [] }, // Universal / non-technical tools (Salesforce, Excel, Jira, etc.)
    deliverables: { type: [String], default: [] }, // Quantifiable outcomes, campaign metrics, or audit findings
    link: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['manual', 'resume_extracted', 'resume_confirmed'],
      default: 'manual',
    },
    sourceResumeVersionId: { type: String, default: null },
    confirmedAt: { type: Date, default: null },
  },
  { _id: true }
);

/**
 * Profile Schema — candidate profile with extensible professional taxonomy,
 * work history, and multi-track intelligence.
 */
const profileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    headline: {
      type: String,
      maxlength: [150, 'Headline cannot exceed 150 characters'],
      default: '',
      trim: true,
    },
    bio: {
      type: String,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: '',
    },
    // Professional Taxonomy Extensions (Phase 1)
    careerTrack: {
      type: String,
      enum: Object.values(TRACKS),
      default: TRACKS.UNSPECIFIED,
      index: true,
    },
    experienceLevel: {
      type: String,
      enum: Object.keys(EXPERIENCE_LEVELS),
      default: 'UNSPECIFIED',
      index: true,
    },
    yearsOfExperience: {
      type: Number,
      default: null, // Null indicates unknown/unspecified legacy profile; 0 is reserved for genuine freshers
      min: 0,
      max: 60,
    },
    targetRoleId: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    targetRole: {
      type: String,
      default: '',
      trim: true,
    },
    customRoleTitle: {
      type: String,
      default: '',
      trim: true,
    },
    currentStatus: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    functionalDomain: {
      type: String,
      default: '',
      trim: true,
    },
    onboardingStatus: {
      type: String,
      enum: ['pending', 'completed'],
      default: 'pending',
      index: true,
    },
    // Skills: Preserves legacy skills array, mirrored with professionalSkills
    skills: {
      type: [String],
      default: [],
    },
    professionalSkills: {
      type: [String],
      default: [],
    },
    skillCategories: {
      technical: { type: [String], default: [] },
      soft: { type: [String], default: [] },
      programmingLanguages: { type: [String], default: [] },
      frameworks: { type: [String], default: [] },
      tools: { type: [String], default: [] },
    },
    professionalSummary: {
      type: String,
      maxlength: [1500, 'Professional summary cannot exceed 1500 characters'],
      default: '',
    },
    // Work History & Credentials
    workExperience: {
      type: [workExperienceSchema],
      default: [],
    },
    certifications: {
      type: [certificationSchema],
      default: [],
    },
    education: {
      degree: { type: String, default: '' },
      institution: { type: String, default: '' },
      graduationYear: { type: Number },
    },
    educationHistory: {
      type: [educationEntrySchema],
      default: [],
    },
    projects: {
      type: [projectSchema],
      default: [],
    },
    achievements: {
      type: [String],
      default: [],
    },
    languages: {
      type: [String],
      default: [],
    },
    relevantDomains: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      default: '',
    },
    socialLinks: {
      linkedin: { type: String, default: '' },
      github: { type: String, default: '' },
      portfolio: { type: String, default: '' },
      website: { type: String, default: '' },
      twitter: { type: String, default: '' },
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    // Stats synced from performance metrics for quick profile display
    stats: {
      totalInterviews: { type: Number, default: 0 },
      averageScore: { type: Number, default: 0 },
      totalPosts: { type: Number, default: 0 },
    },
    // Field provenance distinguishing manual, extracted, and user-confirmed inputs
    fieldSources: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    // Resume-to-profile synchronization state & bounded audit log
    resumeSyncState: {
      lastSyncedResumeId: { type: String, default: null },
      lastSyncedVersionNumber: { type: Number, default: null },
      lastSyncedAt: { type: Date, default: null },
      pendingReviewVersionId: { type: String, default: null },
      appliedSyncIds: { type: [String], default: [] },
      auditHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    // Relational synchronization tracking & reconciliation state
    syncStatus: {
      mysqlSynced: { type: Boolean, default: true },
      lastSyncedAt: { type: Date, default: Date.now },
      syncError: { type: String, default: null },
      retryCount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

// Pre-save hook: ensure bidirectional sync between `skills` and `professionalSkills`
profileSchema.pre('save', function (next) {
  if (this.isModified('skills') && !this.isModified('professionalSkills')) {
    this.professionalSkills = this.skills;
  } else if (this.isModified('professionalSkills') && !this.isModified('skills')) {
    this.skills = this.professionalSkills;
  }
  next();
});

module.exports = mongoose.model('Profile', profileSchema);
