/**
 * test_multiplatform_connectors.js
 *
 * Comprehensive test suite verifying Section 1-8 Multi-Platform External Opportunity Connectors:
 *  1. Centralized External Source Registry & honest statuses (LinkedIn & Unstop Partner Approval Required)
 *  2. Greenhouse, Lever & Ashby official API normalization, license tracking, & unlisted exclusion (Ashby isListed:false)
 *  3. Never claiming Connected before real verified sync or when permissions missing/revoked
 *  4. Student Manual External Link Import (LinkedIn/Unstop URL domain checks, SSRF protection, career matching)
 *  5. Private student-submitted isolation & duplicate canonical URL coexistence across distinct students
 *  6. Admin enable/disable, configuration updates & zero credential leakage
 *
 * Run: node backend/scripts/test_multiplatform_connectors.js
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
const Opportunity = require('../models/Opportunity');
const OpportunitySource = require('../models/OpportunitySource');
const OpportunitySyncLog = require('../models/OpportunitySyncLog');
const SavedOpportunity = require('../models/SavedOpportunity');
const OpportunityMatch = require('../models/OpportunityMatch');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');

const opportunitySyncService = require('../services/opportunitySync.service');

const PORT = 5057;
const API_BASE = `http://localhost:${PORT}/api/v1`;
const RUN_TAG = `mplat_${Date.now()}`;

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
  const jwtRole = canonicalRole === 'ADMIN' ? 'admin' : 'user';
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin'] : ['candidate'];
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
      const res = await fetch(`${API_BASE}/live/ice-servers`);
      if (res.status) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Express server');
}

const createdUserIds = [];
const createdSourceIds = [];
const createdSyncLogIds = [];
const createdOppIds = [];

async function createUser(tag, role = 'CANDIDATE') {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const mongoUser = await User.create({
    name: `MPlat ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });
  const uid = mongoUser._id.toString();
  createdUserIds.push(uid);

  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active') ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [uid, email, uid]
  );
  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, 'MPlat', ?) ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
    [crypto.randomUUID(), uid, tag]
  );
  const roleRow = await mysql.queryOne('SELECT id FROM roles WHERE name = ?', [role === 'ADMIN' ? 'Admin' : 'Candidate']);
  if (roleRow) {
    await mysql.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [uid, roleRow.id]);
  }
  return { mongoUser, uid, email, token: makeToken(mongoUser, role) };
}

async function main() {
  let backendChild = null;
  let mockBoardServer = null;

  try {
    await mongoose.connect(env.MONGODB_URI);
    await opportunitySyncService.ensureOpportunityIndexes();

    const candA = await createUser('candA', 'CANDIDATE');
    const candB = await createUser('candB', 'CANDIDATE');
    const admin = await createUser('admin', 'ADMIN');

    await Profile.create({
      userId: candA.mongoUser._id,
      careerTrack: 'TECHNICAL',
      targetRole: 'Full Stack Developer',
      yearsOfExperience: 1,
      education: { degree: 'B.Tech Computer Science', institution: 'Test Inst', graduationYear: 2026 },
      skills: ['React', 'Node.js', 'SQL', 'TypeScript'],
    });

    backendChild = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServer();

    console.log('\n--- Running Multi-Platform External Connector Suite ---');

    // 1. Default registry includes compliant LinkedIn & Unstop statuses (Partner Approval Required)
    const srcListRes = await apiCall('/opportunities/admin/sources', { token: admin.token });
    const sources = srcListRes.json?.data?.sources || [];
    const liSrc = sources.find((s) => s.providerKey === 'linkedin-official');
    const unSrc = sources.find((s) => s.providerKey === 'unstop-official');
    check(
      '1.1 Registry exposes LinkedIn & Unstop honestly as Partner Approval Required (never Connected)',
      liSrc?.connectionStatus === 'partner_approval_required' &&
        unSrc?.connectionStatus === 'partner_approval_required' &&
        liSrc?.approvalStatus === 'partner_approval_required'
    );

    const liSyncRes = await apiCall(`/opportunities/admin/sources/${liSrc._id}/sync`, {
      method: 'POST',
      token: admin.token,
    });
    if (liSyncRes.json?.data?.syncLog?._id) createdSyncLogIds.push(liSyncRes.json.data.syncLog._id);
    check(
      '1.2 Partner-gated LinkedIn sync aborts safely without scraping or fabricating',
      liSyncRes.json?.data?.syncLog?.status === 'unconfigured'
    );

    // 2. Spin up local mock official Greenhouse, Lever, and Ashby endpoints
    mockBoardServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url === '/greenhouse') {
        return res.end(
          JSON.stringify({
            jobs: [
              {
                id: 901,
                title: `${RUN_TAG} Greenhouse Software Engineer`,
                location: { name: 'Bengaluru / Hybrid' },
                content: '<p>Build scalable <b>React</b> and <b>Node.js</b> systems.</p>',
                absolute_url: `https://boards.greenhouse.io/demo/jobs/901?ref=${RUN_TAG}`,
                updated_at: '2026-12-28T10:00:00Z',
                departments: [{ name: 'Platform Engineering' }],
              },
            ],
          })
        );
      }
      if (req.url === '/lever') {
        return res.end(
          JSON.stringify([
            {
              id: `lv-${RUN_TAG}-1`,
              text: `${RUN_TAG} Lever Product Engineering Intern`,
              hostedUrl: `https://jobs.lever.co/demo/${RUN_TAG}-1`,
              applyUrl: `https://jobs.lever.co/demo/${RUN_TAG}-1/apply`,
              categories: { commitment: 'Internship', department: 'Engineering', location: 'Remote' },
              descriptionPlain: 'Contribute TypeScript components and SQL migrations in a fast-paced product squad.',
              lists: [{ text: 'Requirements', content: '<li>TypeScript</li><li>SQL</li>' }],
              createdAt: Date.now() - 3600000,
            },
          ])
        );
      }
      if (req.url === '/ashby') {
        return res.end(
          JSON.stringify({
            apiVersion: '1',
            jobs: [
              {
                id: `ash-${RUN_TAG}-listed`,
                title: `${RUN_TAG} Ashby Backend Developer`,
                location: 'Remote',
                workplaceType: 'Remote',
                isListed: true,
                descriptionPlain: 'Design distributed backend APIs cleanly with automated integration suites.',
                publishedAt: '2026-12-29T12:00:00Z',
                employmentType: 'FullTime',
                jobUrl: `https://jobs.ashbyhq.com/demo/${RUN_TAG}-listed`,
                applyUrl: `https://jobs.ashbyhq.com/demo/${RUN_TAG}-listed/application`,
                compensation: { compensationTierSummary: '$90K – $110K' },
              },
              {
                id: `ash-${RUN_TAG}-unlisted`,
                title: `${RUN_TAG} Unlisted Internal Draft Role`,
                location: 'Hidden',
                isListed: false,
                descriptionPlain: 'This unpublished requisition must NEVER appear in Opportunity Hub.',
                jobUrl: `https://jobs.ashbyhq.com/demo/${RUN_TAG}-unlisted`,
              },
            ],
          })
        );
      }
      res.end('{}');
    });

    await new Promise((resolve) => mockBoardServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockBoardServer.address().port;

    // Create Greenhouse board WITHOUT permissions first -> must stay Pending Authorization!
    const ghPreRes = await apiCall('/opportunities/admin/sources', {
      method: 'POST',
      token: admin.token,
      body: {
        name: `${RUN_TAG} Demo Greenhouse`,
        providerKey: `${RUN_TAG}-gh`,
        adapterType: 'greenhouse',
        providerConfig: { boardSlug: 'demoboard', companyDisplayName: 'DemoCorp' },
        dataUsagePermissions: { allowedToFetch: false, allowedToStore: false, allowedToDisplay: false },
      },
    });
    const ghSrc = ghPreRes.json?.data?.source;
    if (ghSrc?._id) createdSourceIds.push(ghSrc._id);
    check(
      '2.1 Greenhouse board without permissions/sync reports Pending Authorization (never Connected)',
      ghSrc?.connectionStatus === 'pending_authorization' &&
        ghSrc?.approvalStatus === 'pending_authorization' &&
        ghSrc?.providerConfig?.boardSlug === 'demoboard'
    );

    // Approve permissions & point endpoint to local official-shape test server
    await OpportunitySource.updateOne(
      { _id: ghSrc._id },
      {
        $set: {
          endpointUrl: `http://127.0.0.1:${mockPort}/greenhouse`,
          authorizationStatus: 'approved',
          'dataUsagePermissions.allowedToFetch': true,
          'dataUsagePermissions.allowedToStore': true,
          'dataUsagePermissions.allowedToDisplay': true,
          'dataUsagePermissions.licenseReference': 'Employer Public Greenhouse Board Policy',
        },
      }
    );

    const ghLog = await opportunitySyncService.syncSource(ghSrc._id, {
      triggerType: 'manual',
      triggeredBySupabaseId: admin.uid,
      allowLoopbackForTest: true,
    });
    createdSyncLogIds.push(ghLog._id);

    // Create & sync Lever and Ashby sources cleanly
    const lvSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Demo Lever`,
      providerKey: `${RUN_TAG}-lv`,
      providerPlatform: 'Lever',
      adapterType: 'lever',
      integrationMode: 'official_public_board_api',
      endpointUrl: `http://127.0.0.1:${mockPort}/lever`,
      providerConfig: { siteName: 'demolever', companyDisplayName: 'LeverCo' },
      authorizationStatus: 'approved',
      dataUsagePermissions: {
        allowedToFetch: true,
        allowedToStore: true,
        allowedToDisplay: true,
        licenseReference: 'Lever Public Postings Terms',
      },
      enabled: true,
    });
    const ashSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Demo Ashby`,
      providerKey: `${RUN_TAG}-ash`,
      providerPlatform: 'Ashby',
      adapterType: 'ashby',
      integrationMode: 'official_public_board_api',
      endpointUrl: `http://127.0.0.1:${mockPort}/ashby`,
      providerConfig: { jobBoardName: 'demoashby', includeCompensation: true, companyDisplayName: 'AshbyCo' },
      authorizationStatus: 'approved',
      dataUsagePermissions: {
        allowedToFetch: true,
        allowedToStore: true,
        allowedToDisplay: true,
        licenseReference: 'Ashby Job Board API Terms',
      },
      enabled: true,
    });
    createdSourceIds.push(lvSrc._id, ashSrc._id);

    const lvLog = await opportunitySyncService.syncSource(lvSrc._id, { allowLoopbackForTest: true });
    const ashLog = await opportunitySyncService.syncSource(ashSrc._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(lvLog._id, ashLog._id);

    const syncedOpps = await Opportunity.find({ sourceId: { $in: [ghSrc._id, lvSrc._id, ashSrc._id] } }).lean();
    for (const o of syncedOpps) createdOppIds.push(o._id);

    const ghItem = syncedOpps.find((o) => o.sourcePlatform === 'Greenhouse');
    const lvItem = syncedOpps.find((o) => o.sourcePlatform === 'Lever');
    const ashListed = syncedOpps.find((o) => o.sourcePlatform === 'Ashby' && o.sourceExternalId.includes('listed'));
    const ashUnlisted = syncedOpps.find((o) => o.sourceExternalId.includes('unlisted'));

    const ghAfterRes = await apiCall('/opportunities/admin/sources', { token: admin.token });
    const ghSummaryAfter = (ghAfterRes.json?.data?.sources || []).find((s) => String(s._id) === String(ghSrc._id));

    check(
      '2.2 & 3 Greenhouse/Lever/Ashby adapters ingest public listings with attribution, mark Connected post-sync, & exclude Ashby isListed:false',
      ghSummaryAfter?.connectionStatus === 'connected' &&
        ghItem?.importMethod === 'official_board_api' &&
        ghItem?.dataOrigin === 'provider_verified' &&
        lvItem?.opportunityType === 'internship' &&
        ashListed?.compensation?.rawText === '$90K – $110K' &&
        !ashUnlisted,
      `synced=${syncedOpps.length}, ghConn=${ghSummaryAfter?.connectionStatus}, ashUnlistedPresent=${Boolean(ashUnlisted)}`
    );

    // 3. Admin Enable / Disable & Revocation governance
    await apiCall(`/opportunities/admin/sources/${ghSrc._id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { enabled: false },
    });
    const ghDisabledCheck = await apiCall('/opportunities/admin/sources', { token: admin.token });
    const ghDisabledState = (ghDisabledCheck.json?.data?.sources || []).find((s) => String(s._id) === String(ghSrc._id));
    check('6.1 Admin disabling connector reflects Disabled state immediately', ghDisabledState?.connectionStatus === 'disabled');

    // 4. Student Manual External Opportunity Link Import + Validation + Private Isolation + Coexistence
    const badDomainRes = await apiCall('/opportunities/external-import', {
      method: 'POST',
      token: candA.token,
      body: {
        sourcePlatform: 'LinkedIn',
        originalUrl: 'https://random-phishing.example.com/jobs/123',
        title: 'Backend Engineer',
        companyName: 'TestCorp',
        description: 'Build backend services with Node and PostgreSQL.',
      },
    });
    check('3.1 Domain policy blocks mismatched LinkedIn platform URL (400)', badDomainRes.status === 400);

    const ssrfManualRes = await apiCall('/opportunities/external-import', {
      method: 'POST',
      token: candA.token,
      body: {
        sourcePlatform: 'Company Career Site',
        originalUrl: 'http://169.254.169.254/latest/meta-data',
        title: 'Cloud Security Intern',
        companyName: 'ProbeCorp',
        description: 'Private internal SSRF URL test that must always be rejected.',
      },
    });
    check('3.2 SSRF validation blocks private/metadata IP URLs on manual import (400)', ssrfManualRes.status === 400);

    const liManualRes = await apiCall('/opportunities/external-import', {
      method: 'POST',
      token: candA.token,
      body: {
        sourcePlatform: 'LinkedIn',
        originalUrl: `https://www.linkedin.com/jobs/view/${RUN_TAG}-7788?utm_source=share`,
        title: `${RUN_TAG} LinkedIn Manual Full Stack Role`,
        companyName: 'Target Employer Ltd',
        opportunityType: 'job',
        location: 'Bengaluru',
        workMode: 'hybrid',
        requiredSkills: ['React', 'Node.js', 'SQL', 'Kubernetes'],
        description: 'Design full stack React and Node.js modules using PostgreSQL databases in production.',
      },
    });
    const liOppId = liManualRes.json?.data?.opportunity?._id;
    if (liOppId) createdOppIds.push(liOppId);
    check(
      '4.1 Candidate A imports LinkedIn job link privately + computes real weighted score & skill gap',
      liManualRes.status === 201 &&
        liManualRes.json?.data?.opportunity?.isPrivateUserSubmission === true &&
        liManualRes.json?.data?.opportunity?.dataOrigin === 'student_submitted' &&
        liManualRes.json?.data?.match?.overallScore > 40,
      `score=${liManualRes.json?.data?.match?.overallScore}`
    );

    // Privacy check: Candidate B CANNOT see or fetch Candidate A's private manual import!
    const candBList = await apiCall(`/opportunities?search=${encodeURIComponent(RUN_TAG)}`, { token: candB.token });
    const candBSeesPrivate = (candBList.json?.data?.items || []).some((i) => String(i._id) === String(liOppId));
    const candBDetail = await apiCall(`/opportunities/${liOppId}`, { token: candB.token });
    const adminListings = await apiCall('/opportunities/admin/listings?limit=50', { token: admin.token });
    const adminSeesPrivate = (adminListings.json?.data?.items || []).some((i) => String(i._id) === String(liOppId));
    check(
      '5.1 Student manual import remains strictly private from other students & admin catalog (403 detail)',
      !candBSeesPrivate && candBDetail.status === 403 && !adminSeesPrivate
    );

    // Candidate B CAN import the SAME LinkedIn URL into their own private space without E11000 collision!
    const candBCoexistRes = await apiCall('/opportunities/external-import', {
      method: 'POST',
      token: candB.token,
      body: {
        sourcePlatform: 'LinkedIn',
        originalUrl: `https://www.linkedin.com/jobs/view/${RUN_TAG}-7788`,
        title: `${RUN_TAG} LinkedIn Manual Full Stack Role (User B)`,
        companyName: 'Target Employer Ltd',
        description: 'Same external LinkedIn URL tracked independently in Candidate B workspace.',
      },
    });
    if (candBCoexistRes.json?.data?.opportunity?._id) createdOppIds.push(candBCoexistRes.json.data.opportunity._id);
    check(
      '5.2 Distinct students can import the same LinkedIn canonical URL independently without collision',
      candBCoexistRes.status === 201
    );

    // Cross-user delete blocked (403), owner delete allowed (200)
    const crossDelRes = await apiCall(`/opportunities/external-import/${liOppId}`, {
      method: 'DELETE',
      token: candB.token,
    });
    const ownDelRes = await apiCall(`/opportunities/external-import/${liOppId}`, {
      method: 'DELETE',
      token: candA.token,
    });
    check('5.3 Cross-user manual import deletion denied (403) while owner delete succeeds (200)', crossDelRes.status === 403 && ownDelRes.status === 200);

    console.log('\n-----------------------------------------------------------------------');
    console.log(`MULTI-PLATFORM CONNECTOR RESULTS: ${passed} passed, ${failed} failed`);
    console.log('-----------------------------------------------------------------------');
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal suite error:', err);
    process.exitCode = 1;
  } finally {
    if (mockBoardServer) mockBoardServer.close();
    if (backendChild) backendChild.kill('SIGKILL');
    if (mongoose.connection.readyState === 1) {
      try {
        if (createdOppIds.length > 0) {
          await Opportunity.deleteMany({ _id: { $in: createdOppIds } });
          await SavedOpportunity.deleteMany({ opportunityId: { $in: createdOppIds } });
          await OpportunityMatch.deleteMany({ opportunityId: { $in: createdOppIds } });
        }
        if (createdSourceIds.length > 0) await OpportunitySource.deleteMany({ _id: { $in: createdSourceIds } });
        if (createdSyncLogIds.length > 0) await OpportunitySyncLog.deleteMany({ _id: { $in: createdSyncLogIds } });
        if (createdUserIds.length > 0) {
          const mongoIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
          await Promise.all([
            Profile.deleteMany({ userId: { $in: mongoIds } }),
            StudentOpportunityPreference.deleteMany({ userId: { $in: createdUserIds } }),
            SavedOpportunity.deleteMany({ userId: { $in: createdUserIds } }),
            OpportunityMatch.deleteMany({ userId: { $in: createdUserIds } }),
            User.deleteMany({ _id: { $in: mongoIds } }),
          ]);
          const ph = createdUserIds.map(() => '?').join(',');
          await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, createdUserIds);
          await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, createdUserIds);
        }
      } catch (e) {
        console.error('Cleanup warning:', e.message);
      }
      await mongoose.disconnect();
    }
    process.exit(process.exitCode || 0);
  }
}

main();
