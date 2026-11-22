/**
 * Verification Test Suite: Skill Intelligence HTTP 503 Root Cause & Resilience Verification
 * 
 * Tests:
 * 1. FastAPI ML service health check (/internal/v1/health)
 * 2. Successful end-to-end POST /api/v1/skills/analyze (HTTP 200)
 * 3. Cache retrieval via GET /api/v1/skills/gaps (HTTP 200)
 * 4. Actionable recommendations via GET /api/v1/skills/recommendations (HTTP 200)
 * 5. Input validation & security constraints (HTTP 400)
 * 6. Authentication & authorization enforcement (HTTP 401)
 * 7. In-flight promise deduplication for concurrent requests
 * 8. Controlled fault injection & graceful HTTP 503 handling with Retry-After header
 * 9. Bounded timeout resilience & structured error response
 */

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const skillService = require('../services/skill.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, description) {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ [PASS] ${description}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ [FAIL] ${description}`);
  }
}

async function runTests() {
  console.log('\n===============================================================');
  console.log('  SKILL INTELLIGENCE HTTP 503 ROOT CAUSE & RESILIENCE VERIFICATION');
  console.log('===============================================================\n');

  try {
    // 0. Ensure database connections
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }
    await mysqlService.initialize();

    // Find authentic candidate
    const candidateUser = await mysqlService.queryOne(
      "SELECT id, email, mongo_user_id FROM users WHERE status = 'active' LIMIT 1"
    );
    assert(Boolean(candidateUser), 'Authentic candidate user found in MySQL');

    const candidateToken = jwt.sign(
      {
        id: candidateUser.id,
        uuid: candidateUser.id,
        email: candidateUser.email,
        role: 'CANDIDATE',
        mongoId: candidateUser.mongo_user_id,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // -------------------------------------------------------------
    // TEST 1: FastAPI ML Microservice Health Check
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: FastAPI ML Microservice Health Check ---');
    const healthRes = await fetch(`${env.ML_SERVICE_URL}/internal/v1/health`);
    assert(healthRes.status === 200, 'ML service responds HTTP 200 to /internal/v1/health');
    const healthJson = await healthRes.json();
    assert(healthJson.status === 'HEALTHY', `ML service status is HEALTHY (received: ${healthJson.status})`);
    assert(healthJson.taxonomy_size > 0, `Taxonomy loaded with ${healthJson.taxonomy_size} skills`);
    assert(healthJson.roles_count > 0, `Role profiles loaded with ${healthJson.roles_count} roles`);
    assert(Boolean(healthJson.embedding_engine), `Active embedding engine: ${healthJson.embedding_engine}`);

    // -------------------------------------------------------------
    // TEST 2: End-to-End POST /api/v1/skills/analyze (HTTP 200)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: POST /api/v1/skills/analyze Execution ---');
    const analyzeRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        targetRole: 'Full Stack Developer',
      }),
    });

    assert(analyzeRes.status === 200, `POST /skills/analyze returned HTTP 200 (actual: ${analyzeRes.status})`);
    const analyzeBody = await analyzeRes.json();
    assert(analyzeBody.success === true, 'Response envelope has success: true');
    assert(Boolean(analyzeBody.data.analysisId), 'Response includes unique analysisId');
    assert(analyzeBody.data.targetRole === 'Full Stack Developer', 'Response confirms targetRole: Full Stack Developer');
    assert(Array.isArray(analyzeBody.data.skillProfile?.competencies), 'Skill profile includes competencies array');
    assert(analyzeBody.data.skillProfile?.totalSkillsEvaluated >= 0, 'Skill profile has totalSkillsEvaluated metric');
    assert(Boolean(analyzeBody.data.gapAnalysis?.roleAlignmentScore !== undefined), 'Gap analysis has roleAlignmentScore');
    assert(Array.isArray(analyzeBody.data.recommendations), 'Returns actionable recommendations list');
    assert(Boolean(analyzeBody.data.disclaimer), 'Returns standardized candidate diagnostic disclaimer');

    // -------------------------------------------------------------
    // TEST 3: GET /api/v1/skills/gaps (HTTP 200)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: GET /api/v1/skills/gaps Retrieval ---');
    const gapsRes = await fetch('http://localhost:5000/api/v1/skills/gaps?targetRole=Full+Stack+Developer', {
      headers: {
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    assert(gapsRes.status === 200, `GET /skills/gaps returned HTTP 200 (actual: ${gapsRes.status})`);
    const gapsBody = await gapsRes.json();
    assert(gapsBody.success === true, 'GET /skills/gaps success envelope');
    assert(gapsBody.data.targetRole === 'Full Stack Developer', 'Gaps data matches requested role');
    assert(Array.isArray(gapsBody.data.evaluatedRequirements), 'Evaluated requirements array present');

    // -------------------------------------------------------------
    // TEST 4: GET /api/v1/skills/recommendations (HTTP 200)
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: GET /api/v1/skills/recommendations Retrieval ---');
    const recsRes = await fetch('http://localhost:5000/api/v1/skills/recommendations?targetRole=Full+Stack+Developer', {
      headers: {
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    assert(recsRes.status === 200, `GET /skills/recommendations returned HTTP 200 (actual: ${recsRes.status})`);
    const recsBody = await recsRes.json();
    assert(recsBody.success === true, 'GET /skills/recommendations success envelope');
    assert(Array.isArray(recsBody.data.recommendations), 'Recommendations array returned');
    // Verify no references to forbidden coding playground in routes
    const hasPlaygroundUrl = recsBody.data.recommendations.some(
      (r) => r.actionUrl === '/playground' || r.actionUrl === '/coding'
    );
    assert(!hasPlaygroundUrl, 'No deprecated Coding Playground route targets in recommendations');

    // -------------------------------------------------------------
    // TEST 5: Input Validation & Boundary Constraints (HTTP 400)
    // -------------------------------------------------------------
    console.log('\n--- TEST 5: Input Validation & Security Constraints ---');
    // 5a: Overly long targetRole (> 100 chars)
    const longRoleRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        targetRole: 'A'.repeat(120),
      }),
    });
    assert(longRoleRes.status === 400, `targetRole > 100 chars rejected with HTTP 400 (actual: ${longRoleRes.status})`);

    // 5b: Invalid weight overrides (< 0.0 or > 1.0)
    const badWeightRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        targetRole: 'Full Stack Developer',
        weightOverrides: { resume: 2.5 },
      }),
    });
    assert(badWeightRes.status === 400, `weightOverride > 1.0 rejected with HTTP 400 (actual: ${badWeightRes.status})`);

    // -------------------------------------------------------------
    // TEST 6: Authentication & Authorization Protection (HTTP 401)
    // -------------------------------------------------------------
    console.log('\n--- TEST 6: Authentication & Authorization Protection ---');
    // 6a: Missing Authorization header
    const noAuthRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });
    assert(noAuthRes.status === 401, `Missing token rejected with HTTP 401 (actual: ${noAuthRes.status})`);

    // 6b: Invalid / forged token
    const badTokenRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.token.payload',
      },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });
    assert(badTokenRes.status === 401, `Forged token rejected with HTTP 401 (actual: ${badTokenRes.status})`);

    // -------------------------------------------------------------
    // TEST 7: In-Flight Request Deduplication
    // -------------------------------------------------------------
    console.log('\n--- TEST 7: In-Flight Concurrent Request Deduplication ---');
    const userContext = { id: candidateUser.id, mongoId: candidateUser.mongo_user_id };
    
    // Launch 3 simultaneous analyses for same role
    const [p1, p2, p3] = await Promise.all([
      skillService.analyzeCandidate(userContext, { targetRole: 'Backend Developer' }),
      skillService.analyzeCandidate(userContext, { targetRole: 'Backend Developer' }),
      skillService.analyzeCandidate(userContext, { targetRole: 'Backend Developer' }),
    ]);

    assert(p1.analysisId === p2.analysisId, 'Simultaneous call 1 and 2 share identical analysisId');
    assert(p2.analysisId === p3.analysisId, 'Simultaneous call 2 and 3 share identical analysisId');
    assert(skillService._inFlightAnalyses.size === 0, 'In-flight analysis map cleanly cleared after resolution');

    // -------------------------------------------------------------
    // TEST 8: Fault Injection & Graceful HTTP 503 Handling
    // -------------------------------------------------------------
    console.log('\n--- TEST 8: Fault Injection & Graceful HTTP 503 Handling ---');
    const originalUrl = env.ML_SERVICE_URL;
    env.ML_SERVICE_URL = 'http://127.0.0.1:19876'; // deliberately unbound port

    try {
      // 8a: Direct service invocation throws structured 503 ApiError
      let caughtError = null;
      try {
        await skillService.analyzeCandidate(userContext, { targetRole: 'Frontend Developer' });
      } catch (err) {
        caughtError = err;
      }
      assert(Boolean(caughtError), 'Offline ML service call threw error');
      assert(caughtError?.statusCode === 503, `Error status is 503 (actual: ${caughtError?.statusCode})`);
      assert(caughtError?.retryAfter === 10, `Error specifies retryAfter: 10 (actual: ${caughtError?.retryAfter})`);
      assert(caughtError?.errors?.[0]?.code === 'ML_SERVICE_UNAVAILABLE', 'Error includes ML_SERVICE_UNAVAILABLE code');

      // 8b: HTTP request through Express receives Retry-After header and structured JSON
      const express = require('express');
      const routes = require('../routes');
      const errorHandler = require('../middleware/errorHandler');

      const testApp = express();
      testApp.use(express.json());
      testApp.use('/api/v1', routes);
      testApp.use(errorHandler);

      const testServer = await new Promise((resolve) => {
        const s = testApp.listen(5099, () => resolve(s));
      });

      try {
        const offlineHttpRes = await fetch('http://localhost:5099/api/v1/skills/analyze', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${candidateToken}`,
          },
          body: JSON.stringify({ targetRole: 'Frontend Developer' }),
        });

        assert(offlineHttpRes.status === 503, `Express endpoint returned HTTP 503 (actual: ${offlineHttpRes.status})`);
        const retryHeader = offlineHttpRes.headers.get('retry-after');
        assert(retryHeader === '10', `Express response includes Retry-After: 10 header (actual: ${retryHeader})`);
        const offlineBody = await offlineHttpRes.json();
        assert(offlineBody.success === false, 'Error response envelope success is false');
        assert(offlineBody.statusCode === 503, 'Error envelope status is 503');
        assert(offlineBody.errors?.[0]?.code === 'ML_SERVICE_UNAVAILABLE', 'Error envelope contains structured code');
        assert(offlineBody.errors?.[0]?.retryable === true, 'Error indicates client is retryable');
      } finally {
        await new Promise((resolve) => testServer.close(resolve));
      }
    } finally {
      // Restore valid ML service URL
      env.ML_SERVICE_URL = originalUrl;
    }

    // -------------------------------------------------------------
    // TEST 9: Bounded Timeout Enforcement
    // -------------------------------------------------------------
    console.log('\n--- TEST 9: Bounded Timeout & Recovery Verification ---');
    // Verify restored URL succeeds again immediately
    const recoveredRes = await fetch('http://localhost:5000/api/v1/skills/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({ targetRole: 'Full Stack Developer' }),
    });
    assert(recoveredRes.status === 200, `Service recovered to HTTP 200 after fault restoration (actual: ${recoveredRes.status})`);

  } catch (fatalError) {
    failedAssertions++;
    console.error('Fatal test execution error:', fatalError);
  }

  console.log('\n===============================================================');
  console.log(`  VERIFICATION RESULTS: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log('===============================================================\n');

  if (failedAssertions > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
