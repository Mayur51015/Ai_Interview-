const jsonFeedAdapter = require('./jsonFeedAdapter');
const rssFeedAdapter = require('./rssFeedAdapter');
const greenhouseAdapter = require('./greenhouseAdapter');
const leverAdapter = require('./leverAdapter');
const ashbyAdapter = require('./ashbyAdapter');
const joobleAdapter = require('./joobleAdapter');
const adzunaAdapter = require('./adzunaAdapter');
const { linkedinAdapter, unstopAdapter } = require('./partnerGatedAdapters');

function getAdapter(adapterType) {
  switch (adapterType) {
    case 'rss_feed':
      return rssFeedAdapter;
    case 'greenhouse':
      return greenhouseAdapter;
    case 'lever':
      return leverAdapter;
    case 'ashby':
      return ashbyAdapter;
    case 'jooble':
      return joobleAdapter;
    case 'adzuna':
      return adzunaAdapter;
    case 'linkedin_partner':
      return linkedinAdapter;
    case 'unstop_partner':
      return unstopAdapter;
    case 'official_api':
    case 'partner_feed':
    case 'approved_import':
      return jsonFeedAdapter;
    default:
      throw new Error(`Unsupported opportunity adapter type: ${adapterType}`);
  }
}

const CONNECTION_DISPLAY_LABELS = {
  connected: 'Connected',
  syncing: 'Syncing',
  pending_authorization: 'Pending Authorization',
  partner_approval_required: 'Partner Access Required',
  partner_access_required: 'Partner Access Required',
  not_configured: 'Not Configured',
  temporarily_unavailable: 'Temporarily Unavailable',
  error: 'Error',
  disabled: 'Disabled',
  // Legacy mappings
  healthy: 'Connected',
  unconfigured: 'Not Configured',
  degraded: 'Error',
};

const CANONICAL_REGISTRY_STATE = {
  connected: 'CONNECTED',
  healthy: 'CONNECTED',
  syncing: 'SYNCING',
  error: 'ERROR',
  degraded: 'ERROR',
  temporarily_unavailable: 'ERROR',
  not_configured: 'NOT_CONFIGURED',
  unconfigured: 'NOT_CONFIGURED',
  pending_authorization: 'NOT_CONFIGURED',
  partner_approval_required: 'PARTNER_ACCESS_REQUIRED',
  partner_access_required: 'PARTNER_ACCESS_REQUIRED',
  disabled: 'DISABLED',
};

function getConnectorSummary(source) {
  const adapter = getAdapter(source.adapterType);
  const status = typeof adapter.getSourceStatus === 'function' ? adapter.getSourceStatus(source) : adapter.getAdapterStatus(source);
  const resolvedConnectionStatus =
    status.connectionStatus ||
    (!source.enabled
      ? 'disabled'
      : status.configured
      ? source.lastSuccessAt
        ? 'connected'
        : 'not_configured'
      : 'not_configured');

  const todayUtc = new Date().toISOString().slice(0, 10);
  const requestsToday = source.dayWindowDate === todayUtc ? Number(source.requestsToday) || 0 : 0;

  return {
    _id: source._id,
    name: source.name,
    providerKey: source.providerKey,
    providerPlatform: source.providerPlatform || source.name,
    adapterType: source.adapterType,
    integrationMode: source.integrationMode || 'partner_api_gated',
    endpointUrl: source.endpointUrl ? '[CONFIGURED_URL]' : '',
    endpointPreview: source.endpointUrl
      ? (() => {
          try {
            const u = new URL(source.endpointUrl);
            return `${u.protocol}//${u.host}${u.pathname}`;
          } catch {
            return 'Configured';
          }
        })()
      : '',
    providerConfig: {
      boardSlug: source.providerConfig?.boardToken || '',
      siteName: source.providerConfig?.siteName || '',
      jobBoardName: source.providerConfig?.jobBoardName || '',
      includeCompensation: source.providerConfig?.includeCompensation !== false,
      companyDisplayName: source.providerConfig?.companyDisplayName || '',
      allowedDomains: source.providerConfig?.allowedDomains || [],
      countryCode: source.providerConfig?.countryCode || 'in',
      regionalHost: source.providerConfig?.regionalHost || 'in.jooble.org',
      searchKeywords: source.providerConfig?.searchKeywords || '',
      searchLocation: source.providerConfig?.searchLocation || '',
      categoryTag: source.providerConfig?.categoryTag || '',
      resultsPerPage: source.providerConfig?.resultsPerPage || 20,
      maxPagesPerSync: source.providerConfig?.maxPagesPerSync || 2,
      appIdEnvKeyName: source.providerConfig?.appIdEnvKeyName || '',
      webhookSecretEnvKeyName: source.providerConfig?.webhookSecretEnvKeyName || '',
      snippetOnlyMode: source.providerConfig?.snippetOnlyMode !== false,
    },
    dataUsagePermissions: {
      allowedToFetch: Boolean(source.dataUsagePermissions?.allowedToFetch),
      allowedToStore: Boolean(source.dataUsagePermissions?.allowedToStore),
      allowedToDisplay: Boolean(source.dataUsagePermissions?.allowedToDisplay),
      licenseReference: source.dataUsagePermissions?.licenseReference || '',
      approvedBy: source.dataUsagePermissions?.authorizationGrantedBy || '',
      approvedAt: source.dataUsagePermissions?.authorizationDate || null,
      termsNotes: source.dataUsagePermissions?.termsNotes || '',
    },
    authEnvKeyName: source.authEnvKeyName || '',
    hasEnvKey: Boolean(
      source.authEnvKeyName && process.env[source.authEnvKeyName] && String(process.env[source.authEnvKeyName]).trim()
    ),
    enabled: Boolean(source.enabled),
    autoSyncEnabled: Boolean(source.autoSyncEnabled),
    pollIntervalMinutes: source.pollIntervalMinutes,
    rateLimitPerHour: source.rateLimitPerHour,
    dailyQuotaLimit: source.dailyQuotaLimit || 100,
    requestsToday,
    connectionStatus: resolvedConnectionStatus,
    registryStatus: CANONICAL_REGISTRY_STATE[resolvedConnectionStatus] || 'NOT_CONFIGURED',
    connectionStatusLabel: CONNECTION_DISPLAY_LABELS[resolvedConnectionStatus] || resolvedConnectionStatus,
    apiConfigurationStatus: status.apiConfigurationStatus || source.apiConfigurationStatus || 'missing_credentials',
    approvalStatus: status.authorizationStatus || source.authorizationStatus || 'pending_authorization',
    configurationStatusReason: status.reason,
    lastSyncAt: source.lastSyncAt,
    lastSuccessAt: source.lastSuccessAt,
    nextScheduledSyncAt: source.nextScheduledSyncAt || null,
    lastTestAt: source.lastTestAt || null,
    lastTestStatus: source.lastTestStatus || '',
    lastSyncStatus: source.lastSyncStatus,
    lastError: source.lastError,
    stats: {
      totalFetched: source.stats?.totalFetched || 0,
      totalCreated: source.stats?.totalCreated || 0,
      totalUpdated: source.stats?.totalUpdated || 0,
      totalExpired: source.stats?.totalExpired || 0,
      totalActive: source.stats?.totalActive || 0,
      totalDuplicatesSkipped: source.stats?.totalDuplicatesSkipped || 0,
      consecutiveFailures: source.stats?.consecutiveFailures || 0,
    },
    notes: source.notes || '',
  };
}

module.exports = {
  getAdapter,
  getConnectorSummary,
  CONNECTION_DISPLAY_LABELS,
  CANONICAL_REGISTRY_STATE,
};
