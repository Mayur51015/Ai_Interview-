const mongoose = require('mongoose');

const ADAPTER_TYPES = [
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
];
const CONNECTION_STATUSES = [
  'connected',
  'syncing',
  'pending_authorization',
  'partner_approval_required',
  'partner_access_required',
  'not_configured',
  'temporarily_unavailable',
  'disabled',
  'error',
  // Legacy aliases retained for backward compatibility
  'unconfigured',
  'healthy',
  'degraded',
];
const INTEGRATION_MODES = [
  'official_public_board_api',
  'official_search_api',
  'partner_api_gated',
  'manual_link_only',
  'rss_feed',
  'approved_import',
  'webhook_realtime',
];
const AUTHORIZATION_STATUSES = [
  'approved',
  'pending_authorization',
  'partner_approval_required',
  'not_applicable',
  'revoked',
];
const API_CONFIG_STATUSES = ['configured', 'missing_identifier', 'missing_credentials', 'manual_only'];

const dataUsagePermissionsSchema = new mongoose.Schema(
  {
    allowedToFetch: { type: Boolean, default: false },
    allowedToStore: { type: Boolean, default: false },
    allowedToDisplay: { type: Boolean, default: false },
    licenseReference: { type: String, trim: true, default: '', maxlength: 300 },
    authorizationGrantedBy: { type: String, trim: true, default: '', maxlength: 160 },
    authorizationDate: { type: Date, default: null },
    termsNotes: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { _id: false }
);

const providerConfigSchema = new mongoose.Schema(
  {
    boardToken: { type: String, trim: true, default: '', maxlength: 140 },
    siteName: { type: String, trim: true, default: '', maxlength: 140 },
    jobBoardName: { type: String, trim: true, default: '', maxlength: 140 },
    includeCompensation: { type: Boolean, default: true },
    companyDisplayName: { type: String, trim: true, default: '', maxlength: 160 },
    allowedDomains: { type: [String], default: [] },
    // Regional & Search configuration (Jooble / Adzuna)
    countryCode: { type: String, trim: true, lowercase: true, default: 'in', maxlength: 12 },
    regionalHost: { type: String, trim: true, default: 'in.jooble.org', maxlength: 120 },
    searchKeywords: { type: String, trim: true, default: 'software developer intern', maxlength: 200 },
    searchLocation: { type: String, trim: true, default: 'India', maxlength: 140 },
    categoryTag: { type: String, trim: true, default: '', maxlength: 80 },
    resultsPerPage: { type: Number, default: 20, min: 1, max: 50 },
    maxPagesPerSync: { type: Number, default: 2, min: 1, max: 5 },
    appIdEnvKeyName: { type: String, trim: true, default: '', maxlength: 100 },
    webhookSecretEnvKeyName: { type: String, trim: true, default: '', maxlength: 100 },
    snippetOnlyMode: { type: Boolean, default: true },
  },
  { _id: false }
);

const opportunitySourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    providerKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    adapterType: {
      type: String,
      enum: ADAPTER_TYPES,
      required: true,
    },
    providerPlatform: {
      type: String,
      trim: true,
      default: 'Authorized Partner',
      maxlength: 80,
    },
    integrationMode: {
      type: String,
      enum: INTEGRATION_MODES,
      default: 'partner_api_gated',
    },
    endpointUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    providerConfig: {
      type: providerConfigSchema,
      default: () => ({}),
    },
    dataUsagePermissions: {
      type: dataUsagePermissionsSchema,
      default: () => ({}),
    },
    authorizationStatus: {
      type: String,
      enum: AUTHORIZATION_STATUSES,
      default: 'pending_authorization',
    },
    apiConfigurationStatus: {
      type: String,
      enum: API_CONFIG_STATUSES,
      default: 'missing_credentials',
    },
    // Stores ONLY the environment variable name (e.g. PARTNER_JOBS_API_KEY) — never store raw secrets in DB.
    authEnvKeyName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    authHeaderName: {
      type: String,
      trim: true,
      default: 'Authorization',
      maxlength: 80,
    },
    authScheme: {
      type: String,
      trim: true,
      default: 'Bearer',
      maxlength: 40,
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    autoSyncEnabled: {
      type: Boolean,
      default: false,
    },
    pollIntervalMinutes: {
      type: Number,
      default: 360,
      min: 15,
      max: 10080,
    },
    rateLimitPerHour: {
      type: Number,
      default: 30,
      min: 1,
      max: 1000,
    },
    dailyQuotaLimit: {
      type: Number,
      default: 100,
      min: 1,
      max: 50000,
    },
    requestsToday: {
      type: Number,
      default: 0,
    },
    dayWindowDate: {
      type: String,
      trim: true,
      default: '',
    },
    requestsThisHour: {
      type: Number,
      default: 0,
    },
    hourWindowStartedAt: {
      type: Date,
      default: null,
    },
    nextScheduledSyncAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastTestAt: {
      type: Date,
      default: null,
    },
    lastTestStatus: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    connectionStatus: {
      type: String,
      enum: CONNECTION_STATUSES,
      default: 'not_configured',
    },
    lastSyncAt: {
      type: Date,
      default: null,
    },
    lastSuccessAt: {
      type: Date,
      default: null,
    },
    lastSyncStatus: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    lastError: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    etag: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    lastModifiedHeader: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    fieldMapping: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    stats: {
      totalFetched: { type: Number, default: 0 },
      totalCreated: { type: Number, default: 0 },
      totalUpdated: { type: Number, default: 0 },
      totalExpired: { type: Number, default: 0 },
      totalActive: { type: Number, default: 0 },
      totalDuplicatesSkipped: { type: Number, default: 0 },
      consecutiveFailures: { type: Number, default: 0 },
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    createdBySupabaseId: {
      type: String,
      trim: true,
      default: null,
    },
    updatedBySupabaseId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const OpportunitySource = mongoose.model('OpportunitySource', opportunitySourceSchema);

module.exports = OpportunitySource;
module.exports.ADAPTER_TYPES = ADAPTER_TYPES;
module.exports.CONNECTION_STATUSES = CONNECTION_STATUSES;
module.exports.INTEGRATION_MODES = INTEGRATION_MODES;
module.exports.AUTHORIZATION_STATUSES = AUTHORIZATION_STATUSES;
module.exports.API_CONFIG_STATUSES = API_CONFIG_STATUSES;
