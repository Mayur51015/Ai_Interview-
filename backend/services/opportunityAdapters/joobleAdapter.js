const { BaseOpportunityAdapter, sanitizePlainText, normalizeExternalRecord, validateSafeExternalUrl } = require('./baseAdapter');

/**
 * Official Jooble Regional REST API Adapter
 * POST https://{regionalHost}/api/{apiKey}
 * - Respects free-tier quota limit (default 100 requests/day per country key, resetting midnight UTC).
 * - Never exposes API key in DB or error messages.
 */
class JoobleAdapter extends BaseOpportunityAdapter {
  resolveCreds(source) {
    const keyEnvName = sanitizePlainText(source?.authEnvKeyName || 'JOOBLE_API_KEY', 100);
    const apiKey = keyEnvName && process.env[keyEnvName] ? String(process.env[keyEnvName]).trim() : '';
    const host = sanitizePlainText(source?.providerConfig?.regionalHost || 'in.jooble.org', 120).replace(/^https?:\/\//i, '').split('/')[0];
    return { keyEnvName, apiKey, host };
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
        authorizationStatus: source.authorizationStatus || 'approved',
        reason: 'Jooble integration is disabled by administrator.',
      };
    }

    const { keyEnvName, apiKey, host } = this.resolveCreds(source);
    if (!apiKey && !source._allowLoopbackForTest) {
      return {
        configured: false,
        connectionStatus: 'not_configured',
        apiConfigurationStatus: 'missing_credentials',
        authorizationStatus: source.authorizationStatus || 'pending_authorization',
        reason: `Jooble API key environment variable ${keyEnvName} is not configured on the server.`,
      };
    }

    const perms = source.dataUsagePermissions || {};
    if (!perms.allowedToFetch || !perms.allowedToDisplay || source.authorizationStatus === 'revoked') {
      return {
        configured: false,
        connectionStatus: 'pending_authorization',
        apiConfigurationStatus: 'configured',
        authorizationStatus: source.authorizationStatus === 'revoked' ? 'revoked' : 'pending_authorization',
        reason: 'Jooble API terms and display permission must be approved by an administrator before syncing.',
      };
    }

    if (!source._allowLoopbackForTest) {
      const check = validateSafeExternalUrl(`https://${host}/api/probe`);
      if (!check.valid) {
        return {
          configured: false,
          connectionStatus: 'not_configured',
          apiConfigurationStatus: 'missing_identifier',
          authorizationStatus: 'approved',
          reason: check.reason || 'Invalid Jooble regional host.',
        };
      }
    }

    if (source.connectionStatus === 'syncing') {
      return {
        configured: true,
        connectionStatus: 'syncing',
        apiConfigurationStatus: 'configured',
        authorizationStatus: 'approved',
        reason: 'Jooble synchronization currently in progress.',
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
        ? `Connected to official Jooble regional API (${host}).`
        : 'Credentials present in environment; run Connection Test or Sync Now to verify.',
    };
  }

  getAdapterStatus(source) {
    return this.getSourceStatus(source);
  }

  async fetchPage(url, body, fetchFn) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+official-jooble-api)',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async fetchOpportunities(source, { transport = null, query = {}, testOnly = false } = {}) {
    const status = this.getSourceStatus(source);
    if (!status.configured) {
      return { status: 'unconfigured', reason: status.reason, rawRecords: [], requestCountUsed: 0 };
    }

    // Check daily free-tier quota before issuing request
    const todayUtc = new Date().toISOString().slice(0, 10);
    const dailyLimit = Number(source.dailyQuotaLimit) || 100;
    const usedToday = source.dayWindowDate === todayUtc ? Number(source.requestsToday) || 0 : 0;
    if (usedToday >= dailyLimit) {
      return {
        status: 'rate_limited',
        reason: `Jooble daily quota (${dailyLimit}/day UTC) reached. Resets at 00:00 UTC.`,
        rawRecords: [],
        requestCountUsed: 0,
      };
    }

    const { apiKey, host } = this.resolveCreds(source);
    const targetUrl =
      source._allowLoopbackForTest && source.endpointUrl
        ? source.endpointUrl
        : `https://${host}/api/${encodeURIComponent(apiKey)}`;

    const fetchFn = transport || global.fetch;
    const cfg = source.providerConfig || {};
    const keywords = sanitizePlainText(query.keywords || cfg.searchKeywords || 'software developer', 200);
    const location = sanitizePlainText(query.location || cfg.searchLocation || 'India', 140);
    const maxPages = testOnly ? 1 : Math.min(3, Math.max(1, Number(cfg.maxPagesPerSync) || 1));
    const perPage = testOnly ? 1 : Math.min(50, Math.max(1, Number(cfg.resultsPerPage) || 20));

    const allJobs = [];
    let requestsMade = 0;

    for (let page = 1; page <= maxPages; page += 1) {
      if (usedToday + requestsMade >= dailyLimit) break;

      const body = { keywords, location, page, ResultOnPage: perPage };
      let res = null;
      let lastErr = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          requestsMade += 1;
          res = await this.fetchPage(targetUrl, body, fetchFn);
          if (res.status >= 500 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 150 * attempt));
            continue;
          }
          break;
        } catch (err) {
          lastErr = err;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 150 * attempt));
        }
      }

      if (!res) {
        const msg = lastErr?.message?.replace(apiKey, '[REDACTED]') || 'Jooble request failed';
        throw new Error(msg);
      }

      if (res.status === 429) {
        return {
          status: 'rate_limited',
          reason: 'Jooble API returned HTTP 429 Rate Limit.',
          rawRecords: allJobs,
          requestCountUsed: requestsMade,
        };
      }

      if (res.status === 401 || res.status === 403) {
        throw new Error(`Jooble API key rejected (HTTP ${res.status})`);
      }

      if (!res.ok) {
        throw new Error(`Jooble API returned HTTP ${res.status}`);
      }

      const payload = await res.json();
      const pageJobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
      allJobs.push(...pageJobs);
      if (pageJobs.length < perPage || testOnly) break;
    }

    return {
      status: 'completed',
      notModified: false,
      rawRecords: allJobs,
      requestCountUsed: requestsMade,
    };
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    const mapped = {
      externalId: String(rawItem.id || rawItem.link || ''),
      title: rawItem.title || '',
      companyName: rawItem.company || rawItem.source || 'Employer via Jooble',
      description: rawItem.snippet || rawItem.description || 'View full role specifications on original employer listing.',
      url: rawItem.link || '',
      originalUrl: rawItem.link || '',
      applicationUrl: rawItem.link || '',
      location: rawItem.location || 'Unspecified',
      opportunityType: `${rawItem.type || ''} ${rawItem.title || ''}`,
      postedAt: rawItem.updated || null,
      compensation: rawItem.salary ? { rawText: sanitizePlainText(rawItem.salary, 140) } : null,
      skills: rawItem.skills || [],
      sourcePlatform: 'Jooble',
    };

    const res = normalizeExternalRecord(mapped, {
      ...sourceMeta,
      sourceType: 'jooble',
      sourcePlatform: 'Jooble',
      importMethod: sourceMeta.importMethod || 'scheduled_polling',
      dataOrigin: 'provider_verified',
    });
    if (res.valid && res.normalized) {
      res.normalized.attributionNote = 'Retrieved via Jooble Regional Search API. Open source link for complete posting.';
    }
    return res;
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: String(item?.id || item?.link || ''),
      ...this.normalizeOpportunity(item, sourceMeta),
    }));
  }
}

module.exports = new JoobleAdapter();
module.exports.JoobleAdapter = JoobleAdapter;
