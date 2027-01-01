const mongoose = require('mongoose');

const OPPORTUNITY_TYPES = ['job', 'internship'];
const WORK_MODES = ['remote', 'hybrid', 'onsite', 'flexible', 'unspecified'];
const EXPERIENCE_LEVELS = ['fresher', 'entry', 'junior', 'mid', 'senior', 'any', 'unspecified'];
const SOURCE_CATEGORIES = ['internal', 'external'];
const SOURCE_TYPES = [
  'internal_recruiter',
  'internal_admin',
  'official_api',
  'partner_feed',
  'rss_feed',
  'approved_import',
  'greenhouse',
  'lever',
  'ashby',
  'jooble',
  'adzuna',
  'linkedin_partner',
  'unstop_partner',
  'student_manual_external',
];
const IMPORT_METHODS = [
  'recruiter_posted',
  'official_board_api',
  'partner_api',
  'rss_feed',
  'approved_import',
  'student_manual_import',
  'scheduled_polling',
  'on_demand_search',
  'webhook_realtime',
];
const DATA_ORIGINS = ['internal_verified', 'provider_verified', 'student_submitted'];
const OPPORTUNITY_STATUSES = [
  'active',
  'expired',
  'removed',
  'unavailable',
  'pending_verification',
  'closed',
  'draft',
];
const VERIFICATION_STATUSES = ['verified', 'pending_verification', 'flagged', 'rejected'];
const DUPLICATE_STATUSES = ['none', 'suspected', 'merged', 'distinct_confirmed'];

const sourceAttributionSchema = new mongoose.Schema(
  {
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OpportunitySource',
      default: null,
    },
    sourceName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 140,
    },
    sourceType: {
      type: String,
      enum: SOURCE_TYPES,
      default: 'approved_import',
    },
    sourceExternalId: {
      type: String,
      trim: true,
      default: '',
      maxlength: 180,
    },
    url: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const compensationSchema = new mongoose.Schema(
  {
    minAmount: { type: Number, default: null },
    maxAmount: { type: Number, default: null },
    currency: { type: String, trim: true, default: '', maxlength: 16 },
    period: {
      type: String,
      enum: ['year', 'month', 'hour', 'stipend', ''],
      default: '',
    },
    rawText: { type: String, trim: true, default: '', maxlength: 160 },
  },
  { _id: false }
);

const eligibilityRulesSchema = new mongoose.Schema(
  {
    requiredDegrees: { type: [String], default: [] },
    allowedGraduationYears: { type: [Number], default: [] },
    minExperienceYears: { type: Number, default: null },
    maxExperienceYears: { type: Number, default: null },
    requiredMandatorySkills: { type: [String], default: [] },
    notes: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { _id: false }
);

const opportunitySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    normalizedTitle: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    normalizedCompanyName: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    companyLogoUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    opportunityType: {
      type: String,
      enum: OPPORTUNITY_TYPES,
      default: 'job',
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 15000,
    },
    descriptionSummary: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    preferredSkills: {
      type: [String],
      default: [],
    },
    requiredQualifications: {
      type: [String],
      default: [],
    },
    eligibleDegrees: {
      type: [String],
      default: [],
    },
    eligibleGraduationYears: {
      type: [Number],
      default: [],
    },
    canonicalRoleSlug: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    canonicalTrack: {
      type: String,
      enum: ['tech', 'non_tech', 'both', ''],
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    location: {
      type: String,
      trim: true,
      default: 'Unspecified',
      maxlength: 160,
    },
    normalizedLocation: {
      type: String,
      trim: true,
      default: '',
    },
    workMode: {
      type: String,
      enum: WORK_MODES,
      default: 'unspecified',
      index: true,
    },
    experienceLevel: {
      type: String,
      enum: EXPERIENCE_LEVELS,
      default: 'unspecified',
      index: true,
    },
    minExperienceYears: {
      type: Number,
      default: null,
    },
    maxExperienceYears: {
      type: Number,
      default: null,
    },
    internshipDurationMonths: {
      type: Number,
      default: null,
    },
    compensation: {
      type: compensationSchema,
      default: () => ({}),
    },
    postedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    applicationDeadline: {
      type: Date,
      default: null,
      index: true,
    },
    lastVerifiedAt: {
      type: Date,
      default: Date.now,
    },
    sourceCategory: {
      type: String,
      enum: SOURCE_CATEGORIES,
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: SOURCE_TYPES,
      required: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OpportunitySource',
      default: null,
      index: true,
    },
    sourceName: {
      type: String,
      trim: true,
      default: 'MaVi Verified Recruiter',
      maxlength: 140,
    },
    sourcePlatform: {
      type: String,
      trim: true,
      default: 'MaVi Internal',
      maxlength: 80,
    },
    importMethod: {
      type: String,
      enum: IMPORT_METHODS,
      default: 'recruiter_posted',
    },
    dataOrigin: {
      type: String,
      enum: DATA_ORIGINS,
      default: 'internal_verified',
    },
    isPrivateUserSubmission: {
      type: Boolean,
      default: false,
      index: true,
    },
    submittedByUserId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    retrievedAt: {
      type: Date,
      default: Date.now,
    },
    licenseReference: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    sourceSyncStatus: {
      type: String,
      enum: ['synced', 'stale', 'unavailable', 'manual_entry'],
      default: 'synced',
    },
    isNewlyDiscovered: {
      type: Boolean,
      default: false,
    },
    discoveredAt: {
      type: Date,
      default: Date.now,
    },
    missedSyncCount: {
      type: Number,
      default: 0,
    },
    attributionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    sourceExternalId: {
      type: String,
      trim: true,
      default: null,
      maxlength: 180,
    },
    recruiterSupabaseId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    recruiterName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 160,
    },
    originalUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    applicationUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    canonicalUrl: {
      type: String,
      trim: true,
      default: null,
      maxlength: 1000,
    },
    applyMethod: {
      type: String,
      enum: ['internal_mavi', 'external_link'],
      default: 'external_link',
    },
    dedupeFingerprint: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    sourceAttributions: {
      type: [sourceAttributionSchema],
      default: [],
    },
    duplicateClusterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
      index: true,
    },
    isPrimaryDuplicate: {
      type: Boolean,
      default: true,
    },
    duplicateStatus: {
      type: String,
      enum: DUPLICATE_STATUSES,
      default: 'none',
      index: true,
    },
    duplicateMatchReasons: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: OPPORTUNITY_STATUSES,
      default: 'active',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'verified',
      index: true,
    },
    verifiedBySupabaseId: {
      type: String,
      trim: true,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    moderationNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    eligibilityRules: {
      type: eligibilityRulesSchema,
      default: () => ({}),
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

opportunitySchema.index(
  { sourceId: 1, sourceExternalId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      sourceId: { $type: 'objectId' },
      sourceExternalId: { $type: 'string', $gt: '' },
    },
  }
);

opportunitySchema.index(
  { canonicalUrl: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isPrivateUserSubmission: false,
      canonicalUrl: { $type: 'string', $gt: '' },
    },
  }
);

opportunitySchema.index(
  { submittedByUserId: 1, canonicalUrl: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isPrivateUserSubmission: true,
      submittedByUserId: { $type: 'string', $gt: '' },
      canonicalUrl: { $type: 'string', $gt: '' },
    },
  }
);

opportunitySchema.index({ status: 1, verificationStatus: 1, opportunityType: 1, postedAt: -1 });
opportunitySchema.index({ dedupeFingerprint: 1, status: 1 });
opportunitySchema.index({ title: 'text', companyName: 'text', description: 'text' });

const Opportunity = mongoose.model('Opportunity', opportunitySchema);

module.exports = Opportunity;
module.exports.OPPORTUNITY_TYPES = OPPORTUNITY_TYPES;
module.exports.WORK_MODES = WORK_MODES;
module.exports.EXPERIENCE_LEVELS = EXPERIENCE_LEVELS;
module.exports.SOURCE_CATEGORIES = SOURCE_CATEGORIES;
module.exports.SOURCE_TYPES = SOURCE_TYPES;
module.exports.OPPORTUNITY_STATUSES = OPPORTUNITY_STATUSES;
module.exports.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
module.exports.DUPLICATE_STATUSES = DUPLICATE_STATUSES;
module.exports.IMPORT_METHODS = IMPORT_METHODS;
module.exports.DATA_ORIGINS = DATA_ORIGINS;
