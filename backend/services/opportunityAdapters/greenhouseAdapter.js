const { BaseOpportunityAdapter, sanitizePlainText, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Official Greenhouse Job Board API Adapter (v1)
 * Public endpoint: https://boards-api.greenhouse.io/v1/boards/{boardToken}/jobs?content=true
 * Requires explicit employer/admin authorization in dataUsagePermissions before syncing/displaying.
 */
class GreenhouseAdapter extends BaseOpportunityAdapter {
  resolveEndpoint(source) {
    if (source.endpointUrl && source._allowLoopbackForTest) {
      return source.endpointUrl;
    }
    const token = sanitizePlainText(source.providerConfig?.boardToken || '', 120).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!token) return source.endpointUrl || '';
    return `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`;
  }

  getSourceStatus(source) {
    if (!source) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: 'pending_authorization',
        reason: 'Source metadata is missing.',
      };
    }
    if (!source.enabled) {
      return {
        configured: false,
        connectionStatus: 'disabled',
        apiConfigurationStatus: source.providerConfig?.boardToken ? 'configured' : 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Greenhouse board integration is disabled by administrator.',
      };
    }

    const token = sanitizePlainText(source.providerConfig?.boardToken || '', 120);
    if (!token && !source.endpointUrl) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Company Greenhouse boardToken is not configured.',
      };
    }

    const perms = source.dataUsagePermissions || {};
    if (!perms.allowedToFetch || !perms.allowedToDisplay || source.authorizationStatus === 'revoked') {
      return {
        configured: false,
        connectionStatus: 'pending_authorization',
        apiConfigurationStatus: 'configured',
        authorizationStatus: source.authorizationStatus === 'revoked' ? 'revoked' : 'pending_authorization',
        reason: 'Employer/admin data usage permission (fetch & display) must be confirmed before syncing.',
      };
    }

    const resolvedUrl = this.resolveEndpoint(source);
    const urlCheck = validateSafeExternalUrl(resolvedUrl);
    if (!urlCheck.valid && !source._allowLoopbackForTest) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: 'approved',
        reason: urlCheck.reason || 'Invalid Greenhouse API endpoint.',
      };
    }

    // Never claim "connected" until at least one real sync succeeded or is currently healthy
    const hasVerifiedSync = Boolean(source.lastSuccessAt);
    const connState =
      source.connectionStatus === 'temporarily_unavailable' || source.connectionStatus === 'error'
        ? 'temporarily_unavailable'
        : hasVerifiedSync
        ? 'connected'
        : 'pending_authorization';

    return {
      configured: true,
      connectionStatus: connState,
      apiConfigurationStatus: 'configured',
      authorizationStatus: 'approved',
      reason: hasVerifiedSync
        ? `Connected to official Greenhouse Job Board API (${token || 'custom URL'}).`
        : 'Board token & permissions saved; run Sync Now to verify live connectivity.',
    };
  }

  getAdapterStatus(source) {
    return this.getSourceStatus(source);
  }

  async fetchOpportunities(source, { transport = null } = {}) {
    const status = this.getSourceStatus(source);
    if (!status.configured) {
      return {
        status: status.connectionStatus === 'disabled' ? 'unconfigured' : 'unconfigured',
        reason: status.reason,
        rawRecords: [],
        notModified: false,
      };
    }

    const fetchFn = transport || global.fetch;
    const url = this.resolveEndpoint(source);
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+official-greenhouse-board-api)',
    };
    if (source.etag) headers['If-None-Match'] = source.etag;
    if (source.lastModifiedHeader) headers['If-Modified-Since'] = source.lastModifiedHeader;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchFn(url, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timer);

      if (res.status === 304) return { status: 'completed', notModified: true, rawRecords: [] };
      if (res.status === 429) {
        return { status: 'rate_limited', reason: 'Greenhouse Job Board API rate limit (429).', rawRecords: [] };
      }
      if (!res.ok) throw new Error(`Greenhouse API returned HTTP ${res.status}`);

      const payload = await res.json();
      const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
      return {
        status: 'completed',
        notModified: false,
        rawRecords: jobs,
        etag: res.headers?.get?.('etag') || '',
        lastModifiedHeader: res.headers?.get?.('last-modified') || '',
        sourceConfig: source.providerConfig || {},
        companyFallback: source.providerConfig?.companyDisplayName || source.name,
      };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    const companyName =
      rawItem.company_name ||
      sourceMeta.companyDisplayName ||
      sourceMeta.sourceName ||
      'Greenhouse Employer Partner';
    const locationName = rawItem.location?.name || 'Unspecified';
    const deptNames = Array.isArray(rawItem.departments)
      ? rawItem.departments.map((d) => d?.name).filter(Boolean)
      : [];

    const mapped = {
      externalId: String(rawItem.id || rawItem.internal_job_id || ''),
      title: rawItem.title || '',
      companyName,
      description: rawItem.content || rawItem.description || '',
      url: rawItem.absolute_url || '',
      originalUrl: rawItem.absolute_url || '',
      applicationUrl: rawItem.absolute_url || '',
      location: locationName,
      postedAt: rawItem.updated_at || rawItem.first_published || null,
      industry: deptNames.join(', '),
      skills: rawItem.skills || [],
      sourcePlatform: 'Greenhouse',
    };

    return normalizeExternalRecord(mapped, {
      ...sourceMeta,
      sourceType: 'greenhouse',
      sourcePlatform: 'Greenhouse',
      importMethod: 'official_board_api',
      dataOrigin: 'provider_verified',
    });
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: String(item?.id || ''),
      ...this.normalizeOpportunity(item, sourceMeta),
    }));
  }
}

module.exports = new GreenhouseAdapter();
module.exports.GreenhouseAdapter = GreenhouseAdapter;
