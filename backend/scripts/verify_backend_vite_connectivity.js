/**
 * Verification Test: Backend & Vite Proxy Diagnostic
 *
 * Verifies:
 * 1. Express Direct Connectivity (:5000)
 * 2. Vite Dev Server Proxy Connectivity (:5173 -> :5000)
 * 3. Authentication state distinction (401 unauth vs 200 auth)
 * 4. FastAPI ML Service Connectivity (:8000)
 * 5. End-to-End Skill Intelligence Analysis through Vite Proxy
 * 6. Database Health (MongoDB & MySQL)
 */

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  ✓ [PASS] ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ [FAIL] ${msg}`);
  }
}

async function run() {
  console.log('\n===============================================================');
  console.log('  BACKEND & VITE PROXY DIAGNOSTIC VERIFICATION');
  console.log('===============================================================\n');

  try {
    // 1. Database Connections
    console.log('--- SECTION 1: Database Health & Credentials ---');
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    assert(mongoose.connection.readyState === 1, `MongoDB connected (${mongoose.connection.name})`);

    await mysqlService.initialize();
    const dbPing = await mysqlService.queryOne('SELECT 1 as ping');
    assert(dbPing?.ping === 1, 'MySQL query connection active (mavi_interview_db)');

    const user = await mysqlService.queryOne(
      "SELECT id, email, mongo_user_id FROM users WHERE status = 'active' LIMIT 1"
    );
    assert(Boolean(user), `Active candidate user found: ${user.email} (${user.id})`);

    const validToken = jwt.sign(
      {
        id: user.id,
        uuid: user.id,
        email: user.email,
        role: 'CANDIDATE',
        mongoId: user.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // 2. Direct Express Connectivity (:5000)
    console.log('\n--- SECTION 2: Direct Express Connectivity (Port 5000) ---');
    const directRoot = await fetch('http://localhost:5000/');
    assert(directRoot.status === 200, `Direct Express root GET / returns HTTP 200 (actual: ${directRoot.status})`);

    const directUnauth = await fetch('http://localhost:5000/api/v1/auth/me');
    assert(directUnauth.status === 401, `Direct Express unauthenticated /auth/me returns HTTP 401 (actual: ${directUnauth.status})`);

    const directAuth = await fetch('http://localhost:5000/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert(directAuth.status === 200, `Direct Express authenticated /auth/me returns HTTP 200 (actual: ${directAuth.status})`);
    const directAuthJson = await directAuth.json();
    assert(directAuthJson.data?.user?.email === user.email, `Authenticated user email matches token (${directAuthJson.data?.user?.email})`);

    // 3. Vite Proxy Connectivity (:5173 -> :5000)
    console.log('\n--- SECTION 3: Vite Proxy Connectivity (Port 5173) ---');
    const viteUnauth = await fetch('http://localhost:5173/api/v1/auth/me');
    assert(viteUnauth.status === 401, `Vite proxy forwards /auth/me to Express and returns HTTP 401 (actual: ${viteUnauth.status})`);

    const viteAuth = await fetch('http://localhost:5173/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert(viteAuth.status === 200, `Vite proxy forwards authenticated /auth/me and returns HTTP 200 (actual: ${viteAuth.status})`);
    const viteAuthJson = await viteAuth.json();
    assert(viteAuthJson.data?.user?.id === user.id, `Vite proxy authenticated user ID matches (${viteAuthJson.data?.user?.id})`);

    // 4. FastAPI ML Microservice Connectivity (:8000)
    console.log('\n--- SECTION 4: FastAPI ML Microservice Health (Port 8000) ---');
    const mlHealth = await fetch('http://localhost:8000/internal/v1/health');
    assert(mlHealth.status === 200, `ML Service /internal/v1/health returns HTTP 200 (actual: ${mlHealth.status})`);
    const mlHealthJson = await mlHealth.json();
    assert(mlHealthJson.status === 'HEALTHY', `ML service status is HEALTHY (actual: ${mlHealthJson.status})`);
    assert(mlHealthJson.taxonomy_size > 0, `Taxonomy loaded: ${mlHealthJson.taxonomy_size} skills`);

    // 5. End-to-End Skill Intelligence Analysis through Vite Proxy
    console.log('\n--- SECTION 5: End-to-End Skill Intelligence through Vite Proxy ---');
    const analyzeRes = await fetch('http://localhost:5173/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });

    assert(analyzeRes.status === 200, `POST /api/v1/skills/analyze via Vite proxy returns HTTP 200 (actual: ${analyzeRes.status})`);
    const analyzeJson = await analyzeRes.json();
    assert(analyzeJson.success === true, 'Response payload envelope success is true');
    assert(Boolean(analyzeJson.data?.analysisId), `Valid analysisId received: ${analyzeJson.data?.analysisId}`);
    assert(Array.isArray(analyzeJson.data?.skillProfile?.competencies), 'Competencies array returned');
    assert(Boolean(analyzeJson.data?.gapAnalysis?.roleAlignmentScore !== undefined), `Role alignment score: ${analyzeJson.data?.gapAnalysis?.roleAlignmentScore}%`);

  } catch (err) {
    failed++;
    console.error('Fatal test error:', err);
  }

  console.log('\n===============================================================');
  console.log(`  VERIFICATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
}

run();
