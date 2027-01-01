const { BaseOpportunityAdapter, validateSafeExternalUrl, sanitizePlainText, normalizeExternalRecord } = require('./baseAdapter');

function extractTagValue(block, tagNames = []) {
  for (const tag of tagNames) {
    const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const match = block.match(regex);
    if (match && match[1]) {
      return sanitizePlainText(match[1], 15000);
    }
  }
  return '';
}

function extractLinkHref(block) {
  const atomHref = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (atomHref && atomHref[1]) {
    return sanitizePlainText(atomHref[1], 1000);
  }
  return extractTagValue(block, ['link']);
}

function extractCategories(block) {
  const matches = Array.from(block.matchAll(/<category(?:\s[^>]*term=["']([^"']+)["'][^>]*)?>(?:([\s\S]*?)<\/category>)?/gi));
  const items = [];
  for (const m of matches) {
    const val = sanitizePlainText(m[1] || m[2] || '', 80);
    if (val) items.push(val);
  }
  return items;
}

function parseRssOrAtomXml(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') {
    throw new Error('Empty RSS/Atom XML response');
  }
  if (!/<rss|<feed|<channel/i.test(xmlText)) {
    throw new Error('Invalid RSS/Atom XML feed markup');
  }

  const rssItems = Array.from(xmlText.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)).map((m) => m[1]);
  const atomEntries = Array.from(xmlText.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)).map((m) => m[1]);
  const blocks = rssItems.length > 0 ? rssItems : atomEntries;

  return blocks.map((block) => {
    const title = extractTagValue(block, ['title']);
    const url = extractLinkHref(block);
    const description = extractTagValue(block, ['description', 'summary', 'content:encoded', 'content']);
    const externalId = extractTagValue(block, ['guid', 'id']) || url;
    const companyName = extractTagValue(block, ['company', 'employer', 'dc:creator', 'author']) || 'External Feed Partner';
    const location = extractTagValue(block, ['location', 'region']) || 'Unspecified';
    const postedAt = extractTagValue(block, ['pubDate', 'published', 'updated']);
    const deadline = extractTagValue(block, ['expiresAt', 'deadline', 'validThrough']);
    const categories = extractCategories(block);

    return {
      externalId,
      title,
      companyName,
      description,
      url,
      originalUrl: url,
      applicationUrl: url,
      location,
      postedAt,
      applicationDeadline: deadline || null,
      skills: categories,
    };
  });
}

class RssFeedAdapter extends BaseOpportunityAdapter {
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
      apiConfigurationStatus: legacy.configured ? 'configured' : 'missing_identifier',
      authorizationStatus: source?.authorizationStatus || (legacy.configured ? 'approved' : 'pending_authorization'),
      reason: legacy.reason,
    };
  }
  getAdapterStatus(source) {
    if (!source) return { configured: false, reason: 'Source metadata missing.' };
    if (!source.enabled) return { configured: false, reason: 'RSS source is disabled.' };
    const urlCheck = validateSafeExternalUrl(source.endpointUrl);
    if (!urlCheck.valid && !source._allowLoopbackForTest) {
      return {
        configured: false,
        reason: source.endpointUrl ? `RSS URL rejected: ${urlCheck.reason}` : 'RSS feed URL is not configured.',
      };
    }
    return { configured: true, reason: 'RSS/Atom feed endpoint validated.' };
  }

  async fetchOpportunities(source, { transport = null } = {}) {
    const status = this.getAdapterStatus(source);
    if (!status.configured) {
      return { status: 'unconfigured', reason: status.reason, rawRecords: [], notModified: false };
    }

    const fetchFn = transport || global.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('HTTP fetch runtime unavailable for RSS feed synchronization.');
    }

    const headers = {
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
      'User-Agent': 'MaVi-AI-OpportunityHub/1.0 (+authorized-rss)',
    };
    if (source.etag) headers['If-None-Match'] = source.etag;
    if (source.lastModifiedHeader) headers['If-Modified-Since'] = source.lastModifiedHeader;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchFn(source.endpointUrl, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timer);

      if (res.status === 304) {
        return { status: 'completed', notModified: true, rawRecords: [] };
      }
      if (res.status === 429) {
        return { status: 'rate_limited', reason: 'RSS provider returned HTTP 429 Rate Limited.', rawRecords: [] };
      }
      if (!res.ok) {
        throw new Error(`RSS feed returned HTTP ${res.status}`);
      }
      const xml = await res.text();
      const items = parseRssOrAtomXml(xml);
      return {
        status: 'completed',
        notModified: false,
        rawRecords: items,
        etag: res.headers?.get?.('etag') || '',
        lastModifiedHeader: res.headers?.get?.('last-modified') || '',
      };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  normalizeRecords(rawRecords, sourceMeta) {
    return rawRecords.map((item, idx) => ({
      index: idx,
      externalId: item?.externalId || '',
      ...normalizeExternalRecord(item, sourceMeta),
    }));
  }
}

module.exports = new RssFeedAdapter();
module.exports.RssFeedAdapter = RssFeedAdapter;
module.exports.parseRssOrAtomXml = parseRssOrAtomXml;
