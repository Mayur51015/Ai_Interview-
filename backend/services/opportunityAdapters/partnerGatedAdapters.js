const { BaseOpportunityAdapter, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Partner-Gated Adapter for LinkedIn and Unstop.
 * Compliance policy:
 *  - LinkedIn does NOT offer an open public job search/read API (Job Posting API is partner-restricted syndication).
 *  - Unstop does NOT provide an open self-serve developer API (requires enterprise partnership agreement).
 *  - Scraping, automated logins, or headless crawling of either platform are strictly disallowed.
 *  - Until an approved partnership endpoint + credentials + dataUsagePermissions are verified, both report
 *    `partner_approval_required` and support Manual External Link Import by students.
 */
class PartnerGatedAdapter extends BaseOpportunityAdapter {
  constructor(platformName) {
    super();
    this.platformName = platformName;
  }

  getSourceStatus(source) {
    if (!source) {
      return {
        configured: false,
        connectionStatus: 'partner_approval_required',
        apiConfigurationStatus: 'manual_only',
        authorizationStatus: 'partner_approval_required',
        reason: `${this.platformName} requires approved partnership access. Manual opportunity link import is supported.`,
      };
    }
    if (!source.enabled) {
      return {
        configured: false,
        connectionStatus: 'disabled',
        apiConfigurationStatus: 'manual_only',
        authorizationStatus: source.authorizationStatus || 'partner_approval_required',
        reason: `${this.platformName} connector is disabled by administrator.`,
      };
    }

    const perms = source.dataUsagePermissions || {};
    const hasEndpoint = validateSafeExternalUrl(source.endpointUrl).valid || Boolean(source._allowLoopbackForTest);
    const hasEnvCred = Boolean(
      source.authEnvKeyName && process.env[source.authEnvKeyName] && String(process.env[source.authEnvKeyName]).trim()
    );

    if (
      source.authorizationStatus !== 'approved' ||
      !perms.allowedToFetch ||
      !perms.allowedToDisplay ||
      !perms.licenseReference
    ) {
      return {
        configured: false,
        connectionStatus: 'partner_approval_required',
        apiConfigurationStatus: 'manual_only',
        authorizationStatus: 'partner_approval_required',
        reason: `${this.platformName} automated API access requires approved partner agreement & license reference. Unauthorized scraping is disabled; use Manual Link Import instead.`,
      };
    }

    if (!hasEndpoint || !hasEnvCred) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: !hasEnvCred ? 'missing_credentials' : 'missing_identifier',
        authorizationStatus: 'approved',
        reason: `${this.platformName} partner approval recorded, awaiting authorized HTTPS endpoint or environment token (${source.authEnvKeyName || 'unset'}).`,
      };
    }

    const hasVerifiedSync = Boolean(source.lastSuccessAt);
    return {
      configured: true,
      connectionStatus: hasVerifiedSync ? 'connected' : 'pending_authorization',
      apiConfigurationStatus: 'configured',
      authorizationStatus: 'approved',
      reason: hasVerifiedSync
        ? `Connected to authorized ${this.platformName} partner endpoint.`
        : 'Approved partner endpoint configured; awaiting successful test synchronization.',
    };
  }

  getAdapterStatus(source) {
    return this.getSourceStatus(source);
  }

  async fetchOpportunities(source, { transport = null } = {}) {
    const status = this.getSourceStatus(source);
    if (!status.configured) {
      return {
        status: 'unconfigured',
        reason: status.reason,
        rawRecords: [],
        notModified: false,
      };
    }

    const fetchFn = transport || global.fetch;
    const headers = {
      Accept: 'application/json',
      Authorization: `${source.authScheme || 'Bearer'} ${String(process.env[source.authEnvKeyName]).trim()}`,
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+authorized-partner-connector)',
    };
    const res = await fetchFn(source.endpointUrl, { method: 'GET', headers });
    if (res.status === 429) {
      return { status: 'rate_limited', reason: `${this.platformName} partner API rate limited (429).`, rawRecords: [] };
    }
    if (!res.ok) throw new Error(`${this.platformName} partner endpoint returned HTTP ${res.status}`);
    const payload = await res.json();
    const items = Array.isArray(payload) ? payload : payload.items || payload.jobs || payload.elements || [];
    return { status: 'completed', notModified: false, rawRecords: items };
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    return normalizeExternalRecord(rawItem, {
      ...sourceMeta,
      sourcePlatform: this.platformName,
      sourceType: this.platformName === 'LinkedIn' ? 'linkedin_partner' : 'unstop_partner',
      importMethod: 'partner_api',
      dataOrigin: 'provider_verified',
    });
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: String(item?.externalId || item?.id || ''),
      ...this.normalizeOpportunity(item, sourceMeta),
    }));
  }
}

module.exports = {
  linkedinAdapter: new PartnerGatedAdapter('LinkedIn'),
  unstopAdapter: new PartnerGatedAdapter('Unstop'),
  PartnerGatedAdapter,
};
