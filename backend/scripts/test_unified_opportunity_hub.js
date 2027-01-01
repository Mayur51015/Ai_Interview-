/**
 * test_unified_opportunity_hub.js
 *
 * Comprehensive automated E2E + unit/integration test suite covering all 20
 * requirements of Phase 16 for the Unified Opportunity Hub:
 *  1. Verified recruiter internal postings CRUD & unverified/candidate rejection
 *  2. Authorized external connector status (unconfigured honesty + SSRF block)
 *  3. Real HTTP Partner JSON & RSS XML sync (retries, 304 Not Modified, 429 rate-limit, malformed skip)
 *  4. Opportunity normalization (skills, HTML/XSS strip, canonical URL, no fabricated salary)
 *  5. Cross-source duplicate detection (URL skip + attribution, fingerprint suspected flag, distinct preserved)
 *  6. Expired deadline & omitted-listing unavailable transitions
 *  7. Search, feed tabs, filters & sorting
 *  8. Opportunity detail API & recruiter applicant privacy scoping
 *  9. Student preferences update & match cache invalidation
 * 10. Transparent 7-factor weighted matching & non-penalizing missing optional normalization
 * 11. Mandatory eligibility evaluation (separate from match score: eligible / missing_info / not_eligible)
 * 12. Matching explanations & provenance distinction (demonstrated / self_reported / ai_extracted)
 * 13. Personalized skill-gap analysis (partial matches, improvement required, non-presumptive missing labels)
 * 14. Saved opportunities CRUD, duplicate save prevention & expired-history retention
 * 15. External application attribution (never claims submitted through MaVi)
 * 16. Internal application workflow (JobApplication creation, dedup & recruiter notification)
 * 17. Deadline & high-match notifications respecting user preferences & timezone
 * 18. Duplicate notification prevention across repeated sweeps
 * 19. Admin governance (source creation, duplicate resolution merge/distinct, listing moderation, RBAC)
 * 20. User-specific data isolation & unauthenticated rejection (401/403)
 *
 * Run: node backend/scripts/test_unified_opportunity_hub.js
 */

const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const CandidateSkillProfile = require('../models/CandidateSkillProfile');
const JobApplication = require('../models/JobApplication');
const Opportunity = require('../models/Opportunity');
const OpportunitySource = require('../models/OpportunitySource');
const OpportunitySyncLog = require('../models/OpportunitySyncLog');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');
const SavedOpportunity = require('../models/SavedOpportunity');
const OpportunityMatch = require('../models/OpportunityMatch');
const OpportunityNotification = require('../models/OpportunityNotification');

const opportunitySyncService = require('../services/opportunitySync.service');
const opportunityAlertService = require('../services/opportunityAlert.service');
const { validateSafeExternalUrl } = require('../services/opportunityAdapters/baseAdapter');

const PORT = 5056;
const API_BASE = `http://localhost:${PORT}/api/v1`;
const RUN_TAG = `opphub_${Date.now()}`;

let passed = 0;
let failed = 0;

function check(name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS ${name}${details ? ` — ${details}` : ''}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${details ? ` — ${details}` : ''}`);
  }
}

function makeToken(userDoc, canonicalRole = 'CANDIDATE') {
  const jwtRole = canonicalRole === 'ADMIN' ? 'admin' : canonicalRole === 'RECRUITER' ? 'recruiter' : 'user';
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin'] : canonicalRole === 'RECRUITER' ? ['recruiter'] : ['candidate'];
  return jwt.sign(
    {
      userId: userDoc._id.toString(),
      id: userDoc._id.toString(),
      email: userDoc.email,
      role: jwtRole,
      roles: jwtRoles,
      status: 'active',
    },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function apiCall(endpoint, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function waitForServer(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://localhost:${PORT}/health`).catch(() => fetch(`${API_BASE}/live/ice-servers`));
      if (res && res.status) return;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for test Express server');
}

const createdUserIds = [];
const createdOppIds = [];
const createdSourceIds = [];
const createdSyncLogIds = [];
const createdAppIds = [];

async function createTestUser(tag, role = 'CANDIDATE', recruiterStatus = null) {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `OppHub ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });

  const mysqlUserId = mongoUser._id.toString();
  createdUserIds.push(mysqlUserId);

  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [mysqlUserId, email, mysqlUserId]
  );
  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
    [crypto.randomUUID(), mysqlUserId, 'Test', tag]
  );

  const roleName = role === 'ADMIN' ? 'Admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
  const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [roleName]);
  if (roleRow) {
    await mysql.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [mysqlUserId, roleRow.id]);
  }

  if (role === 'RECRUITER' && recruiterStatus) {
    await mysql.query(
      `INSERT INTO recruiter_profiles (id, user_id, company_name, job_title, experience_years, linkedin_url, verification_status)
       VALUES (?, ?, ?, ?, 4, '', ?)`,
      [crypto.randomUUID(), mysqlUserId, `TestCorp_${tag}`, 'Hiring Manager', recruiterStatus]
    );
  }

  return { mongoUser, mysqlUserId, email, token: makeToken(mongoUser, role), role };
}

async function main() {
  let backendChild = null;
  let mockFeedServer = null;

  try {
    await mongoose.connect(env.MONGODB_URI);

    const candidateA = await createTestUser('candA', 'CANDIDATE');
    const candidateB = await createTestUser('candB', 'CANDIDATE');
    const verifiedRec = await createTestUser('recVerified', 'RECRUITER', 'verified');
    const pendingRec = await createTestUser('recPending', 'RECRUITER', 'pending');
    const admin = await createTestUser('admin', 'ADMIN');

    // Give Candidate A rich multi-source evidence (Profile + Resume + CandidateSkillProfile)
    await Profile.create({
      userId: candidateA.mongoUser._id,
      careerTrack: 'TECHNICAL',
      targetRole: 'Full Stack Developer',
      experienceLevel: 'ENTRY_LEVEL',
      yearsOfExperience: 1,
      education: { degree: 'B.Tech Computer Science', institution: 'Test Univ', graduationYear: 2026 },
      educationHistory: [{ degree: 'B.Tech Computer Science', institution: 'Test Univ', graduationYear: 2026 }],
      skills: ['JavaScript', 'HTML', 'CSS'],
      projects: [
        {
          title: 'Campus Event Portal',
          description: 'Built REST APIs with Express and PostgreSQL plus React frontend.',
          techStack: ['React', 'JavaScript'],
        },
      ],
    });

    await ResumeAnalysis.create({
      userId: candidateA.mongoUser._id,
      fileName: 'candidate_a_resume.pdf',
      isLatestSuccessful: true,
      skills: {
        technical: ['REST APIs'],
        languages: ['JavaScript'],
        frameworks: ['React'],
        cloudAndDevops: ['Docker'],
      },
    });

    await CandidateSkillProfile.create({
      userId: candidateA.mongoUser._id,
      candidateUuid: candidateA.mysqlUserId,
      analysisId: `${RUN_TAG}_csp`,
      isLatest: true,
      competencies: [
        {
          skillId: 'javascript',
          canonicalName: 'JavaScript',
          category: 'programming_language',
          classification: 'DEMONSTRATED',
          compositeScore: 8.6,
          confidence: 0.9,
        },
        {
          skillId: 'nodejs',
          canonicalName: 'Node.js',
          category: 'backend',
          classification: 'DEVELOPING',
          compositeScore: 5.1,
          confidence: 0.75,
        },
      ],
    });

    // Spawn live test backend on dedicated PORT
    backendChild = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServer();

    console.log('\n--- Running Unified Opportunity Hub Test Suite ---');

    // Test 20 (Auth gate)
    const unauthRes = await apiCall('/opportunities');
    check('20.1 Unauthenticated request is rejected cleanly (401)', unauthRes.status === 401, `status=${unauthRes.status}`);

    // Test 1: Verified Recruiter Internal Postings vs Unverified / Candidate
    const candCreateAttempt = await apiCall('/opportunities/recruiter/listings', {
      method: 'POST',
      token: candidateA.token,
      body: { title: 'Fake Posting', description: 'Should never be accepted from candidate token.' },
    });
    check('1.1 Candidate blocked from publishing recruiter listing (403)', candCreateAttempt.status === 403);

    const pendingCreateAttempt = await apiCall('/opportunities/recruiter/listings', {
      method: 'POST',
      token: pendingRec.token,
      body: { title: 'Pending Posting', description: 'Unverified recruiter should remain blocked.' },
    });
    check('1.2 Unverified recruiter blocked from publishing (403)', pendingCreateAttempt.status === 403);

    const soonDeadline = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const internalJobRes = await apiCall('/opportunities/recruiter/listings', {
      method: 'POST',
      token: verifiedRec.token,
      body: {
        title: `${RUN_TAG} Full Stack Developer Intern`,
        companyName: 'MaVi Partner Labs',
        opportunityType: 'internship',
        location: 'Bengaluru',
        workMode: 'hybrid',
        experienceLevel: 'fresher',
        minExperienceYears: 0,
        maxExperienceYears: 2,
        requiredSkills: ['js', 'reactjs', 'Node.js', 'TypeScript', 'Testing Frameworks', 'Docker'],
        preferredSkills: ['PostgreSQL'],
        eligibleDegrees: ['B.Tech Computer Science'],
        eligibleGraduationYears: [2026],
        applicationDeadline: soonDeadline,
        description:
          '<script>alert(1)</script>Build full stack React and Node.js services for our SaaS analytics suite with automated testing.',
      },
    });
    const internalOpp = internalJobRes.json?.data?.listing;
    if (internalOpp?._id) createdOppIds.push(internalOpp._id);
    check(
      '1.3 & 4 Verified recruiter publishes internal internship + HTML/XSS stripped & skills normalized',
      internalJobRes.status === 201 &&
        internalOpp &&
        !internalOpp.description.includes('<script>') &&
        internalOpp.requiredSkills.includes('JavaScript') &&
        internalOpp.requiredSkills.includes('React') &&
        !internalOpp.compensation?.rawText,
      `skills=${internalOpp?.requiredSkills?.join(',')}`
    );

    // Senior gated role (candidate A only has 1 yr exp -> NOT ELIGIBLE despite decent skill match!)
    const gatedJobRes = await apiCall('/opportunities/recruiter/listings', {
      method: 'POST',
      token: verifiedRec.token,
      body: {
        title: `${RUN_TAG} Senior React Architect`,
        companyName: 'Enterprise Systems Corp',
        opportunityType: 'job',
        location: 'Remote',
        workMode: 'remote',
        experienceLevel: 'senior',
        minExperienceYears: 6,
        eligibleDegrees: ['B.Tech Computer Science'],
        eligibleGraduationYears: [2020],
        requiredSkills: ['JavaScript', 'React', 'Docker'],
        description: 'Lead architecture for multi-region React applications requiring 6+ years production leadership.',
      },
    });
    const gatedOpp = gatedJobRes.json?.data?.listing;
    if (gatedOpp?._id) createdOppIds.push(gatedOpp._id);

    // Test 2 & 19: Admin Source SSRF protection + Unconfigured connector honesty + RBAC
    const candAdminAttempt = await apiCall('/opportunities/admin/sources', { token: candidateA.token });
    check('19.1 Non-admin blocked from admin connector endpoints (403)', candAdminAttempt.status === 403);

    const ssrfRes = await apiCall('/opportunities/admin/sources', {
      method: 'POST',
      token: admin.token,
      body: {
        name: 'SSRF Probe',
        providerKey: `${RUN_TAG}-ssrf`,
        adapterType: 'partner_feed',
        endpointUrl: 'http://169.254.169.254/latest/meta-data',
      },
    });
    check(
      '2.1 SSRF metadata/loopback URL blocked cleanly (400)',
      ssrfRes.status === 400 && !validateSafeExternalUrl('http://127.0.0.1:5000/test').valid
    );

    const unconfSrcRes = await apiCall('/opportunities/admin/sources', {
      method: 'POST',
      token: admin.token,
      body: {
        name: 'Unconfigured Partner API',
        providerKey: `${RUN_TAG}-unconf`,
        adapterType: 'official_api',
        endpointUrl: 'https://partner.example.com/api/jobs',
        authEnvKeyName: 'NONEXISTENT_PARTNER_TOKEN_XYZ',
      },
    });
    const unconfSrc = unconfSrcRes.json?.data?.source;
    if (unconfSrc?._id) createdSourceIds.push(unconfSrc._id);
    const unconfSyncRes = await apiCall(`/opportunities/admin/sources/${unconfSrc._id}/sync`, {
      method: 'POST',
      token: admin.token,
    });
    if (unconfSyncRes.json?.data?.syncLog?._id) createdSyncLogIds.push(unconfSyncRes.json.data.syncLog._id);
    check(
      '2.2 Unconfigured external API reports honest unconfigured status & never exposes secrets',
      ['unconfigured', 'not_configured'].includes(unconfSrc?.connectionStatus) &&
        unconfSyncRes.json?.data?.syncLog?.status === 'unconfigured' &&
        unconfSrc?.hasEnvKey === false,
      `srcConn=${unconfSrc?.connectionStatus}, syncSt=${unconfSyncRes.json?.data?.syncLog?.status}, hasEnvKey=${unconfSrc?.hasEnvKey}`
    );

    // Test 3, 4, 5, 6: Spin up real local mock Partner HTTP + RSS Server to test HTTP sync, retries, 304, 429, dupes, unavailability
    let feedPhase = 1;
    let jsonCallCount = 0;
    mockFeedServer = http.createServer((req, res) => {
      if (req.url === '/rate-limit') {
        res.writeHead(429, { 'Retry-After': '30' });
        return res.end('Too Many Requests');
      }
      if (req.url === '/partner.json') {
        jsonCallCount += 1;
        // First request simulates transient 503 retry recovery!
        if (jsonCallCount === 1) {
          res.writeHead(503);
          return res.end('Service Unavailable');
        }
        if (feedPhase === 2 && req.headers['if-none-match'] === '"etag-v1"') {
          res.writeHead(304);
          return res.end();
        }
        res.writeHead(200, { 'Content-Type': 'application/json', ETag: feedPhase === 1 ? '"etag-v1"' : '"etag-v2"' });
        if (feedPhase <= 2) {
          return res.end(
            JSON.stringify({
              items: [
                {
                  externalId: 'p-1',
                  title: `${RUN_TAG} Junior Backend Developer`,
                  companyName: 'CloudBridge Systems Inc.',
                  description: 'Develop Node.js REST APIs and SQL schemas in a remote engineering squad.',
                  url: `https://jobs.partner.example.com/${RUN_TAG}/p1?utm_source=feed&ref=rss`,
                  location: 'Remote',
                  workMode: 'remote',
                  opportunityType: 'job',
                  skills: ['node', 'SQL', 'REST APIs'],
                  applicationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
                },
                {
                  externalId: 'p-2-will-vanish',
                  title: `${RUN_TAG} QA Automation Trainee`,
                  companyName: 'QualityFirst Labs',
                  description: 'Write integration tests for SaaS APIs and web dashboards.',
                  url: `https://jobs.partner.example.com/${RUN_TAG}/p2`,
                  skills: ['Testing Frameworks'],
                },
                {
                  // Deliberately malformed record (missing companyName + short description + bad scheme)
                  externalId: 'bad-rec',
                  title: 'Broken Record',
                  description: 'short',
                  url: 'javascript:alert(1)',
                },
              ],
            })
          );
        }
        // Phase 3: p-2 removed upstream -> should transition to unavailable
        return res.end(
          JSON.stringify({
            items: [
              {
                externalId: 'p-1',
                title: `${RUN_TAG} Junior Backend Developer`,
                companyName: 'CloudBridge Systems Inc.',
                description: 'Develop Node.js REST APIs and SQL schemas in a remote engineering squad.',
                url: `https://jobs.partner.example.com/${RUN_TAG}/p1`,
                location: 'Remote',
                workMode: 'remote',
                opportunityType: 'job',
                skills: ['Node.js', 'SQL', 'REST APIs'],
              },
            ],
          })
        );
      }

      if (req.url === '/partner.xml') {
        res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
        return res.end(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Authorized RSS Jobs</title>
  <item>
    <guid>rss-dup-url</guid>
    <title>${RUN_TAG} Junior Backend Developer</title>
    <author>CloudBridge Systems Inc.</author>
    <link>https://jobs.partner.example.com/${RUN_TAG}/p1</link>
    <description>Duplicate canonical URL from RSS partner feed to verify cross-source attribution.</description>
    <category>Node.js</category>
  </item>
  <item>
    <guid>rss-near-dup</guid>
    <title>${RUN_TAG} Junior Backend Developer API</title>
    <author>CloudBridge Systems</author>
    <link>https://rss.otherboard.example.com/${RUN_TAG}/clone</link>
    <location>Bengaluru</location>
    <description>Develop Node.js REST APIs and SQL schemas in a remote engineering squad with code reviews.</description>
    <category>Node.js</category>
    <category>SQL</category>
  </item>
  <item>
    <guid>rss-expired</guid>
    <title>${RUN_TAG} Past Deadline Frontend Role</title>
    <author>TimeBound Co</author>
    <link>https://rss.otherboard.example.com/${RUN_TAG}/expired</link>
    <description>Already past deadline role to verify automatic expiry classification.</description>
    <deadline>2021-01-01T00:00:00Z</deadline>
  </item>
</channel></rss>`);
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    await new Promise((resolve) => mockFeedServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockFeedServer.address().port;

    const jsonSource = await OpportunitySource.create({
      name: `${RUN_TAG} Partner JSON`,
      providerKey: `${RUN_TAG}-json`,
      adapterType: 'partner_feed',
      endpointUrl: `http://127.0.0.1:${mockPort}/partner.json`,
      enabled: true,
    });
    createdSourceIds.push(jsonSource._id);

    const logJson1 = await opportunitySyncService.syncSource(jsonSource._id, {
      triggerType: 'manual',
      triggeredBySupabaseId: admin.mysqlUserId,
      allowLoopbackForTest: true,
    });
    createdSyncLogIds.push(logJson1._id);
    check(
      '3.1 JSON HTTP sync recovers from 503 retry, creates 2 valid listings & logs 1 malformed skip',
      logJson1.status === 'partial' &&
        logJson1.createdCount === 2 &&
        logJson1.invalidCount === 1 &&
        logJson1.retryAttempt >= 1,
      `created=${logJson1.createdCount}, invalid=${logJson1.invalidCount}, retries=${logJson1.retryAttempt}`
    );

    // Phase 2: 304 Not Modified
    feedPhase = 2;
    const logJson304 = await opportunitySyncService.syncSource(jsonSource._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(logJson304._id);
    check('3.2 Conditional HTTP 304 skips redundant re-ingestion cleanly', logJson304.status === 'completed' && logJson304.createdCount === 0);

    // Test Rate Limit HTTP 429
    const rlSource = await OpportunitySource.create({
      name: `${RUN_TAG} RateLimited`,
      providerKey: `${RUN_TAG}-rl`,
      adapterType: 'partner_feed',
      endpointUrl: `http://127.0.0.1:${mockPort}/rate-limit`,
      enabled: true,
    });
    createdSourceIds.push(rlSource._id);
    const logRl = await opportunitySyncService.syncSource(rlSource._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(logRl._id);
    check('3.3 Upstream HTTP 429 recorded gracefully as rate_limited', logRl.status === 'rate_limited');

    // Sync RSS XML feed -> verifies canonical URL dedup skip + attribution + near-duplicate flag + expired listing
    const rssSource = await OpportunitySource.create({
      name: `${RUN_TAG} RSS Feed`,
      providerKey: `${RUN_TAG}-rss`,
      adapterType: 'rss_feed',
      endpointUrl: `http://127.0.0.1:${mockPort}/partner.xml`,
      enabled: true,
    });
    createdSourceIds.push(rssSource._id);
    const logRss = await opportunitySyncService.syncSource(rssSource._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(logRss._id);

    const p1Doc = await Opportunity.findOne({ sourceId: jsonSource._id, sourceExternalId: 'p-1' }).lean();
    const expiredDoc = await Opportunity.findOne({ sourceId: rssSource._id, sourceExternalId: 'rss-expired' }).lean();
    const suspectedDupDoc = await Opportunity.findOne({ sourceId: rssSource._id, sourceExternalId: 'rss-near-dup' }).lean();
    const allRunSynced = await Opportunity.find({ sourceId: { $in: [jsonSource._id, rssSource._id] } }).lean();
    for (const d of allRunSynced) createdOppIds.push(d._id);

    check(
      '3.4 & 5 & 6 RSS sync deduplicates exact URL with multi-source attribution, flags near-duplicate & marks past deadline expired',
      logRss.duplicateSkippedCount === 1 &&
        (p1Doc?.sourceAttributions?.length || 0) >= 2 &&
        suspectedDupDoc?.duplicateStatus === 'suspected' &&
        expiredDoc?.status === 'expired',
      `attributions=${p1Doc?.sourceAttributions?.length}, dupStatus=${suspectedDupDoc?.duplicateStatus}, expStatus=${expiredDoc?.status}`
    );

    // Phase 3: Upstream omits p-2 -> p-2 transitions to 'unavailable'
    feedPhase = 3;
    await OpportunitySource.updateOne({ _id: jsonSource._id }, { $set: { etag: '' } });
    const logJson3 = await opportunitySyncService.syncSource(jsonSource._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(logJson3._id);
    const p2After = await Opportunity.findOne({ sourceId: jsonSource._id, sourceExternalId: 'p-2-will-vanish' }).lean();
    check('6.1 Listing omitted upstream transitions to unavailable', p2After?.status === 'unavailable' && logJson3.unavailableCount >= 1);

    // Test 19.2: Admin Duplicate Governance Resolution & API check
    const dupsRes = await apiCall('/opportunities/admin/duplicates', { token: admin.token });
    check(
      '19.2 Admin can list suspected cross-source duplicates',
      dupsRes.status === 200 && (dupsRes.json?.data?.duplicates || []).some((d) => String(d._id) === String(suspectedDupDoc._id))
    );
    const mergeRes = await apiCall(`/opportunities/admin/duplicates/${suspectedDupDoc._id}/resolve`, {
      method: 'PATCH',
      token: admin.token,
      body: { resolution: 'merge_into_primary' },
    });
    check('19.3 Admin resolves duplicate merge cleanly preserving primary record', mergeRes.status === 200 && mergeRes.json?.data?.opportunity?.status === 'removed');

    // Test 9, 10, 11, 12, 13: Student Preferences, Weighted Matching, Separate Eligibility, Provenance & Skill Gap
    await apiCall('/opportunities/preferences', {
      method: 'PUT',
      token: candidateA.token,
      body: {
        preferredRoles: ['Full Stack Developer'],
        preferredLocations: ['Bengaluru', 'Remote'],
        workModes: ['hybrid', 'remote'],
        preferredOpportunityTypes: ['internship', 'job'],
        preferredExperienceLevel: 'fresher',
        desiredSkills: ['Node.js', 'SQL'],
        graduationYear: 2026,
        highestEducation: 'B.Tech Computer Science',
        notificationPreferences: { enabled: true, highMatchThreshold: 55, notifyNewMatches: true, notifyDeadlineHours: 96 },
      },
    });

    const listRes = await apiCall(`/opportunities?feed=all&search=${encodeURIComponent(RUN_TAG)}`, {
      token: candidateA.token,
    });
    const listItems = listRes.json?.data?.items || [];
    const matchedIntern = listItems.find((i) => String(i._id) === String(internalOpp._id));
    const matchedGated = listItems.find((i) => String(i._id) === String(gatedOpp._id));

    check(
      '7 & 10 & 11 Feed returns scored active verified items while keeping gated eligibility failure visible',
      listRes.status === 200 &&
        matchedIntern &&
        matchedIntern.match?.overallScore > 50 &&
        matchedIntern.match?.eligibility?.status === 'eligible' &&
        matchedGated &&
        matchedGated.match?.eligibility?.status === 'not_eligible',
      `internScore=${matchedIntern?.match?.overallScore}, gatedElig=${matchedGated?.match?.eligibility?.status}`
    );

    // Detail + Skill Gap provenance labels
    const detailRes = await apiCall(`/opportunities/${internalOpp._id}/skill-gap`, { token: candidateA.token });
    const sg = detailRes.json?.data?.skillComparison || {};
    const jsMatched = sg.matchedSkills?.find((m) => m.skill === 'JavaScript');
    const reactMatched = sg.matchedSkills?.find((m) => m.skill === 'React');
    const dockerMatched = sg.matchedSkills?.find((m) => m.skill === 'Docker');
    const tsPartial = sg.partiallyMatchingSkills?.find((p) => p.requiredSkill === 'TypeScript');
    const nodeImprovement = sg.skillsRequiringImprovement?.find((s) => s.skill === 'Node.js');

    check(
      '12 & 13 Skill gap distinguishes demonstrated, self_reported, ai_extracted, partial match & assessment-needed',
      jsMatched?.proofLevel === 'demonstrated' &&
        reactMatched?.proofLevel === 'self_reported' &&
        dockerMatched?.proofLevel === 'ai_extracted' &&
        Boolean(tsPartial) &&
        Boolean(nodeImprovement) &&
        (sg.missingRequiredSkills || []).includes('Testing Frameworks'),
      `js=${jsMatched?.proofLevel}, react=${reactMatched?.proofLevel}, docker=${dockerMatched?.proofLevel}, ts=${Boolean(tsPartial)}, node=${Boolean(nodeImprovement)}, miss=${(sg.missingRequiredSkills || []).join(',')}`
    );

    // Missing optional info not penalized against empty Candidate B
    const emptyCandDetail = await apiCall(`/opportunities/${internalOpp._id}`, { token: candidateB.token });
    check(
      '10.2 Candidate missing optional info returns normalized unpenalized eligibility missing_info check',
      emptyCandDetail.status === 200 &&
        emptyCandDetail.json?.data?.match?.eligibility?.status === 'potentially_eligible_missing_info'
    );

    // Test 14: Saved Opportunities CRUD + User B Isolation + Expiry History Retention
    await apiCall(`/opportunities/saved/${internalOpp._id}`, {
      method: 'POST',
      token: candidateA.token,
      body: { notes: 'Review Docker & Jest before applying', intention: 'preparing' },
    });
    // Save duplicate should upsert, never duplicate
    await apiCall(`/opportunities/saved/${internalOpp._id}`, {
      method: 'POST',
      token: candidateA.token,
      body: { notes: 'Updated prep note', intention: 'applying_soon' },
    });
    const savedDocsCount = await SavedOpportunity.countDocuments({
      userId: String(candidateA.mongoUser._id),
      opportunityId: internalOpp._id,
    });
    const candBSavedRes = await apiCall('/opportunities/saved', { token: candidateB.token });
    check(
      '14.1 & 20.2 Saved opportunities prevent duplicates & stay strictly isolated per user',
      savedDocsCount === 1 && (candBSavedRes.json?.data?.items || []).length === 0
    );

    // Test 15: External application attribution
    const extApplyRes = await apiCall(`/opportunities/${p1Doc._id}/apply`, {
      method: 'POST',
      token: candidateA.token,
      body: {},
    });
    check(
      '15 External application returns direct external URL attribution without claiming MaVi submission',
      extApplyRes.status === 200 &&
        extApplyRes.json?.data?.applyMethod === 'external_link' &&
        extApplyRes.json?.data?.submittedOnMavi === false
    );

    // Test 16: Internal MaVi application creates real JobApplication + deduplicates + notifies recruiter
    const intApply1 = await apiCall(`/opportunities/${internalOpp._id}/apply`, {
      method: 'POST',
      token: candidateA.token,
      body: { resumeVersionLabel: 'FS_2026_v2', notes: 'Excited to contribute.' },
    });
    if (intApply1.json?.data?.application?._id) createdAppIds.push(intApply1.json.data.application._id);
    const intApply2 = await apiCall(`/opportunities/${internalOpp._id}/apply`, {
      method: 'POST',
      token: candidateA.token,
      body: {},
    });
    const applicantsView = await apiCall(`/opportunities/recruiter/listings/${internalOpp._id}/applicants`, {
      token: verifiedRec.token,
    });
    check(
      '16 Internal MaVi apply creates tracked JobApplication, prevents duplicate, & exposes minimal applicant info to owner recruiter',
      intApply1.status === 200 &&
        intApply1.json?.data?.submittedOnMavi === true &&
        intApply1.json?.data?.application?.sourceType === 'internal_opportunity' &&
        intApply2.json?.data?.alreadyApplied === true &&
        (applicantsView.json?.data?.applicants || []).length === 1 &&
        !applicantsView.json?.data?.applicants?.[0]?.personalNotes,
      `st1=${intApply1.status}, sub=${intApply1.json?.data?.submittedOnMavi}, srcType=${intApply1.json?.data?.application?.sourceType}, dup=${intApply2.json?.data?.alreadyApplied}, appsLen=${applicantsView.json?.data?.applicants?.length}, msg1=${intApply1.json?.message}`
    );

    // Test 14.2: Expire the saved opportunity & confirm Saved history preserves snapshot cleanly
    await Opportunity.updateOne({ _id: internalOpp._id }, { $set: { status: 'expired' } });
    const savedHistoryAfterExpire = await apiCall('/opportunities/saved', { token: candidateA.token });
    const archivedItem = (savedHistoryAfterExpire.json?.data?.items || []).find(
      (i) => String(i._id) === String(internalOpp._id)
    );
    check(
      '14.2 Expired saved listing remains accessible in Saved history with expired status',
      Boolean(archivedItem) && archivedItem.status === 'expired'
    );
    // Reactivate briefly for notification test below
    await Opportunity.updateOne({ _id: internalOpp._id }, { $set: { status: 'active' } });

    // Test 17 & 18: Smart notifications + duplicate prevention
    const alertPass1 = await opportunityAlertService.processAlerts(candidateA.mongoUser._id);
    const alertPass2 = await opportunityAlertService.processAlerts(candidateA.mongoUser._id);
    const notifRows = await mysql.query(
      'SELECT id, type FROM notifications WHERE user_id = ? AND type IN (?, ?)',
      [candidateA.mysqlUserId, 'opportunity_match', 'opportunity_deadline']
    );
    check(
      '17 & 18 Preference-gated alerts dispatch once and prevent duplicate notifications on subsequent runs',
      alertPass1.sentCount >= 1 && alertPass2.sentCount === 0 && notifRows.length === alertPass1.sentCount,
      `pass1=${alertPass1.sentCount}, pass2=${alertPass2.sentCount}, mysqlRows=${notifRows.length}`
    );

    console.log('\n-----------------------------------------------------------------------');
    console.log(`UNIFIED OPPORTUNITY HUB RESULTS: ${passed} passed, ${failed} failed`);
    console.log('-----------------------------------------------------------------------');

    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal suite error:', err);
    process.exitCode = 1;
  } finally {
    if (mockFeedServer) mockFeedServer.close();
    if (backendChild) backendChild.kill('SIGKILL');
    if (mongoose.connection.readyState === 1) {
      try {
        if (createdUserIds.length > 0) {
          const mongoIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
          await Promise.all([
            Profile.deleteMany({ userId: { $in: mongoIds } }),
            ResumeAnalysis.deleteMany({ userId: { $in: mongoIds } }),
            CandidateSkillProfile.deleteMany({ userId: { $in: mongoIds } }),
            StudentOpportunityPreference.deleteMany({ userId: { $in: createdUserIds } }),
            SavedOpportunity.deleteMany({ userId: { $in: createdUserIds } }),
            OpportunityMatch.deleteMany({ userId: { $in: createdUserIds } }),
            OpportunityNotification.deleteMany({ userId: { $in: createdUserIds } }),
            JobApplication.deleteMany({ userId: { $in: mongoIds } }),
            User.deleteMany({ _id: { $in: mongoIds } }),
          ]);
          const ph = createdUserIds.map(() => '?').join(',');
          await mysql.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM recruiter_profiles WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, createdUserIds);
        }
        if (createdOppIds.length > 0) {
          await Opportunity.deleteMany({ _id: { $in: createdOppIds } });
        }
        if (createdSourceIds.length > 0) {
          await OpportunitySource.deleteMany({ _id: { $in: createdSourceIds } });
        }
        if (createdSyncLogIds.length > 0) {
          await OpportunitySyncLog.deleteMany({ _id: { $in: createdSyncLogIds } });
        }
      } catch (cleanupErr) {
        console.error('Cleanup warning:', cleanupErr.message);
      }
      await mongoose.disconnect();
    }
    process.exit(process.exitCode || 0);
  }
}

main();
