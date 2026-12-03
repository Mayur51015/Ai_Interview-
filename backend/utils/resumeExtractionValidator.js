const { sanitizeUntrustedText } = require('../src/ai/promptSanitizer');
const ApiError = require('./apiError');

/**
 * Strictly forbidden identity/contact fields that must NEVER be extracted
 * from resumes or synced to user profiles/accounts via resume ingestion.
 */
const EXCLUDED_PII_KEYS = new Set([
  'name',
  'fullname',
  'full_name',
  'firstname',
  'first_name',
  'lastname',
  'last_name',
  'email',
  'emailaddress',
  'email_address',
  'mail',
  'phone',
  'phonenumber',
  'phone_number',
  'mobile',
  'mobilenumber',
  'telephone',
  'contactnumber',
  'location',
  'address',
  'street',
  'city',
  'state',
  'country',
  'zip',
  'zipcode',
  'postalcode',
  'postal_code',
]);

const PRIVILEGE_ESCALATION_KEYS = new Set([
  'role',
  'roles',
  'permissions',
  'isadmin',
  'is_admin',
  'status',
  'accountstatus',
  'account_status',
  'isactive',
  'is_active',
  'verificationstatus',
  'verification_status',
  'careertrack',
  'career_track',
  'targetrole',
  'target_role',
  'targetroleid',
  'target_role_id',
  'customroletitle',
  'custom_role_title',
  'experiencelevel',
  'experience_level',
  'yearsofexperience',
  'years_of_experience',
]);

const SKILL_ALIASES = Object.freeze({
  js: 'JavaScript',
  javascript: 'JavaScript',
  ecmascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  reactjs: 'React',
  'react.js': 'React',
  react: 'React',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  node: 'Node.js',
  expressjs: 'Express',
  'express.js': 'Express',
  express: 'Express',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  vuejs: 'Vue.js',
  'vue.js': 'Vue.js',
  vue: 'Vue.js',
  angularjs: 'Angular',
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  mongo: 'MongoDB',
  mongodb: 'MongoDB',
  mysql: 'MySQL',
  k8s: 'Kubernetes',
  kubernetes: 'Kubernetes',
  golang: 'Go',
  'c++': 'C++',
  cpp: 'C++',
  csharp: 'C#',
  'c#': 'C#',
  py: 'Python',
  python: 'Python',
  aws: 'AWS',
  'amazon web services': 'AWS',
  gcp: 'GCP',
  'google cloud': 'GCP',
  'google cloud platform': 'GCP',
  azure: 'Microsoft Azure',
  docker: 'Docker',
  git: 'Git',
  cicd: 'CI/CD',
  'ci/cd': 'CI/CD',
  graphql: 'GraphQL',
  'rest api': 'REST APIs',
  'rest apis': 'REST APIs',
  restful: 'REST APIs',
  salesforce: 'Salesforce CRM',
  'salesforce crm': 'Salesforce CRM',
  'power bi': 'Power BI',
  powerbi: 'Power BI',
  excel: 'Microsoft Excel',
  'microsoft excel': 'Microsoft Excel',
  seo: 'SEO',
  sem: 'SEM',
  crm: 'CRM',
  erp: 'ERP',
  pmp: 'Project Management',
  jira: 'Jira',
  figma: 'Figma',
  sql: 'SQL',
  tailwind: 'Tailwind CSS',
  'tailwind css': 'Tailwind CSS',
  tailwindcss: 'Tailwind CSS',
});

/**
 * Strips HTML tags, control characters, and neutralizes prompt-injection markers.
 */
function sanitizeString(value, maxLength = 500) {
  if (typeof value !== 'string') return '';
  const { sanitized } = sanitizeUntrustedText(value, { strict: false, maxLength });
  return sanitized
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Strips strictly excluded PII keys recursively from any object/array structure
 * and returns both cleaned clone and count of stripped excluded properties.
 */
const ENTITY_NAME_CONTEXTS = new Set(['certifications', 'certificates', 'projects', 'projectwork']);

function stripExcludedPiiFields(input, depth = 0, contextKey = '') {
  if (depth > 8 || input === null || input === undefined) {
    return { cleaned: input, strippedCount: 0 };
  }

  if (Array.isArray(input)) {
    let totalStripped = 0;
    const cleaned = input.map((item) => {
      const res = stripExcludedPiiFields(item, depth + 1, contextKey);
      totalStripped += res.strippedCount;
      return res.cleaned;
    });
    return { cleaned, strippedCount: totalStripped };
  }

  if (typeof input === 'object' && !(input instanceof Date)) {
    let totalStripped = 0;
    const cleaned = {};
    const lowerContext = String(contextKey).toLowerCase().trim();
    const allowEntityNameKey =
      ENTITY_NAME_CONTEXTS.has(lowerContext) &&
      !('email' in input || 'phone' in input || 'phoneNumber' in input || 'fullName' in input);

    for (const [key, val] of Object.entries(input)) {
      const normalizedKey = String(key).toLowerCase().trim();
      const isAllowedCertOrProjName = normalizedKey === 'name' && allowEntityNameKey;
      if (EXCLUDED_PII_KEYS.has(normalizedKey) && !isAllowedCertOrProjName) {
        if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== 'Not specified') {
          totalStripped += 1;
        }
        continue;
      }
      const nextContext = normalizedKey === 'edited' ? lowerContext : normalizedKey;
      const res = stripExcludedPiiFields(val, depth + 1, nextContext);
      totalStripped += res.strippedCount;
      cleaned[key] = res.cleaned;
    }
    return { cleaned, strippedCount: totalStripped };
  }

  return { cleaned: input, strippedCount: 0 };
}

/**
 * Normalizes a skill string to canonical casing/naming and strips noisy suffixes.
 */
function normalizeSkillName(rawSkill) {
  const cleaned = sanitizeString(rawSkill, 80);
  if (!cleaned) return '';
  const key = cleaned.toLowerCase();
  if (SKILL_ALIASES[key]) {
    return SKILL_ALIASES[key];
  }
  return cleaned;
}

/**
 * Builds canonical deduplication lookup key for comparing skills across sources.
 */
function canonicalSkillKey(skillName) {
  const normalized = normalizeSkillName(skillName);
  return normalized.toLowerCase().replace(/[^a-z0-9+#]/g, '');
}

/**
 * Deduplicates an array of skills using canonical aliases while preserving first clean label.
 */
function deduplicateSkills(list = [], maxItems = 60) {
  if (!Array.isArray(list)) return [];
  const seen = new Map();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeSkillName(item);
    if (!normalized || normalized.length < 1) continue;
    const key = canonicalSkillKey(normalized);
    if (!key) continue;
    if (!seen.has(key)) {
      seen.set(key, normalized);
    }
    if (seen.size >= maxItems) break;
  }
  return Array.from(seen.values());
}

/**
 * Validates and cleans http/https URLs (rejects javascript:, data:, vbscript:, etc.).
 */
function sanitizeHttpUrl(rawUrl) {
  const str = sanitizeString(rawUrl, 300);
  if (!str || /^not specified$/i.test(str)) return '';
  const candidate = /^https?:\/\//i.test(str) ? str : (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(str) ? `https://${str}` : '');
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Validates that a client sync payload does not attempt to modify excluded PII
 * or protected account/track/role fields.
 */
function assertSafeSyncPayload(payload = {}) {
  if (!payload || typeof payload !== 'object') {
    throw ApiError.badRequest('Invalid profile synchronization payload.');
  }

  const forbiddenPiiFound = [];
  const forbiddenPrivilegeFound = [];

  const scanKeys = (obj, pathPrefix = '', depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 6) return;
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => scanKeys(item, `${pathPrefix}[${idx}]`, depth + 1));
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      const lower = k.toLowerCase().trim();
      const fullPath = pathPrefix ? `${pathPrefix}.${k}` : k;
      const isEntityTitleName =
        lower === 'name' &&
        /^(certifications|projects)\[\d+\]\.edited$/i.test(pathPrefix);
      if (
        !isEntityTitleName &&
        ['name', 'fullname', 'full_name', 'firstname', 'first_name', 'lastname', 'last_name', 'email', 'emailaddress', 'email_address', 'phone', 'phonenumber', 'phone_number', 'mobile', 'mobilenumber', 'location', 'address'].includes(lower)
      ) {
        if (v !== undefined) {
          forbiddenPiiFound.push(fullPath);
        }
      }
      if (PRIVILEGE_ESCALATION_KEYS.has(lower)) {
        if (v !== undefined) {
          forbiddenPrivilegeFound.push(fullPath);
        }
      }
      if (v && typeof v === 'object') {
        scanKeys(v, fullPath, depth + 1);
      }
    }
  };

  scanKeys(payload);

  if (forbiddenPrivilegeFound.length > 0) {
    throw ApiError.forbidden(
      `Protected account, role, or track fields cannot be modified via resume sync: ${forbiddenPrivilegeFound.join(', ')}`
    );
  }

  if (forbiddenPiiFound.length > 0) {
    throw ApiError.badRequest(
      `Strictly excluded identity/contact fields (${forbiddenPiiFound.join(', ')}) cannot be modified via resume synchronization. Use Account Settings or Profile Editor instead.`
    );
  }
}

/**
 * Validates and normalizes structured extraction output from Gemini / partial parser
 * into a strict, injection-safe, PII-free Resume Extraction schema.
 */
function validateAndNormalizeExtraction(rawResult, { rawText = '' } = {}) {
  if (!rawResult || typeof rawResult !== 'object' || Array.isArray(rawResult)) {
    throw ApiError.internal('Malformed AI extraction output: expected structured JSON object.');
  }

  // Strip any banned PII keys at any depth before inspection
  const { cleaned: strippedResult, strippedCount } = stripExcludedPiiFields(rawResult);
  const uncertainFields = [];

  // 1. Professional Links only (NEVER name, email, phone, location)
  const rawContact = strippedResult.candidateInfo || strippedResult.profileLinks || {};
  const candidateInfo = {
    linkedin: sanitizeHttpUrl(rawContact.linkedin),
    github: sanitizeHttpUrl(rawContact.github),
    portfolio: sanitizeHttpUrl(rawContact.portfolio || rawContact.website),
  };

  // 2. Professional Summary
  const summary = sanitizeString(strippedResult.summary || strippedResult.professionalSummary || '', 1200);

  // 3. Skills categorization (supports Technical & Non-Technical)
  const rawSkills = strippedResult.skills && typeof strippedResult.skills === 'object' && !Array.isArray(strippedResult.skills)
    ? strippedResult.skills
    : {};

  const programmingLanguages = deduplicateSkills(
    rawSkills.languages || rawSkills.programmingLanguages || [],
    30
  );
  const frameworks = deduplicateSkills(
    rawSkills.frameworks || rawSkills.frameworksAndLibraries || [],
    40
  );
  const databases = deduplicateSkills(rawSkills.databases || [], 25);
  const cloudAndDevops = deduplicateSkills(rawSkills.cloudAndDevops || rawSkills.cloud || [], 30);
  const tools = deduplicateSkills(
    [
      ...(Array.isArray(rawSkills.tools) ? rawSkills.tools : []),
      ...(Array.isArray(rawSkills.toolsAndTechnologies) ? rawSkills.toolsAndTechnologies : []),
      ...databases,
      ...cloudAndDevops,
    ],
    50
  );
  const soft = deduplicateSkills(rawSkills.soft || rawSkills.softSkills || [], 30);

  const explicitTechnical = Array.isArray(strippedResult.skills)
    ? strippedResult.skills
    : (rawSkills.technical || rawSkills.technicalSkills || []);

  const technical = deduplicateSkills(
    [...explicitTechnical, ...programmingLanguages, ...frameworks, ...databases, ...cloudAndDevops, ...tools],
    75
  );

  // 4. Work Experience
  const rawExp = strippedResult.workExperience || strippedResult.experience || strippedResult.employment || [];
  const workExperience = [];
  if (Array.isArray(rawExp)) {
    for (let i = 0; i < Math.min(rawExp.length, 25); i++) {
      const exp = rawExp[i];
      if (!exp || typeof exp !== 'object') continue;
      const title = sanitizeString(exp.title || exp.role || exp.position || '', 120);
      const company = sanitizeString(exp.company || exp.organization || exp.employer || '', 120);
      if (!title && !company) continue;

      const startDate = sanitizeString(exp.startDate || exp.start || '', 40);
      const endDate = sanitizeString(exp.endDate || exp.end || '', 40);
      const duration = sanitizeString(
        exp.duration || exp.dates || exp.period || (startDate || endDate ? `${startDate || '?'} - ${endDate || (exp.isCurrent ? 'Present' : '?')}` : ''),
        80
      );
      const isCurrent = Boolean(exp.isCurrent || /present|current/i.test(`${endDate} ${duration}`));
      const responsibilities = Array.isArray(exp.responsibilities)
        ? exp.responsibilities.map((r) => sanitizeString(r, 400)).filter(Boolean).slice(0, 12)
        : [];
      const highlights = Array.isArray(exp.highlights)
        ? exp.highlights.map((h) => sanitizeString(h, 400)).filter(Boolean).slice(0, 12)
        : [];
      const combinedResponsibilities = responsibilities.length > 0 ? responsibilities : highlights;

      if (!duration && !startDate && !endDate) {
        uncertainFields.push({
          path: `workExperience[${workExperience.length}].duration`,
          field: 'Employment Dates',
          value: `${title || 'Role'} at ${company || 'Organization'}`,
          reason: 'Missing employment dates in resume text; please verify start and end dates.',
        });
      }

      workExperience.push({
        title: title || 'Professional Role',
        role: title || 'Professional Role',
        company: company || 'Organization',
        startDate,
        endDate: isCurrent && !endDate ? 'Present' : endDate,
        duration,
        isCurrent,
        responsibilities: combinedResponsibilities,
        highlights: highlights.length > 0 ? highlights : combinedResponsibilities,
      });
    }
  }

  // Flag overlapping active current roles as needing user review if multiple non-advisory roles have uncertain overlap
  const currentRolesCount = workExperience.filter((w) => w.isCurrent).length;
  if (currentRolesCount > 1) {
    uncertainFields.push({
      path: 'workExperience',
      field: 'Concurrent Current Roles',
      value: `${currentRolesCount} active positions`,
      reason: 'Multiple roles appear marked as currently active; verify end dates before merging.',
    });
  }

  // 5. Education
  const rawEdu = strippedResult.education || strippedResult.academics || [];
  const education = [];
  const currentYear = new Date().getFullYear();
  if (Array.isArray(rawEdu)) {
    for (let i = 0; i < Math.min(rawEdu.length, 15); i++) {
      const edu = rawEdu[i];
      if (!edu || typeof edu !== 'object') continue;
      const degree = sanitizeString(edu.degree || edu.program || '', 150);
      const institution = sanitizeString(edu.institution || edu.school || edu.university || '', 150);
      if (!degree && !institution) continue;

      const rawYear = sanitizeString(String(edu.graduationYear || edu.year || edu.duration || ''), 30);
      const yearNumMatch = rawYear.match(/\b(19\d{2}|20\d{2})\b/g);
      const parsedGradYear = yearNumMatch ? Number(yearNumMatch[yearNumMatch.length - 1]) : null;
      const gpaOrScore = sanitizeString(String(edu.gpaOrScore || edu.gpa || edu.cgpa || ''), 30);

      if (!rawYear || (parsedGradYear && (parsedGradYear < 1950 || parsedGradYear > currentYear + 8))) {
        uncertainFields.push({
          path: `education[${education.length}].year`,
          field: 'Graduation Year',
          value: `${degree || 'Degree'} — ${institution || 'Institution'}`,
          reason: parsedGradYear
            ? `Unusual graduation year (${parsedGradYear}) extracted; verify before syncing.`
            : 'Graduation year was not explicitly specified in resume.',
        });
      }

      education.push({
        degree: degree || 'Academic Degree',
        institution: institution || 'Academic Institution',
        year: rawYear,
        graduationYear: parsedGradYear,
        gpaOrScore,
      });
    }
  }

  // 6. Projects
  const rawProjects = strippedResult.projects || strippedResult.projectWork || [];
  const projects = [];
  if (Array.isArray(rawProjects)) {
    for (let i = 0; i < Math.min(rawProjects.length, 20); i++) {
      const proj = rawProjects[i];
      if (!proj || typeof proj !== 'object') continue;
      const title = sanitizeString(proj.title || proj.name || '', 140);
      const description = sanitizeString(proj.description || proj.summary || '', 800);
      if (!title && !description) continue;

      const technologies = deduplicateSkills(proj.technologies || proj.techStack || proj.toolsUsed || [], 25);
      const highlights = Array.isArray(proj.highlights)
        ? proj.highlights.map((h) => sanitizeString(h, 300)).filter(Boolean).slice(0, 8)
        : [];
      const link = sanitizeHttpUrl(proj.link || proj.url);

      if (!description || description.length < 15) {
        uncertainFields.push({
          path: `projects[${projects.length}].description`,
          field: 'Project Description',
          value: title || 'Untitled Project',
          reason: 'Brief or missing project description extracted; review or enrich before syncing.',
        });
      }

      projects.push({
        title: title || 'Project Deliverable',
        description,
        technologies,
        techStack: technologies,
        highlights,
        link,
      });
    }
  }

  // 7. Certifications
  const rawCerts = strippedResult.certifications || strippedResult.certificates || [];
  const certifications = [];
  if (Array.isArray(rawCerts)) {
    for (let i = 0; i < Math.min(rawCerts.length, 25); i++) {
      const c = rawCerts[i];
      if (!c) continue;
      const name = sanitizeString(typeof c === 'string' ? c : (c.name || c.title || ''), 160);
      if (!name) continue;
      const issuer = sanitizeString(typeof c === 'string' ? '' : (c.issuer || c.organization || ''), 120);
      const year = sanitizeString(typeof c === 'string' ? '' : String(c.year || c.issueDate || ''), 30);
      const credentialUrl = sanitizeHttpUrl(typeof c === 'string' ? '' : c.credentialUrl);

      if (!issuer) {
        uncertainFields.push({
          path: `certifications[${certifications.length}].issuer`,
          field: 'Certification Issuer',
          value: name,
          reason: 'Issuing organization missing from resume; please verify or add issuer.',
        });
      }

      certifications.push({
        name,
        issuer: issuer || 'Unspecified Issuer',
        year,
        credentialUrl,
      });
    }
  }

  // 8. Achievements, Spoken Languages & Relevant Domains
  const achievements = Array.isArray(strippedResult.achievements)
    ? Array.from(new Set(strippedResult.achievements.map((a) => sanitizeString(a, 300)).filter(Boolean))).slice(0, 20)
    : [];

  const spokenLanguages = Array.isArray(strippedResult.spokenLanguages || strippedResult.humanLanguages)
    ? Array.from(
        new Set(
          (strippedResult.spokenLanguages || strippedResult.humanLanguages)
            .map((l) => sanitizeString(l, 50))
            .filter((l) => l && !['c', 'c++', 'java', 'python', 'javascript', 'typescript', 'go', 'rust', 'sql'].includes(l.toLowerCase()))
        )
      ).slice(0, 15)
    : [];

  const relevantDomains = Array.isArray(strippedResult.relevantDomains || strippedResult.domains)
    ? Array.from(
        new Set((strippedResult.relevantDomains || strippedResult.domains).map((d) => sanitizeString(d, 80)).filter(Boolean))
      ).slice(0, 15)
    : [];

  // 9. Sections detection (without reading PII values)
  const hasContactLinks = Boolean(candidateInfo.linkedin || candidateInfo.github || candidateInfo.portfolio);
  const rawHasEmailOrPhonePattern = Boolean(
    rawText && (/@/.test(rawText) || /\b(?:linkedin\.com|github\.com)\b/i.test(rawText) || /\bcontact\b/i.test(rawText))
  );
  const sections = {
    hasContact: Boolean(strippedResult.sections?.hasContact ?? (hasContactLinks || rawHasEmailOrPhonePattern)),
    hasSummary: Boolean(strippedResult.sections?.hasSummary ?? summary.length > 20),
    hasExperience: Boolean(strippedResult.sections?.hasExperience ?? workExperience.length > 0),
    hasSkills: Boolean(strippedResult.sections?.hasSkills ?? (technical.length > 0 || soft.length > 0)),
    hasProjects: Boolean(strippedResult.sections?.hasProjects ?? projects.length > 0),
    hasEducation: Boolean(strippedResult.sections?.hasEducation ?? education.length > 0),
    hasCertifications: Boolean(strippedResult.sections?.hasCertifications ?? certifications.length > 0),
  };

  return {
    candidateInfo,
    summary,
    skills: {
      languages: programmingLanguages,
      frameworks,
      databases,
      cloudAndDevops,
      tools,
      soft,
      technical,
    },
    sections,
    workExperience,
    workExperienceHighlights: Array.isArray(strippedResult.workExperienceHighlights) && strippedResult.workExperienceHighlights.length > 0
      ? strippedResult.workExperienceHighlights.map((h) => sanitizeString(h, 300)).filter(Boolean).slice(0, 6)
      : workExperience.flatMap((w) => w.highlights || []).slice(0, 5),
    projects,
    education,
    certifications,
    achievements,
    spokenLanguages,
    relevantDomains,
    extractionMetadata: {
      schemaVersion: '2.0',
      excludedFieldsEnforced: {
        name: true,
        email: true,
        phone: true,
        location: true,
      },
      excludedFieldsStrippedCount: strippedCount,
      uncertainFields,
      extractedAt: new Date(),
    },
  };
}

module.exports = {
  EXCLUDED_PII_KEYS,
  PRIVILEGE_ESCALATION_KEYS,
  SKILL_ALIASES,
  sanitizeString,
  stripExcludedPiiFields,
  normalizeSkillName,
  canonicalSkillKey,
  deduplicateSkills,
  sanitizeHttpUrl,
  assertSafeSyncPayload,
  validateAndNormalizeExtraction,
};
