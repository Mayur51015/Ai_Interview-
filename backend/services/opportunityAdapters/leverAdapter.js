const { BaseOpportunityAdapter, sanitizePlainText, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Official Lever Postings API Adapter (v0)
 * Public endpoint: https://api.lever.co/v0/postings/{siteName}?mode=json
 * Requires explicit employer/admin authorization in dataUsagePermissions before syncing/displaying.
 */
class LeverAdapter extends BaseOpportunityAdapter {
  resolveEndpoint(source) {
    if (source.endpointUrl && source._allowLoopbackForTest) {
      return source.endpointUrl;
    }
    const siteName = sanitizePlainText(source.providerConfig?.siteName || '', 120).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!siteName) return source.endpointUrl || '';
    return `https://api.lever.co/v0/postings/${encodeURIComponent(siteName)}?mode=json`;
  }

  getSourceStatus(source) {
    if (!source) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: 'pending_authorization',
        reason: 'Source metadata missing.',
      };
    }
    if (!source.enabled) {
      return {
        configured: false,
        connectionStatus: 'disabled',
        apiConfigurationStatus: source.providerConfig?.siteName ? 'configured' : 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Lever postings integration is disabled by administrator.',
      };
    }

    const siteName = sanitizePlainText(source.providerConfig?.siteName || '', 120);
    if (!siteName && !source.endpointUrl) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Company Lever siteName is not configured.',
      };
    }

    const perms = source.dataUsagePermissions || {};
    if (!perms.allowedToFetch || !perms.allowedToDisplay || source.authorizationStatus === 'revoked') {
      return {
        configured: false,
        connectionStatus: 'pending_authorization',
        apiConfigurationStatus: 'configured',
        authorizationStatus: source.authorizationStatus === 'revoked' ? 'revoked' : 'pending_authorization',
        reason: 'Employer/admin data usage permission (fetch & display) must be approved before syncing.',
      };
    }

    const urlCheck = validateSafeExternalUrl(this.resolveEndpoint(source));
    if (!urlCheck.valid && !source._allowLoopbackForTest) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: 'approved',
        reason: urlCheck.reason || 'Invalid Lever API endpoint.',
      };
    }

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
        ? `Connected to official Lever Postings API (${siteName || 'custom URL'}).`
        : 'Lever site identifier & permissions saved; run Sync Now to verify live connectivity.',
    };
  }

  getAdapterStatus(source) {
    return this.getSourceStatus(source);
  }

  async fetchOpportunities(source, { transport = null } = {}) {
    const status = this.getSourceStatus(source);
    if (!status.configured) {
      return { status: 'unconfigured', reason: status.reason, rawRecords: [], notModified: false };
    }

    const fetchFn = transport || global.fetch;
    const url = this.resolveEndpoint(source);
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+official-lever-postings-api)',
    };
    if (source.etag) headers['If-None-Match'] = source.etag;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchFn(url, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timer);

      if (res.status === 304) return { status: 'completed', notModified: true, rawRecords: [] };
      if (res.status === 429) {
        return { status: 'rate_limited', reason: 'Lever Postings API rate limit (429).', rawRecords: [] };
      }
      if (!res.ok) throw new Error(`Lever API returned HTTP ${res.status}`);

      const payload = await res.json();
      const postings = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
      return {
        status: 'completed',
        notModified: false,
        rawRecords: postings,
        etag: res.headers?.get?.('etag') || '',
      };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    const cat = rawItem.categories || {};
    const listBlocks = Array.isArray(rawItem.lists)
      ? rawItem.lists.map((l) => `${l.text || ''}\n${l.content || ''}`).join('\n\n')
      : '';
    const desc = [rawItem.descriptionPlain || rawItem.description || '', listBlocks, rawItem.additionalPlain || rawItem.additional || '']
      .filter(Boolean)
      .join('\n\n');

    const companyName = sourceMeta.companyDisplayName || sourceMeta.sourceName || 'Lever Employer Partner';
    const mapped = {
      externalId: String(rawItem.id || ''),
      title: rawItem.text || rawItem.title || '',
      companyName,
      description: desc,
      url: rawItem.hostedUrl || rawItem.applyUrl || '',
      originalUrl: rawItem.hostedUrl || rawItem.applyUrl || '',
      applicationUrl: rawItem.applyUrl || rawItem.hostedUrl || '',
      location: cat.location || 'Unspecified',
      workMode: rawItem.workplaceType || cat.location || '',
      opportunityType: cat.commitment || rawItem.text || '',
      industry: cat.department || cat.team || '',
      postedAt: rawItem.createdAt ? new Date(rawItem.createdAt) : null,
      skills: rawItem.tags || [],
      sourcePlatform: 'Lever',
    };

    return normalizeExternalRecord(mapped, {
      ...sourceMeta,
      sourceType: 'lever',
      sourcePlatform: 'Lever',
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

module.exports = new LeverAdapter();
module.exports.LeverAdapter = LeverAdapter;
