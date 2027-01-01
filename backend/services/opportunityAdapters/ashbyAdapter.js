const { BaseOpportunityAdapter, sanitizePlainText, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Official Ashby Public Job Board API Adapter
 * Public endpoint: https://api.ashbyhq.com/posting-api/job-board/{jobBoardName}?includeCompensation=true
 * Strictly filters `isListed !== false` so unpublished/unlisted roles are NEVER surfaced.
 */
class AshbyAdapter extends BaseOpportunityAdapter {
  resolveEndpoint(source) {
    if (source.endpointUrl && source._allowLoopbackForTest) {
      return source.endpointUrl;
    }
    const boardName = sanitizePlainText(source.providerConfig?.jobBoardName || '', 120).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!boardName) return source.endpointUrl || '';
    const incComp = source.providerConfig?.includeCompensation !== false ? 'true' : 'false';
    return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(boardName)}?includeCompensation=${incComp}`;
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
        apiConfigurationStatus: source.providerConfig?.jobBoardName ? 'configured' : 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Ashby job board integration is disabled by administrator.',
      };
    }

    const boardName = sanitizePlainText(source.providerConfig?.jobBoardName || '', 120);
    if (!boardName && !source.endpointUrl) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Company Ashby jobBoardName identifier is not configured.',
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

    const urlCheck = validateSafeExternalUrl(this.resolveEndpoint(source));
    if (!urlCheck.valid && !source._allowLoopbackForTest) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_identifier',
        authorizationStatus: 'approved',
        reason: urlCheck.reason || 'Invalid Ashby API endpoint.',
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
        ? `Connected to official Ashby Job Board API (${boardName || 'custom URL'}).`
        : 'Ashby jobBoardName & permissions saved; run Sync Now to verify live connectivity.',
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
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+official-ashby-job-board-api)',
    };
    if (source.etag) headers['If-None-Match'] = source.etag;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchFn(url, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timer);

      if (res.status === 304) return { status: 'completed', notModified: true, rawRecords: [] };
      if (res.status === 429) {
        return { status: 'rate_limited', reason: 'Ashby Public Job Board API rate limit (429).', rawRecords: [] };
      }
      if (!res.ok) throw new Error(`Ashby API returned HTTP ${res.status}`);

      const payload = await res.json();
      const jobsRaw = Array.isArray(payload?.jobs) ? payload.jobs : [];
      // Strictly expose only publicly listed postings
      const listedJobs = jobsRaw.filter((j) => j && j.isListed !== false);
      return {
        status: 'completed',
        notModified: false,
        rawRecords: listedJobs,
        etag: res.headers?.get?.('etag') || '',
      };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    if (rawItem?.isListed === false) {
      return { valid: false, errors: ['Unlisted Ashby posting excluded from public aggregation'], normalized: null };
    }
    const companyName = sourceMeta.companyDisplayName || sourceMeta.sourceName || 'Ashby Employer Partner';
    const compText =
      rawItem.compensation?.compensationTierSummary ||
      rawItem.compensation?.scrapeableCompensationSalarySummary ||
      '';

    const mapped = {
      externalId: String(rawItem.id || rawItem.jobUrl || ''),
      title: rawItem.title || '',
      companyName,
      description: rawItem.descriptionPlain || rawItem.descriptionHtml || '',
      url: rawItem.jobUrl || rawItem.applyUrl || '',
      originalUrl: rawItem.jobUrl || rawItem.applyUrl || '',
      applicationUrl: rawItem.applyUrl || rawItem.jobUrl || '',
      location: rawItem.location || 'Unspecified',
      workMode: rawItem.workplaceType || (rawItem.isRemote ? 'remote' : ''),
      opportunityType: rawItem.employmentType || rawItem.title || '',
      industry: rawItem.department || rawItem.team || '',
      postedAt: rawItem.publishedAt || null,
      compensation: compText ? { rawText: compText } : null,
      sourcePlatform: 'Ashby',
    };

    return normalizeExternalRecord(mapped, {
      ...sourceMeta,
      sourceType: 'ashby',
      sourcePlatform: 'Ashby',
      importMethod: 'official_board_api',
      dataOrigin: 'provider_verified',
    });
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: String(item?.id || item?.jobUrl || ''),
      ...this.normalizeOpportunity(item, sourceMeta),
    }));
  }
}

module.exports = new AshbyAdapter();
module.exports.AshbyAdapter = AshbyAdapter;
