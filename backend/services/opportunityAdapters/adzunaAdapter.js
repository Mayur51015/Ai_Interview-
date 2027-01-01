const { BaseOpportunityAdapter, sanitizePlainText, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Official Adzuna Search API Adapter (v1)
 * GET https://api.adzuna.com/v1/api/jobs/{country}/search/{page}?app_id=...&app_key=...
 * - Stores app_id / app_key strictly in backend env vars (never exposed to client/DB).
 * - Checks explicit licence confirmation for authenticated display + preserves Adzuna attribution & redirect_url.
 */
class AdzunaAdapter extends BaseOpportunityAdapter {
  resolveCreds(source) {
    const appIdEnv = sanitizePlainText(source?.providerConfig?.appIdEnvKeyName || 'ADZUNA_APP_ID', 100);
    const appKeyEnv = sanitizePlainText(source?.authEnvKeyName || 'ADZUNA_API_KEY', 100);
    const appId = appIdEnv && process.env[appIdEnv] ? String(process.env[appIdEnv]).trim() : '';
    const appKey = appKeyEnv && process.env[appKeyEnv] ? String(process.env[appKeyEnv]).trim() : '';
    const country = sanitizePlainText(source?.providerConfig?.countryCode || 'in', 10).toLowerCase().replace(/[^a-z]/g, '') || 'in';
    return { appIdEnv, appKeyEnv, appId, appKey, country };
  }

  getSourceStatus(source) {
    if (!source) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_credentials',
        authorizationStatus: 'pending_authorization',
        reason: 'Source metadata is missing.',
      };
    }
    if (!source.enabled) {
      return {
        configured: false,
        connectionStatus: 'disabled',
        apiConfigurationStatus: source.authEnvKeyName ? 'configured' : 'missing_credentials',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: 'Adzuna integration is disabled by administrator.',
      };
    }

    const { appIdEnv, appKeyEnv, appId, appKey, country } = this.resolveCreds(source);
    if ((!appId || !appKey) && !source._allowLoopbackForTest) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_credentials',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: `Adzuna backend credentials (${appIdEnv} / ${appKeyEnv}) are not configured on the server.`,
      };
    }

    const perms = source.dataUsagePermissions || {};
    // Adzuna licence compliance: displaying inside authenticated platform requires confirmed licence permission
    if (!perms.allowedToFetch || !perms.allowedToDisplay || !perms.licenseReference || source.authorizationStatus === 'revoked') {
      return {
        configured: false,
        connectionStatus: 'pending_authorization',
        apiConfigurationStatus: 'configured',
        authorizationStatus: source.authorizationStatus === 'revoked' ? 'revoked' : 'pending_authorization',
        reason:
          'Adzuna licence confirmation (authenticated platform display & attribution reference) must be approved by an administrator before activation.',
      };
    }

    if (!source._allowLoopbackForTest) {
      const urlCheck = validateSafeExternalUrl(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`);
      if (!urlCheck.valid) {
        return {
          configured: false,
          connectionStatus: 'not_configured',
          apiConfigurationStatus: 'missing_identifier',
          authorizationStatus: 'approved',
          reason: urlCheck.reason || 'Invalid Adzuna API endpoint.',
        };
      }
    }

    if (source.connectionStatus === 'syncing') {
      return {
        configured: true,
        connectionStatus: 'syncing',
        apiConfigurationStatus: 'configured',
        authorizationStatus: 'approved',
        reason: 'Adzuna synchronization currently in progress.',
      };
    }

    const hasVerifiedSuccess = Boolean(source.lastSuccessAt);
    const connState =
      source.connectionStatus === 'error' || source.connectionStatus === 'temporarily_unavailable'
        ? 'error'
        : hasVerifiedSuccess
        ? 'connected'
        : 'not_configured';

    return {
      configured: true,
      connectionStatus: connState,
      apiConfigurationStatus: 'configured',
      authorizationStatus: 'approved',
      reason: hasVerifiedSuccess
        ? `Connected to official Adzuna API (${country.toUpperCase()}).`
        : 'Adzuna credentials & licence saved; run Connection Test or Sync Now to verify.',
    };
  }

  getAdapterStatus(source) {
    return this.getSourceStatus(source);
  }

  buildSearchUrl(source, page, { query = {}, testOnly = false }) {
    const { appId, appKey, country } = this.resolveCreds(source);
    const cfg = source.providerConfig || {};
    const params = new URLSearchParams();
    params.set('app_id', appId || 'test_app_id');
    params.set('app_key', appKey || 'test_app_key');
    params.set('content-type', 'application/json');
    params.set('results_per_page', String(testOnly ? 1 : Math.min(50, Math.max(1, Number(cfg.resultsPerPage) || 20))));

    const what = sanitizePlainText(query.keywords || cfg.searchKeywords || 'software developer', 200);
    const where = sanitizePlainText(query.location || cfg.searchLocation || '', 140);
    const category = sanitizePlainText(query.category || cfg.categoryTag || '', 80);
    if (what) params.set('what', what);
    if (where) params.set('where', where);
    if (category) params.set('category', category);

    if (source._allowLoopbackForTest && source.endpointUrl) {
      const sep = source.endpointUrl.includes('?') ? '&' : '?';
      return `${source.endpointUrl}${sep}page=${page}&${params.toString()}`;
    }
    return `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/${page}?${params.toString()}`;
  }

  async fetchOpportunities(source, { transport = null, query = {}, testOnly = false } = {}) {
    const status = this.getSourceStatus(source);
    if (!status.configured) {
      return { status: 'unconfigured', reason: status.reason, rawRecords: [], requestCountUsed: 0 };
    }

    const todayUtc = new Date().toISOString().slice(0, 10);
    const dailyLimit = Number(source.dailyQuotaLimit) || 250;
    const usedToday = source.dayWindowDate === todayUtc ? Number(source.requestsToday) || 0 : 0;
    if (usedToday >= dailyLimit) {
      return {
        status: 'rate_limited',
        reason: `Adzuna daily quota (${dailyLimit}/day UTC) reached.`,
        rawRecords: [],
        requestCountUsed: 0,
      };
    }

    const { appId, appKey } = this.resolveCreds(source);
    const fetchFn = transport || global.fetch;
    const cfg = source.providerConfig || {};
    const maxPages = testOnly ? 1 : Math.min(3, Math.max(1, Number(cfg.maxPagesPerSync) || 1));

    const allResults = [];
    let requestsMade = 0;

    for (let page = 1; page <= maxPages; page += 1) {
      if (usedToday + requestsMade >= dailyLimit) break;
      const targetUrl = this.buildSearchUrl(source, page, { query, testOnly });

      let res = null;
      let lastErr = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          requestsMade += 1;
          res = await fetchFn(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json', 'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+official-adzuna-api)' },
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (res.status >= 500 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 150 * attempt));
            continue;
          }
          break;
        } catch (err) {
          clearTimeout(timer);
          lastErr = err;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 150 * attempt));
        }
      }

      if (!res) {
        let msg = lastErr?.message || 'Adzuna request failed';
        if (appId) msg = msg.replaceAll(appId, '[REDACTED]');
        if (appKey) msg = msg.replaceAll(appKey, '[REDACTED]');
        throw new Error(msg);
      }

      if (res.status === 429) {
        return { status: 'rate_limited', reason: 'Adzuna API returned HTTP 429 Rate Limit.', rawRecords: allResults, requestCountUsed: requestsMade };
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(`Adzuna credentials rejected (HTTP ${res.status})`);
      }
      if (!res.ok) {
        throw new Error(`Adzuna API returned HTTP ${res.status}`);
      }

      const payload = await res.json();
      const results = Array.isArray(payload?.results) ? payload.results : [];
      allResults.push(...results);
      if (results.length < (Number(cfg.resultsPerPage) || 20) || testOnly) break;
    }

    return {
      status: 'completed',
      notModified: false,
      rawRecords: allResults,
      requestCountUsed: requestsMade,
    };
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    const snippetOnly = sourceMeta.snippetOnlyMode !== false;
    let cleanDesc = sanitizePlainText(rawItem.description || '', 15000);
    if (snippetOnly && cleanDesc.length > 420) {
      cleanDesc = `${cleanDesc.slice(0, 417)}...`;
    }

    // Do not display predicted salary as confirmed compensation without label
    let compensation = null;
    if (rawItem.salary_min || rawItem.salary_max) {
      const predictedNote = Number(rawItem.salary_is_predicted) === 1 ? 'Estimated (Provider Prediction)' : '';
      compensation = {
        minAmount: rawItem.salary_min || null,
        maxAmount: rawItem.salary_max || null,
        period: 'year',
        rawText: predictedNote,
      };
    }

    const mapped = {
      externalId: String(rawItem.id || rawItem.redirect_url || ''),
      title: rawItem.title || '',
      companyName: rawItem.company?.display_name || 'Employer via Adzuna',
      description: cleanDesc || 'View full job details on Adzuna original posting.',
      url: rawItem.redirect_url || '',
      originalUrl: rawItem.redirect_url || '',
      applicationUrl: rawItem.redirect_url || '',
      location: rawItem.location?.display_name || 'Unspecified',
      industry: rawItem.category?.label || '',
      opportunityType: `${rawItem.contract_time || ''} ${rawItem.contract_type || ''} ${rawItem.title || ''}`,
      postedAt: rawItem.created || null,
      compensation,
      skills: rawItem.skills || [],
      sourcePlatform: 'Adzuna',
    };

    const res = normalizeExternalRecord(mapped, {
      ...sourceMeta,
      sourceType: 'adzuna',
      sourcePlatform: 'Adzuna',
      importMethod: sourceMeta.importMethod || 'scheduled_polling',
      dataOrigin: 'provider_verified',
    });
    if (res.valid && res.normalized) {
      res.normalized.attributionNote = 'Jobs provided via Adzuna Search API. Open link to view full description & apply.';
    }
    return res;
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: String(item?.id || item?.redirect_url || ''),
      ...this.normalizeOpportunity(item, sourceMeta),
    }));
  }
}

module.exports = new AdzunaAdapter();
module.exports.AdzunaAdapter = AdzunaAdapter;
