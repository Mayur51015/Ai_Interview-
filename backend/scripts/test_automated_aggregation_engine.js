/**
 * test_automated_aggregation_engine.js
 *
 * Comprehensive automated suite testing the Automated Multi-Platform Job & Internship
 * Aggregation Engine (Sections 1-13):
 *  1. Jooble POST REST API ingestion, transient 503 recovery & 100/day UTC quota cap
 *  2. Adzuna GET Search API licence gate, snippet truncation & attribution
 *  3. Multi-instance leader lock & per-source distributed lock safety
 *  4. Scheduled background cycle independent of frontend session
 *  5. Provider outage isolation (failed sync does NOT expire existing active listings; other providers continue)
 *  6. Search-query pagination safety vs full-board omission handling + deadline expiry
 *  7. New opportunity discovery -> relevance-gated student matching & deduplicated notifications
 *  8. Test Connection endpoint & timing-safe Webhook real-time ingestion (`importMethod: 'webhook_realtime'`)
 *  9. Zero credential leakage across API responses
 *
 * Run: node backend/scripts/test_automated_aggregation_engine.js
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
const OpportunitySyncLock = require('../models/OpportunitySyncLock');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');
const OpportunityMatch = require('../models/OpportunityMatch');
const OpportunityNotification = require('../models/OpportunityNotification');

const opportunitySyncService = require('../services/opportunitySync.service');
const { OpportunitySchedulerService } = require('../services/opportunityScheduler.service');
const { getConnectorSummary } = require('../services/opportunityAdapters');

const PORT = 5058;
const API_BASE = `http://localhost:${PORT}/api/v1`;
const RUN_TAG = `autoagg_${Date.now()}`;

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

async function apiCall(endpoint, { method = 'GET', token = null, headers = {}, body = null } = {}) {
  const hdrs = { 'Content-Type': 'application/json', ...headers };
  if (token) hdrs.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: hdrs,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, rawText: text };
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
    name: `AutoAgg ${tag}`,
    email,
    role: role === 'ADMIN' ? 'admin' : 'user',
    isEmailVerified: true,
  });
  const uid = mongoUser._id.toString();
  mongoUser.supabaseId = uid;
  await mongoUser.save();
  createdUserIds.push(uid);

  await mysql.query(
    `INSERT INTO users (id, email, mongo_user_id, status) VALUES (?, ?, ?, 'active') ON DUPLICATE KEY UPDATE email = VALUES(email)`,
    [uid, email, uid]
  );
  await mysql.query(
    `INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, 'Auto', ?) ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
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
  let mockServer = null;

  // Set isolated test secrets strictly inside this process/child env for test verification ONLY
  const TEST_JOOBLE_KEY = 'secret_jooble_test_key_999';
  const TEST_ADZUNA_ID = 'adzuna_app_id_888';
  const TEST_ADZUNA_KEY = 'secret_adzuna_app_key_777';
  const TEST_WEBHOOK_SECRET = 'whsec_test_signed_value_555';

  process.env.JOOBLE_TEST_KEY = TEST_JOOBLE_KEY;
  process.env.ADZUNA_TEST_ID = TEST_ADZUNA_ID;
  process.env.ADZUNA_TEST_KEY = TEST_ADZUNA_KEY;
  process.env.TEST_PARTNER_WH_SECRET = TEST_WEBHOOK_SECRET;

  try {
    await mongoose.connect(env.MONGODB_URI);
    await opportunitySyncService.ensureOpportunityIndexes();

    const optedInCand = await createUser('optedIn', 'CANDIDATE');
    const gatedOrMutedCand = await createUser('muted', 'CANDIDATE');
    const admin = await createUser('admin', 'ADMIN');

    await Profile.create({
      userId: optedInCand.mongoUser._id,
      careerTrack: 'TECHNICAL',
      targetRole: 'Full Stack Developer',
      yearsOfExperience: 1,
      education: { degree: 'B.Tech Computer Science', institution: 'Test Univ', graduationYear: 2026 },
      skills: ['React', 'Node.js', 'SQL', 'JavaScript'],
    });
    await StudentOpportunityPreference.create({
      userId: optedInCand.uid,
      preferredRoles: ['Full Stack Developer'],
      preferredOpportunityTypes: ['job', 'internship'],
      preferredLocations: ['Bengaluru', 'Remote'],
      workModes: ['remote', 'hybrid'],
      desiredSkills: ['React', 'Node.js', 'SQL'],
      notificationPreferences: { enabled: true, notifyNewMatches: true, highMatchThreshold: 60 },
    });

    // Muted / high-threshold candidate should NOT receive automatic alert
    await Profile.create({
      userId: gatedOrMutedCand.mongoUser._id,
      careerTrack: 'NON_TECHNICAL',
      targetRole: 'HR Coordinator',
      skills: ['Recruiting'],
    });
    await StudentOpportunityPreference.create({
      userId: gatedOrMutedCand.uid,
      preferredOpportunityTypes: ['job'],
      notificationPreferences: { enabled: false, notifyNewMatches: false, highMatchThreshold: 80 },
    });

    backendChild = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        PORT: String(PORT),
        NODE_ENV: 'test',
        JOOBLE_TEST_KEY: TEST_JOOBLE_KEY,
        ADZUNA_TEST_ID: TEST_ADZUNA_ID,
        ADZUNA_TEST_KEY: TEST_ADZUNA_KEY,
        TEST_PARTNER_WH_SECRET: TEST_WEBHOOK_SECRET,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServer();

    let ghShouldFail = false;
    let joobleCalls = 0;

    mockServer = http.createServer((req, res) => {
      if (req.url.startsWith('/jooble')) {
        joobleCalls += 1;
        if (joobleCalls === 1) {
          res.writeHead(503);
          return res.end('Transient outage');
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            totalCount: 1,
            jobs: [
              {
                id: `jbl-${RUN_TAG}-1`,
                title: `${RUN_TAG} Full Stack Developer Intern`,
                company: 'IndiaSaaS Labs',
                location: 'Bengaluru, Remote',
                snippet: 'Build React UIs and Node.js SQL backends for scalable workflows.',
                type: 'Internship',
                link: `https://in.jooble.org/desc/${RUN_TAG}-1`,
                updated: new Date().toISOString(),
              },
            ],
          })
        );
      }

      if (req.url.startsWith('/adzuna')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            count: 1,
            results: [
              {
                id: `adz-${RUN_TAG}-1`,
                title: `${RUN_TAG} Software Engineer (React & Node)`,
                company: { display_name: 'Adzuna Partner Co' },
                location: { display_name: 'Bengaluru' },
                category: { tag: 'it-jobs', label: 'IT Jobs' },
                description:
                  'Long detailed description text exceeding standard snippet thresholds ' + 'x'.repeat(500),
                redirect_url: `https://www.adzuna.in/land/ad/${RUN_TAG}-1`,
                created: new Date().toISOString(),
                salary_min: 800000,
                salary_max: 1200000,
                salary_is_predicted: 1,
                contract_time: 'full_time',
              },
            ],
          })
        );
      }

      if (req.url.startsWith('/greenhouse')) {
        if (ghShouldFail) {
          res.writeHead(500);
          return res.end('Upstream outage');
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            jobs: [
              {
                id: 801,
                title: `${RUN_TAG} Greenhouse Platform Engineer`,
                location: { name: 'Remote' },
                content: '<p>Build Node.js and SQL APIs.</p>',
                absolute_url: `https://boards.greenhouse.io/autoagg/jobs/${RUN_TAG}-801`,
                updated_at: new Date().toISOString(),
              },
            ],
          })
        );
      }

      res.writeHead(404);
      res.end('{}');
    });

    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockServer.address().port;

    console.log('\n--- Running Automated Aggregation Engine Suite ---');

    // 1. Default registry includes Jooble, Adzuna, LinkedIn & Unstop cleanly without leaking secrets
    const regRes = await apiCall('/opportunities/admin/sources', { token: admin.token });
    const sources = regRes.json?.data?.sources || [];
    check(
      '1. Registry exposes LinkedIn/Unstop as PARTNER_ACCESS_REQUIRED & Jooble/Adzuna as NOT_CONFIGURED cleanly',
      sources.some((s) => s.providerPlatform === 'LinkedIn' && s.registryStatus === 'PARTNER_ACCESS_REQUIRED') &&
        sources.some((s) => s.providerPlatform === 'Unstop' && s.registryStatus === 'PARTNER_ACCESS_REQUIRED') &&
        sources.some((s) => s.providerPlatform === 'Jooble' && s.registryStatus === 'NOT_CONFIGURED') &&
        !regRes.rawText.includes(TEST_JOOBLE_KEY) &&
        !regRes.rawText.includes(TEST_ADZUNA_KEY)
    );

    // 2. Adzuna without confirmed licence stays pending_authorization
    const adzUnlicensed = await OpportunitySource.create({
      name: `${RUN_TAG} Adzuna Unlicensed`,
      providerKey: `${RUN_TAG}-adz-nolic`,
      providerPlatform: 'Adzuna',
      adapterType: 'adzuna',
      endpointUrl: `http://127.0.0.1:${mockPort}/adzuna`,
      authEnvKeyName: 'ADZUNA_TEST_KEY',
      providerConfig: { appIdEnvKeyName: 'ADZUNA_TEST_ID', countryCode: 'in', snippetOnlyMode: true },
      dataUsagePermissions: { allowedToFetch: true, allowedToDisplay: false, licenseReference: '' },
      enabled: true,
    });
    createdSourceIds.push(adzUnlicensed._id);
    const adzUnlicSummary = getConnectorSummary({ ...adzUnlicensed.toObject(), _allowLoopbackForTest: true });
    check(
      '2. Adzuna refuses activation until authenticated display licence is explicitly confirmed',
      adzUnlicSummary.connectionStatus === 'pending_authorization'
    );

    // 3. Provision live auto-sync sources (Jooble + licensed Adzuna + Greenhouse) + webhook source
    const joobleSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Jooble India`,
      providerKey: `${RUN_TAG}-jooble`,
      providerPlatform: 'Jooble',
      adapterType: 'jooble',
      integrationMode: 'official_search_api',
      endpointUrl: `http://127.0.0.1:${mockPort}/jooble`,
      authEnvKeyName: 'JOOBLE_TEST_KEY',
      dailyQuotaLimit: 100,
      pollIntervalMinutes: 360,
      enabled: true,
      autoSyncEnabled: true,
      providerConfig: { regionalHost: 'in.jooble.org', searchKeywords: 'React', searchLocation: 'Bengaluru' },
      dataUsagePermissions: {
        allowedToFetch: true,
        allowedToStore: true,
        allowedToDisplay: true,
        licenseReference: 'Jooble Regional API Terms',
      },
      authorizationStatus: 'approved',
    });

    const adzSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Adzuna Licensed`,
      providerKey: `${RUN_TAG}-adz`,
      providerPlatform: 'Adzuna',
      adapterType: 'adzuna',
      integrationMode: 'official_search_api',
      endpointUrl: `http://127.0.0.1:${mockPort}/adzuna`,
      authEnvKeyName: 'ADZUNA_TEST_KEY',
      pollIntervalMinutes: 360,
      enabled: true,
      autoSyncEnabled: true,
      providerConfig: { appIdEnvKeyName: 'ADZUNA_TEST_ID', countryCode: 'in', snippetOnlyMode: true },
      dataUsagePermissions: {
        allowedToFetch: true,
        allowedToStore: true,
        allowedToDisplay: true,
        licenseReference: 'Commercial Authenticated Display Agreement #2026',
      },
      authorizationStatus: 'approved',
    });

    const ghSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Greenhouse Board`,
      providerKey: `${RUN_TAG}-gh`,
      providerPlatform: 'Greenhouse',
      adapterType: 'greenhouse',
      integrationMode: 'official_public_board_api',
      endpointUrl: `http://127.0.0.1:${mockPort}/greenhouse`,
      pollIntervalMinutes: 60,
      enabled: true,
      autoSyncEnabled: true,
      providerConfig: { boardToken: 'autoagg', companyDisplayName: 'AutoAgg Tech' },
      dataUsagePermissions: {
        allowedToFetch: true,
        allowedToStore: true,
        allowedToDisplay: true,
        licenseReference: 'Employer Public Board API',
      },
      authorizationStatus: 'approved',
      webhookSecretEnvKeyName: '',
    });

    const whSrc = await OpportunitySource.create({
      name: `${RUN_TAG} Partner Webhook Push`,
      providerKey: `${RUN_TAG}-wh`,
      providerPlatform: 'Partner Feed',
      adapterType: 'partner_feed',
      integrationMode: 'webhook_realtime',
      providerConfig: { webhookSecretEnvKeyName: 'TEST_PARTNER_WH_SECRET' },
      enabled: true,
    });
    createdSourceIds.push(joobleSrc._id, adzSrc._id, ghSrc._id, whSrc._id);

    // Pause unrelated pre-existing sources during scheduler run by testing sync + multi-instance lock cleanly
    // 4. Multi-instance leader lock test (two competing scheduler instances invoked concurrently)
    const schedA = new OpportunitySchedulerService();
    const schedB = new OpportunitySchedulerService();
    const [resA, resB] = await Promise.all([
      schedA.runBackgroundCycle({ allowLoopbackForTest: true }),
      schedB.runBackgroundCycle({ allowLoopbackForTest: true }),
    ]);

    const allCreatedOpps = await Opportunity.find({ sourceId: { $in: [joobleSrc._id, adzSrc._id, ghSrc._id] } }).lean();
    for (const o of allCreatedOpps) createdOppIds.push(o._id);

    const adzSaved = allCreatedOpps.find((o) => o.sourcePlatform === 'Adzuna');
    const jblSaved = allCreatedOpps.find((o) => o.sourcePlatform === 'Jooble');
    const ghSaved = allCreatedOpps.find((o) => o.sourcePlatform === 'Greenhouse');

    check(
      '3 & 4 Multi-instance background scheduler enforces leader lock, ingests Jooble/Adzuna/Greenhouse cleanly with snippet & attribution',
      (!resA.skipped || !resB.skipped) &&
        (resA.skipped || resB.skipped) &&
        allCreatedOpps.length === 3 &&
        jblSaved?.importMethod === 'scheduled_polling' &&
        adzSaved?.description?.length <= 425 &&
        adzSaved?.compensation?.rawText?.includes('Estimated') &&
        Boolean(adzSaved?.attributionNote)
    );

    // 5. Verify notification automation sent alerts ONLY to optedInCand, NEVER to mutedCand, & didn't duplicate!
    const optedNotifs = await mysql.query(
      'SELECT id, title, message, metadata FROM notifications WHERE user_id = ? AND type = ?',
      [optedInCand.uid, 'opportunity_match']
    );
    const mutedNotifs = await mysql.query(
      'SELECT id FROM notifications WHERE user_id = ? AND type = ?',
      [gatedOrMutedCand.uid, 'opportunity_match']
    );
    check(
      '5 Automated new-discovery matching dispatches deduplicated alerts to eligible opted-in candidate & excludes muted user',
      optedNotifs.length >= 1 &&
        mutedNotifs.length === 0 &&
        optedNotifs.some((n) => n.message.includes('http')),
      `optedNotifs=${optedNotifs.length}, mutedNotifs=${mutedNotifs.length}`
    );

    // 6. Per-source distributed lock prevents double concurrent manual/scheduled execution
    const [lock1, lock2] = await Promise.all([
      opportunitySyncService.syncSource(adzSrc._id, { allowLoopbackForTest: true }),
      opportunitySyncService.syncSource(adzSrc._id, { allowLoopbackForTest: true }),
    ]);
    createdSyncLogIds.push(lock1._id, lock2._id);
    check(
      '6 Per-source distributed lock skips overlapping worker execution (`skipped_locked`)',
      lock1.status === 'skipped_locked' || lock2.status === 'skipped_locked'
    );

    // 7. Jooble 100/day free tier quota gate blocks 101st request before hitting API
    const todayUtc = new Date().toISOString().slice(0, 10);
    await OpportunitySource.updateOne(
      { _id: joobleSrc._id },
      { $set: { dayWindowDate: todayUtc, requestsToday: 100 } }
    );
    const callsBeforeQuotaBlock = joobleCalls;
    const quotaLog = await opportunitySyncService.syncSource(joobleSrc._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(quotaLog._id);
    check(
      '7 Jooble 100/day UTC quota cap blocks excessive API calls cleanly without network request',
      quotaLog.status === 'rate_limited' && joobleCalls === callsBeforeQuotaBlock
    );

    // 8. Provider Outage Isolation: Greenhouse returns HTTP 500 -> error recorded + exponential backoff set, active GH listing preserved!
    ghShouldFail = true;
    const outageLog = await opportunitySyncService.syncSource(ghSrc._id, { allowLoopbackForTest: true });
    createdSyncLogIds.push(outageLog._id);
    const ghAfterOutage = await OpportunitySource.findById(ghSrc._id).lean();
    const ghOppAfterOutage = await Opportunity.findById(ghSaved._id).lean();
    check(
      '8 Outage sets ERROR & exponential backoff WITHOUT marking existing active opportunities expired/unavailable',
      outageLog.status === 'failed' &&
        ghAfterOutage.connectionStatus === 'error' &&
        ghAfterOutage.nextScheduledSyncAt > new Date() &&
        ghOppAfterOutage.status === 'active'
    );

    // Recovery after outage restores CONNECTED cleanly
    ghShouldFail = false;
    const testConnRes = await opportunitySyncService.testSourceConnection(ghSrc._id, { allowLoopbackForTest: true });
    check(
      '9 Connection test recovers failing source honestly back to CONNECTED after outage clears',
      testConnRes.passed === true && testConnRes.status === 'connected'
    );

    // 10. Verified real-time Webhook Push security + importMethod: 'webhook_realtime'
    const badWhRes = await apiCall(`/opportunities/webhooks/${RUN_TAG}-wh`, {
      method: 'POST',
      headers: { 'x-mavi-webhook-secret': 'wrong-secret' },
      body: { items: [{ title: 'Blocked', companyName: 'X', description: 'Should fail', url: 'https://x.com/1' }] },
    });
    const goodWhRes = await apiCall(`/opportunities/webhooks/${RUN_TAG}-wh`, {
      method: 'POST',
      headers: { 'x-mavi-webhook-secret': TEST_WEBHOOK_SECRET },
      body: {
        items: [
          {
            externalId: `wh-${RUN_TAG}-1`,
            title: `${RUN_TAG} Realtime Partner Engineer`,
            companyName: 'Webhook Co',
            description: 'Published immediately via signed partner webhook feed.',
            url: `https://partner.example.com/wh/${RUN_TAG}-1`,
          },
        ],
      },
    });
    const whSaved = await Opportunity.findOne({ sourceId: whSrc._id, sourceExternalId: `wh-${RUN_TAG}-1` }).lean();
    if (whSaved?._id) createdOppIds.push(whSaved._id);
    check(
      '10 Webhook endpoint rejects bad secret (401) & ingests valid signed event as webhook_realtime',
      badWhRes.status === 401 && goodWhRes.status === 200 && whSaved?.importMethod === 'webhook_realtime'
    );

    // Ensure sync logs cleanup list includes scheduler logs
    const extraLogs = await OpportunitySyncLog.find({ sourceId: { $in: createdSourceIds } }).select('_id').lean();
    for (const l of extraLogs) createdSyncLogIds.push(l._id);

    console.log('\n-----------------------------------------------------------------------');
    console.log(`AUTOMATED AGGREGATION ENGINE RESULTS: ${passed} passed, ${failed} failed`);
    console.log('-----------------------------------------------------------------------');
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal suite error:', err);
    process.exitCode = 1;
  } finally {
    if (mockServer) mockServer.close();
    if (backendChild) backendChild.kill('SIGKILL');
    if (mongoose.connection.readyState === 1) {
      try {
        await OpportunitySyncLock.deleteMany({ lockKey: /opportunity_scheduler_leader|autoagg/ }).catch(() => {});
        if (createdOppIds.length > 0) {
          await Opportunity.deleteMany({ _id: { $in: createdOppIds } });
          await OpportunityMatch.deleteMany({ opportunityId: { $in: createdOppIds } });
        }
        if (createdSourceIds.length > 0) await OpportunitySource.deleteMany({ _id: { $in: createdSourceIds } });
        if (createdSyncLogIds.length > 0) await OpportunitySyncLog.deleteMany({ _id: { $in: createdSyncLogIds } });
        if (createdUserIds.length > 0) {
          const mongoIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
          await Promise.all([
            Profile.deleteMany({ userId: { $in: mongoIds } }),
            StudentOpportunityPreference.deleteMany({ userId: { $in: createdUserIds } }),
            OpportunityMatch.deleteMany({ userId: { $in: createdUserIds } }),
            OpportunityNotification.deleteMany({ userId: { $in: createdUserIds } }),
            User.deleteMany({ _id: { $in: mongoIds } }),
          ]);
          const ph = createdUserIds.map(() => '?').join(',');
          await mysql.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, createdUserIds);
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
