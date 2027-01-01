const { URL } = require('url');
const net = require('net');
const { ROLES, TRACKS } = require('../../utils/taxonomy');

const SKILL_CANONICAL_MAP = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  ecmascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  py: 'Python',
  python: 'Python',
  node: 'Node.js',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  react: 'React',
  reactjs: 'React',
  'react.js': 'React',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  express: 'Express.js',
  expressjs: 'Express.js',
  mongo: 'MongoDB',
  mongodb: 'MongoDB',
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  sql: 'SQL',
  html: 'HTML',
  css: 'CSS',
  tailwind: 'Tailwind CSS',
  tailwindcss: 'Tailwind CSS',
  java: 'Java',
  springboot: 'Spring Boot',
  'spring boot': 'Spring Boot',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
  k8s: 'Kubernetes',
  aws: 'AWS',
  gcp: 'GCP',
  git: 'Git',
  rest: 'REST APIs',
  'rest api': 'REST APIs',
  'rest apis': 'REST APIs',
  graphql: 'GraphQL',
  jest: 'Testing Frameworks',
  testing: 'Testing Frameworks',
  cypress: 'Testing Frameworks',
  playwright: 'Testing Frameworks',
  pandas: 'Pandas',
  numpy: 'NumPy',
  pytorch: 'PyTorch',
  tensorflow: 'TensorFlow',
  scikit: 'Scikit-Learn',
  'scikit-learn': 'Scikit-Learn',
  sklearn: 'Scikit-Learn',
};

const COMPANY_SUFFIX_REGEX = /\b(inc|incorporated|llc|ltd|limited|pvt|private|corp|corporation|co|technologies|technology|tech|solutions|systems|services|labs|group)\b\.?/gi;
const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'referer',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
]);

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'you',
  'will',
  'are',
  'this',
  'that',
  'from',
  'our',
  'your',
  'have',
  'has',
  'work',
  'role',
  'team',
  'looking',
  'join',
  'required',
  'preferred',
  'skills',
  'experience',
]);

function sanitizePlainText(value, maxLength = 5000) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Decode common HTML entities safely
  str = str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
  // Strip ASCII control chars except newline/tab
  str = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ');
  str = str.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (str.length > maxLength) {
    str = str.slice(0, maxLength).trim();
  }
  return str;
}

function isPrivateOrBlockedHost(hostname) {
  const lower = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function validateSafeExternalUrl(rawUrl) {
  const text = sanitizePlainText(rawUrl, 1000);
  if (!text) return { valid: false, reason: 'Empty URL', url: '' };
  try {
    const parsed = new URL(text);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      return { valid: false, reason: `Disallowed URL scheme: ${parsed.protocol}`, url: '' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, reason: 'Embedded URL credentials are not permitted', url: '' };
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return { valid: false, reason: `Private or loopback host blocked by SSRF policy: ${parsed.hostname}`, url: '' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, reason: 'Malformed URL', url: '' };
  }
}

function canonicalizeUrl(rawUrl) {
  const text = sanitizePlainText(rawUrl, 1000);
  if (!text) return null;
  try {
    const parsed = new URL(text);
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    parsed.hostname = parsed.hostname.toLowerCase();
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_QUERY_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith('utm_')) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = '';
    let result = parsed.toString();
    if (result.endsWith('/') && parsed.pathname === '/') {
      result = result.slice(0, -1);
    } else if (result.endsWith('/')) {
      result = result.slice(0, -1);
    }
    return result;
  } catch {
    return null;
  }
}

function normalizeCompanyName(name) {
  const clean = sanitizePlainText(name, 160).toLowerCase();
  return clean
    .replace(COMPANY_SUFFIX_REGEX, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTitle(title) {
  return sanitizePlainText(title, 180)
    .toLowerCase()
    .replace(/\b(sr\.?|senior)\b/g, 'senior')
    .replace(/\b(jr\.?|junior)\b/g, 'junior')
    .replace(/\b(sde|swe)\b/g, 'software engineer')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLocation(location) {
  const clean = sanitizePlainText(location, 160).toLowerCase();
  if (!clean) return 'unspecified';
  return clean
    .replace(/[^a-z0-9, ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDedupeFingerprint({ companyName, title, location, opportunityType }) {
  return [
    normalizeCompanyName(companyName),
    normalizeTitle(title),
    normalizeLocation(location || 'unspecified'),
    opportunityType || 'job',
  ].join('|');
}

function tokenizeText(text) {
  const clean = sanitizePlainText(text, 6000)
    .toLowerCase()
    .replace(/[^a-z0-9#+.-]+/g, ' ');
  return new Set(
    clean
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOPWORDS.has(t))
  );
}

function computeTokenJaccard(textA, textB) {
  const setA = tokenizeText(textA);
  const setB = tokenizeText(textB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(3));
}

function canonicalizeSkill(skill) {
  const raw = sanitizePlainText(skill, 100);
  if (!raw) return '';
  const mapped = SKILL_CANONICAL_MAP[raw.toLowerCase()];
  return mapped || raw;
}

function normalizeSkillsList(raw) {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(/[,;\n|]+/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const canonical = canonicalizeSkill(item);
    if (!canonical) continue;
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(canonical);
    }
  }
  return out.slice(0, 40);
}

function normalizeStringArray(raw, maxItems = 25, maxLength = 200) {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(/[,;\n|]+/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = sanitizePlainText(item, maxLength);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.slice(0, maxItems);
}

function normalizeOpportunityType(val, title = '') {
  const lower = `${sanitizePlainText(val, 40)} ${sanitizePlainText(title, 120)}`.toLowerCase();
  if (lower.includes('intern') || lower.includes('apprentice') || lower.includes('trainee')) {
    return 'internship';
  }
  return 'job';
}

function normalizeWorkMode(val, location = '') {
  const combined = `${sanitizePlainText(val, 40)} ${sanitizePlainText(location, 80)}`.toLowerCase();
  if (combined.includes('hybrid')) return 'hybrid';
  if (combined.includes('remote') || combined.includes('work from home') || combined.includes('wfh')) {
    return 'remote';
  }
  if (combined.includes('on-site') || combined.includes('onsite') || combined.includes('in-office')) {
    return 'onsite';
  }
  if (combined.includes('flexible')) return 'flexible';
  return 'unspecified';
}

function normalizeExperienceLevel(val, minYears = null, opportunityType = 'job') {
  const lower = sanitizePlainText(val, 40).toLowerCase();
  if (lower.includes('fresher') || lower.includes('grad') || lower.includes('student') || opportunityType === 'internship') {
    return 'fresher';
  }
  if (lower.includes('entry') || lower === '0-1' || lower === '0') return 'entry';
  if (lower.includes('junior') || lower.includes('associate')) return 'junior';
  if (lower.includes('mid') || lower.includes('intermediate')) return 'mid';
  if (lower.includes('senior') || lower.includes('lead') || lower.includes('staff')) return 'senior';
  if (lower.includes('any')) return 'any';
  if (typeof minYears === 'number' && !Number.isNaN(minYears)) {
    if (minYears === 0) return 'entry';
    if (minYears <= 2) return 'junior';
    if (minYears <= 5) return 'mid';
    return 'senior';
  }
  return 'unspecified';
}

function inferCanonicalRole(title, explicitSlug = '') {
  const roles = ROLES.filter((r) => r.isActive);
  const normalizeTrack = (t) =>
    t === TRACKS.TECHNICAL ? 'tech' : t === TRACKS.NON_TECHNICAL ? 'non_tech' : '';

  if (explicitSlug) {
    const exact = roles.find((r) => r.role_id === explicitSlug);
    if (exact) return { slug: exact.role_id, track: normalizeTrack(exact.track) };
  }
  const cleanTitle = sanitizePlainText(title, 180).toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const role of roles) {
    const roleWords = role.title.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    let hits = 0;
    for (const w of roleWords) {
      if (cleanTitle.includes(w)) hits += 1;
    }
    const score = roleWords.length > 0 ? hits / roleWords.length : 0;
    if (score > bestScore && score >= 0.5) {
      bestScore = score;
      best = role;
    }
  }
  return best ? { slug: best.role_id, track: normalizeTrack(best.track) } : { slug: '', track: '' };
}

const KNOWN_PLATFORM_DOMAINS = {
  LinkedIn: ['linkedin.com'],
  Unstop: ['unstop.com', 'dare2compete.com'],
  Greenhouse: ['greenhouse.io'],
  Lever: ['lever.co'],
  Ashby: ['ashbyhq.com'],
};

function validateManualExternalUrl(rawUrl, sourcePlatform = 'Other', allowedDomains = []) {
  const baseCheck = validateSafeExternalUrl(rawUrl);
  if (!baseCheck.valid) return baseCheck;
  try {
    const parsed = new URL(baseCheck.url);
    const host = parsed.hostname.toLowerCase();

    if (Array.isArray(allowedDomains) && allowedDomains.length > 0) {
      const domainMatch = allowedDomains.some((d) => {
        const cleanD = String(d || '').toLowerCase().trim();
        return cleanD && (host === cleanD || host.endsWith(`.${cleanD}`));
      });
      if (!domainMatch) {
        return {
          valid: false,
          reason: `URL host "${host}" is not within the configured allowed domains`,
          url: '',
        };
      }
    }

    const platformDomains = KNOWN_PLATFORM_DOMAINS[sourcePlatform];
    if (platformDomains && !platformDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
      return {
        valid: false,
        reason: `URL does not match expected ${sourcePlatform} domain (${platformDomains.join(', ')})`,
        url: '',
      };
    }

    return { valid: true, url: baseCheck.url, hostname: host };
  } catch {
    return { valid: false, reason: 'Invalid URL format', url: '' };
  }
}

class BaseOpportunityAdapter {
  validateOpportunity(normalizedOrRaw, sourceMeta = {}) {
    if (normalizedOrRaw && normalizedOrRaw.normalized && typeof normalizedOrRaw.valid === 'boolean') {
      return normalizedOrRaw;
    }
    return this.normalizeOpportunity(normalizedOrRaw, sourceMeta);
  }

  normalizeOpportunity(rawItem, sourceMeta = {}) {
    return normalizeExternalRecord(rawItem, sourceMeta);
  }

  async synchronizeOpportunities(sourceId, options = {}) {
    const syncService = require('../opportunitySync.service');
    return syncService.syncSource(sourceId, options);
  }

  async identifyDuplicates(normalized, sourceId = null) {
    const syncService = require('../opportunitySync.service');
    return syncService.findPossibleDuplicate(normalized, sourceId);
  }

  async updateOpportunityStatus(opportunityId, nextStatus) {
    const Opportunity = require('../../models/Opportunity');
    return Opportunity.findByIdAndUpdate(
      opportunityId,
      { $set: { status: nextStatus, lastVerifiedAt: new Date() } },
      { new: true }
    );
  }
}

function normalizeDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function normalizeCompensation(rawComp) {
  if (!rawComp || typeof rawComp !== 'object') {
    if (typeof rawComp === 'string' && rawComp.trim()) {
      return { minAmount: null, maxAmount: null, currency: '', period: '', rawText: sanitizePlainText(rawComp, 160) };
    }
    return { minAmount: null, maxAmount: null, currency: '', period: '', rawText: '' };
  }
  const minAmount = normalizeNumber(rawComp.minAmount ?? rawComp.min ?? rawComp.salaryMin);
  const maxAmount = normalizeNumber(rawComp.maxAmount ?? rawComp.max ?? rawComp.salaryMax);
  const currency = sanitizePlainText(rawComp.currency, 16).toUpperCase();
  const periodRaw = sanitizePlainText(rawComp.period, 20).toLowerCase();
  const period = ['year', 'month', 'hour', 'stipend'].includes(periodRaw) ? periodRaw : '';
  const rawText = sanitizePlainText(rawComp.rawText || rawComp.label || rawComp.text, 160);
  return { minAmount, maxAmount, currency, period, rawText };
}

function normalizeExternalRecord(rawItem, sourceMeta = {}) {
  const errors = [];
  if (!rawItem || typeof rawItem !== 'object') {
    return { valid: false, errors: ['Record is not an object'], normalized: null };
  }

  const title = sanitizePlainText(rawItem.title || rawItem.jobTitle || rawItem.role, 180);
  const companyName = sanitizePlainText(
    rawItem.companyName || rawItem.company || rawItem.organization || rawItem.employer,
    160
  );
  const description = sanitizePlainText(
    rawItem.description || rawItem.summary || rawItem.content || rawItem.jobDescription,
    15000
  );

  if (!title) errors.push('Missing opportunity title');
  if (!companyName) errors.push('Missing company name');
  if (!description || description.length < 15) errors.push('Missing or insufficient description');

  const rawAppUrl = rawItem.applicationUrl || rawItem.applyUrl || rawItem.url || rawItem.link;
  const rawOrigUrl = rawItem.originalUrl || rawItem.url || rawItem.link || rawAppUrl;

  const validatedOrigUrl = validateSafeExternalUrl(rawOrigUrl);
  const validatedAppUrl = validateSafeExternalUrl(rawAppUrl);
  const allowLoopbackTestUrl = Boolean(sourceMeta.allowLoopbackUrlsForTest);

  const safeOrigUrl = validatedOrigUrl.valid
    ? validatedOrigUrl.url
    : allowLoopbackTestUrl && rawOrigUrl
    ? sanitizePlainText(rawOrigUrl, 1000)
    : '';
  const safeAppUrl = validatedAppUrl.valid
    ? validatedAppUrl.url
    : allowLoopbackTestUrl && rawAppUrl
    ? sanitizePlainText(rawAppUrl, 1000)
    : safeOrigUrl;

  if (!safeOrigUrl && sourceMeta.sourceCategory !== 'internal') {
    errors.push(validatedOrigUrl.reason || 'Valid HTTP(S) external source URL is required');
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  const opportunityType = normalizeOpportunityType(rawItem.opportunityType || rawItem.employmentType || rawItem.type, title);
  const location = sanitizePlainText(rawItem.location || rawItem.city || 'Unspecified', 160) || 'Unspecified';
  const workMode = normalizeWorkMode(rawItem.workMode || rawItem.remoteType, location);
  const minExperienceYears = normalizeNumber(rawItem.minExperienceYears ?? rawItem.minYears);
  const maxExperienceYears = normalizeNumber(rawItem.maxExperienceYears ?? rawItem.maxYears);
  const experienceLevel = normalizeExperienceLevel(
    rawItem.experienceLevel || rawItem.seniority || rawItem.experience,
    minExperienceYears,
    opportunityType
  );
  const postedAt = normalizeDate(rawItem.postedAt || rawItem.pubDate || rawItem.publishedAt) || new Date();
  const applicationDeadline = normalizeDate(rawItem.applicationDeadline || rawItem.expiresAt || rawItem.deadline);

  const requiredSkills = normalizeSkillsList(rawItem.requiredSkills || rawItem.skills || rawItem.tags);
  const preferredSkills = normalizeSkillsList(rawItem.preferredSkills || rawItem.niceToHaveSkills);
  const requiredQualifications = normalizeStringArray(
    rawItem.requiredQualifications || rawItem.qualifications || rawItem.educationRequirements,
    15,
    200
  );
  const eligibleDegrees = normalizeStringArray(rawItem.eligibleDegrees || rawItem.degrees, 15, 100);
  const eligibleGraduationYears = Array.isArray(rawItem.eligibleGraduationYears)
    ? rawItem.eligibleGraduationYears
        .map((y) => Number(y))
        .filter((y) => Number.isInteger(y) && y >= 1990 && y <= 2040)
    : [];

  const canonicalRole = inferCanonicalRole(title, rawItem.canonicalRoleSlug);
  const canonicalUrl = canonicalizeUrl(safeOrigUrl);
  const sourceExternalId = sanitizePlainText(rawItem.externalId || rawItem.id || rawItem.guid, 180) || canonicalUrl || null;

  const isExpired = applicationDeadline && applicationDeadline.getTime() < Date.now();
  const requestedStatus = sanitizePlainText(rawItem.status, 40).toLowerCase();
  let status = 'active';
  if (requestedStatus === 'pending_verification') {
    status = 'pending_verification';
  } else if (isExpired) {
    status = 'expired';
  }

  const now = new Date();
  return {
    valid: true,
    errors: [],
    normalized: {
      title,
      normalizedTitle: normalizeTitle(title),
      companyName,
      normalizedCompanyName: normalizeCompanyName(companyName),
      companyLogoUrl: validateSafeExternalUrl(rawItem.companyLogoUrl || rawItem.logoUrl).valid
        ? rawItem.companyLogoUrl || rawItem.logoUrl
        : '',
      opportunityType,
      description,
      descriptionSummary: description.length > 260 ? `${description.slice(0, 257)}...` : description,
      requiredSkills,
      preferredSkills,
      requiredQualifications,
      eligibleDegrees,
      eligibleGraduationYears,
      canonicalRoleSlug: canonicalRole.slug,
      canonicalTrack: canonicalRole.track,
      industry: sanitizePlainText(rawItem.industry || rawItem.category, 120),
      location,
      normalizedLocation: normalizeLocation(location),
      workMode,
      experienceLevel,
      minExperienceYears,
      maxExperienceYears,
      internshipDurationMonths: normalizeNumber(rawItem.internshipDurationMonths || rawItem.durationMonths),
      compensation: normalizeCompensation(rawItem.compensation || rawItem.salary || rawItem.stipend),
      postedAt,
      applicationDeadline,
      retrievedAt: now,
      lastVerifiedAt: now,
      sourceCategory: sourceMeta.sourceCategory || 'external',
      sourceType: sourceMeta.sourceType || 'approved_import',
      sourcePlatform: sanitizePlainText(sourceMeta.sourcePlatform || rawItem.sourcePlatform || 'Authorized Partner', 80),
      importMethod: sourceMeta.importMethod || 'approved_import',
      dataOrigin: sourceMeta.dataOrigin || 'provider_verified',
      isPrivateUserSubmission: Boolean(sourceMeta.isPrivateUserSubmission),
      submittedByUserId: sourceMeta.submittedByUserId || null,
      licenseReference: sanitizePlainText(sourceMeta.licenseReference || '', 300),
      sourceSyncStatus: sourceMeta.importMethod === 'student_manual_import' ? 'manual_entry' : 'synced',
      sourceId: sourceMeta.sourceId || null,
      sourceName: sanitizePlainText(sourceMeta.sourceName || rawItem.sourceName || 'Authorized Partner', 140),
      sourceExternalId,
      originalUrl: safeOrigUrl,
      applicationUrl: safeAppUrl,
      canonicalUrl,
      applyMethod: sourceMeta.sourceCategory === 'internal' ? 'internal_mavi' : 'external_link',
      dedupeFingerprint: buildDedupeFingerprint({ companyName, title, location, opportunityType }),
      status,
      verificationStatus:
        sourceMeta.importMethod === 'student_manual_import'
          ? 'verified'
          : status === 'pending_verification'
          ? 'pending_verification'
          : 'verified',
      eligibilityRules: {
        requiredDegrees: eligibleDegrees,
        allowedGraduationYears: eligibleGraduationYears,
        minExperienceYears,
        maxExperienceYears,
        requiredMandatorySkills: normalizeSkillsList(rawItem.mandatorySkills),
        notes: sanitizePlainText(rawItem.eligibilityNotes, 500),
      },
    },
  };
}

module.exports = {
  BaseOpportunityAdapter,
  SKILL_CANONICAL_MAP,
  KNOWN_PLATFORM_DOMAINS,
  sanitizePlainText,
  validateSafeExternalUrl,
  validateManualExternalUrl,
  canonicalizeUrl,
  normalizeCompanyName,
  normalizeTitle,
  normalizeLocation,
  buildDedupeFingerprint,
  computeTokenJaccard,
  canonicalizeSkill,
  normalizeSkillsList,
  normalizeStringArray,
  normalizeOpportunityType,
  normalizeWorkMode,
  normalizeExperienceLevel,
  inferCanonicalRole,
  normalizeCompensation,
  normalizeExternalRecord,
};
