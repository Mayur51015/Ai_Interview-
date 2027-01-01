const { BaseOpportunityAdapter, validateSafeExternalUrl, normalizeExternalRecord } = require('./baseAdapter');

class JsonFeedAdapter extends BaseOpportunityAdapter {
  constructor() {
    super();
    this.supportedTypes = ['official_api', 'partner_feed', 'approved_import'];
  }

  getSourceStatus(source) {
    const legacy = this.getAdapterStatus(source);
    return {
      configured: legacy.configured,
      connectionStatus: legacy.configured
        ? source?.lastSuccessAt
          ? 'connected'
          : 'pending_authorization'
        : source?.enabled === false
        ? 'disabled'
        : 'not_configured',
      apiConfigurationStatus: legacy.configured ? 'configured' : 'missing_credentials',
      authorizationStatus: source?.authorizationStatus || (legacy.configured ? 'approved' : 'pending_authorization'),
      reason: legacy.reason,
    };
  }

  getAdapterStatus(source) {
    if (!source) {
      return { configured: false, reason: 'Source metadata is missing.' };
    }
    if (!source.enabled) {
      return { configured: false, reason: 'Source is disabled by administrator.' };
    }
    if (source.adapterType === 'approved_import') {
      return { configured: true, reason: 'Ready for authorized administrator feed imports.' };
    }
    const urlCheck = validateSafeExternalUrl(source.endpointUrl);
    if (!urlCheck.valid && !source._allowLoopbackForTest) {
      return {
        configured: false,
        reason: source.endpointUrl ? `Endpoint URL rejected: ${urlCheck.reason}` : 'External endpoint URL is not configured.',
      };
    }
    if (source.authEnvKeyName) {
      const secretPresent = Boolean(process.env[source.authEnvKeyName] && String(process.env[source.authEnvKeyName]).trim());
      if (!secretPresent) {
        return {
          configured: false,
          reason: `Required environment credential ${source.authEnvKeyName} is not configured on the server.`,
        };
      }
    }
    return { configured: true, reason: 'Adapter endpoint and environment credentials verified.' };
  }

  buildHeaders(source) {
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+authorized-sync)',
    };
    if (source.etag) headers['If-None-Match'] = source.etag;
    if (source.lastModifiedHeader) headers['If-Modified-Since'] = source.lastModifiedHeader;

    if (source.authEnvKeyName && process.env[source.authEnvKeyName]) {
      const token = String(process.env[source.authEnvKeyName]).trim();
      const headerName = source.authHeaderName || 'Authorization';
      const scheme = source.authScheme ? `${source.authScheme} ` : '';
      headers[headerName] = `${scheme}${token}`;
    }
    return headers;
  }

  extractItemsArray(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return null;
    if (Array.isArray(payload.items)) return payload.items;
    if (Array.isArray(payload.opportunities)) return payload.opportunities;
    if (Array.isArray(payload.jobs)) return payload.jobs;
    if (Array.isArray(payload.results)) return payload.results;
    if (payload.data && Array.isArray(payload.data)) return payload.data;
    if (payload.data && Array.isArray(payload.data.items)) return payload.data.items;
    return null;
  }

  async fetchOpportunities(source, { transport = null } = {}) {
    const status = this.getAdapterStatus(source);
    if (!status.configured) {
      return {
        status: 'unconfigured',
        reason: status.reason,
        rawRecords: [],
        notModified: false,
      };
    }

    if (source.adapterType === 'approved_import') {
      return {
        status: 'completed',
        rawRecords: [],
        notModified: false,
      };
    }

    const fetchFn = transport || global.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('HTTP fetch runtime is unavailable for external source synchronization.');
    }

    const headers = this.buildHeaders(source);
    const maxAttempts = 3;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetchFn(source.endpointUrl, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status === 304) {
          return {
            status: 'completed',
            notModified: true,
            rawRecords: [],
            retryAttempt: attempt - 1,
          };
        }

        if (res.status === 429) {
          const retryAfter = res.headers?.get?.('retry-after') || '60';
          return {
            status: 'rate_limited',
            reason: `Upstream source returned HTTP 429 Rate Limited (Retry-After: ${retryAfter}s).`,
            rawRecords: [],
            retryAttempt: attempt - 1,
          };
        }

        if (res.status >= 500 && attempt < maxAttempts) {
          lastError = new Error(`Upstream HTTP ${res.status}`);
          await new Promise((r) => setTimeout(r, 150 * attempt));
          continue;
        }

        if (!res.ok) {
          throw new Error(`External source returned HTTP ${res.status}`);
        }

        const payload = await res.json();
        const items = this.extractItemsArray(payload);
        if (!items) {
          throw new Error('Unexpected JSON feed shape: expected array of opportunities');
        }

        return {
          status: 'completed',
          notModified: false,
          rawRecords: items,
          etag: res.headers?.get?.('etag') || '',
          lastModifiedHeader: res.headers?.get?.('last-modified') || '',
          retryAttempt: attempt - 1,
        };
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 150 * attempt));
          continue;
        }
      }
    }

    throw lastError || new Error('External source synchronization failed after retries');
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: item?.externalId || item?.id || '',
      ...normalizeExternalRecord(item, sourceMeta),
    }));
  }
}

module.exports = new JsonFeedAdapter();
module.exports.JsonFeedAdapter = JsonFeedAdapter;
