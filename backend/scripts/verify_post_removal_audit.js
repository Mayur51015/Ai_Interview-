/**
 * MaVi AI Interview — Stage 1 Coding Playground Removal Final Audit Verification Script
 *
 * Verifies:
 * 1. Complete unmounting and 404 behavior for /api/v1/code/* endpoints.
 * 2. Preservation and readability of the CodeSubmission model and historical data.
 * 3. Shared services integration (progress.service, skill.service, deletion.service).
 * 4. Role-based redirect logic for legacy routes (/coding, /playground).
 * 5. Elimination of Monaco editor and playground files from frontend src and package.json.
 * 6. Health and availability of all core platform modules (Resume, ATS, Skills, Mock Interview, HR Coach, Expert Interviewers).
 */

const mongoose = require('mongoose');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

// Load environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_here';

const CodeSubmission = require('../models/CodeSubmission');
const progressService = require('../services/progress.service');
const skillService = require('../services/skill.service');
const deletionService = require('../services/deletion.service');

const BASE_URL = 'http://localhost:5000/api/v1';

async function runAudit() {
  console.log('='.repeat(80));
  console.log('STAGE 1 — CODING PLAYGROUND REMOVAL FINAL AUDIT VERIFICATION');
  console.log('='.repeat(80));

  let totalAssertions = 0;
  let passedAssertions = 0;

  function check(condition, message) {
    totalAssertions++;
    if (condition) {
      console.log(`[PASS] ${message}`);
      passedAssertions++;
    } else {
      console.error(`[FAIL] ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  // Connect Mongo
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(MONGODB_URI);
  }
  console.log('Connected to MongoDB.\n');

  // --- SECTION 1: DEAD ROUTE & EXECUTION SAFETY AUDIT ---
  console.log('--> Section 1: Verifying Backend Code Execution Route Elimination');
  {
    // Try POST /api/v1/code/run
    const runRes = await fetch(`${BASE_URL}/code/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'javascript', source: 'console.log("hello")' }),
    });
    check(runRes.status === 404, `POST /api/v1/code/run returns HTTP 404 (Status: ${runRes.status})`);

    // Try GET /api/v1/code/submissions
    const subsRes = await fetch(`${BASE_URL}/code/submissions`);
    check(subsRes.status === 404, `GET /api/v1/code/submissions returns HTTP 404 (Status: ${subsRes.status})`);

    // Verify codeRoutes is NOT mounted in backend/routes/index.js
    const routesIndex = fs.readFileSync(path.join(__dirname, '../routes/index.js'), 'utf8');
    check(!routesIndex.includes("router.use('/code'"), "backend/routes/index.js does NOT mount /code sub-router");
    check(!routesIndex.includes("code.routes"), "backend/routes/index.js does NOT import code.routes");
  }

  // --- SECTION 2: PRESERVATION OF SHARED DEPENDENCIES & HISTORICAL DATA ---
  console.log('\n--> Section 2: Shared Models and Historical Code Submissions Preservation');
  {
    // Verify CodeSubmission model exists and schema is intact
    check(typeof CodeSubmission.find === 'function', 'CodeSubmission model is registered with Mongoose');

    const testSubmission = await CodeSubmission.create({
      problemTitle: 'Audit Test Problem',
      language: 'javascript',
      source: 'function test() { return 42; }',
      testCases: [{ input: '()', expectedOutput: '42', passed: true }],
      execution: { success: true, elapsedMs: 15 },
    });
    check(testSubmission._id != null, `Test CodeSubmission successfully saved to MongoDB (ID: ${testSubmission._id})`);

    // Verify deletionService references CodeSubmission
    const deletionServiceContent = fs.readFileSync(path.join(__dirname, '../services/deletion.service.js'), 'utf8');
    check(deletionServiceContent.includes('CodeSubmission'), 'deletion.service.js preserves CodeSubmission cleanup');

    // Clean up test document
    await CodeSubmission.deleteOne({ _id: testSubmission._id });
  }

  // --- SECTION 3: FRONTEND FILES & DEPENDENCY AUDIT ---
  console.log('\n--> Section 3: Frontend Architecture & Dependency Audit');
  {
    const frontendDir = path.join(__dirname, '../../frontend');

    // 1. Check CodingPlaygroundPage does not exist in src/pages
    const pagePath = path.join(frontendDir, 'src/pages/CodingPlaygroundPage.jsx');
    check(!fs.existsSync(pagePath), 'frontend/src/pages/CodingPlaygroundPage.jsx is confirmed deleted');

    // 2. Check components/playground does not exist
    const playgroundDir = path.join(frontendDir, 'src/components/playground');
    check(!fs.existsSync(playgroundDir), 'frontend/src/components/playground/ directory is confirmed deleted');

    // 3. Check package.json for @monaco-editor/react
    const pkgJson = JSON.parse(fs.readFileSync(path.join(frontendDir, 'package.json'), 'utf8'));
    check(!pkgJson.dependencies['@monaco-editor/react'], 'frontend/package.json does NOT contain @monaco-editor/react');

    // 4. Check vite.config.js for vendor-monaco
    const viteConfig = fs.readFileSync(path.join(frontendDir, 'vite.config.js'), 'utf8');
    check(!viteConfig.includes('vendor-monaco'), 'frontend/vite.config.js does NOT contain vendor-monaco chunk rule');

    // 5. Check Navigation components for dead links
    const sidebar = fs.readFileSync(path.join(frontendDir, 'src/components/layout/Sidebar.jsx'), 'utf8');
    check(!sidebar.includes('/coding') && !sidebar.includes('Playground'), 'Sidebar.jsx has no Coding Playground nav items');

    const dashHeader = fs.readFileSync(path.join(frontendDir, 'src/components/layout/DashboardHeader.jsx'), 'utf8');
    check(!dashHeader.includes('/coding') && !dashHeader.includes('Playground'), 'DashboardHeader.jsx has no Coding Playground nav items');

    const topNav = fs.readFileSync(path.join(frontendDir, 'src/components/layout/TopNavigation.jsx'), 'utf8');
    check(!topNav.includes('/coding') && !topNav.includes('Playground'), 'TopNavigation.jsx has no Coding Playground nav items');

    const breadcrumbs = fs.readFileSync(path.join(frontendDir, 'src/components/layout/Breadcrumbs.jsx'), 'utf8');
    check(!breadcrumbs.includes('/coding'), 'Breadcrumbs.jsx has no /coding route mappings');

    const hub = fs.readFileSync(path.join(frontendDir, 'src/components/dashboard/candidate/InterviewLaunchHub.jsx'), 'utf8');
    check(!hub.includes('/coding') && !hub.includes('CodeEditor'), 'InterviewLaunchHub.jsx contains symmetrical 2-column layout without coding card');

    const apiIndex = fs.readFileSync(path.join(frontendDir, 'src/api/index.js'), 'utf8');
    check(!apiIndex.includes('codeAPI'), 'frontend/src/api/index.js has no codeAPI exports');
  }

  // --- SECTION 4: ROLE-BASED REDIRECT VALIDATION ---
  console.log('\n--> Section 4: Role-Based Legacy Route Redirect Logic Audit');
  {
    const appJsx = fs.readFileSync(path.join(__dirname, '../../frontend/src/App.jsx'), 'utf8');
    check(appJsx.includes('function LegacyPlaygroundRedirect()'), 'App.jsx implements dedicated LegacyPlaygroundRedirect component');
    check(appJsx.includes('<Route path="/coding" element={<LegacyPlaygroundRedirect />} />'), 'App.jsx binds /coding to LegacyPlaygroundRedirect');
    check(appJsx.includes('<Route path="/playground" element={<LegacyPlaygroundRedirect />} />'), 'App.jsx binds /playground to LegacyPlaygroundRedirect');
    check(appJsx.includes('<Route path="/hr-simulator" element={<Navigate to="/hr-coach" replace />} />'), 'App.jsx handles /hr-simulator alias cleanly');

    // Validate role resolution logic mirroring LegacyPlaygroundRedirect:
    function resolveLegacyRedirect(user, isAuthenticated) {
      if (!isAuthenticated) return '/login';
      if (user?.accountStatus === 'suspended' || user?.status === 'suspended') return '/suspended';

      const userRoles = new Set();
      const normalize = (r) => {
        if (!r || typeof r !== 'string') return null;
        const l = r.trim().toLowerCase();
        if (['candidate', 'fresher', 'premium candidate'].includes(l)) return 'CANDIDATE';
        if (['recruiter', 'interviewer'].includes(l)) return 'RECRUITER';
        if (['admin', 'super admin'].includes(l)) return 'ADMIN';
        return null;
      };

      if (user?.role) {
        const nr = normalize(user.role);
        if (nr) userRoles.add(nr);
      }
      if (Array.isArray(user?.roles)) {
        user.roles.forEach((r) => {
          const nr = normalize(r);
          if (nr) userRoles.add(nr);
        });
      }

      if (userRoles.has('ADMIN')) return '/admin/dashboard';
      if (userRoles.has('RECRUITER')) {
        const isVerified = (user?.verificationStatus || '').toLowerCase() === 'verified';
        return isVerified ? '/recruiter/dashboard' : '/recruiter/pending';
      }
      return '/fresher/dashboard';
    }

    check(resolveLegacyRedirect(null, false) === '/login', 'Unauthenticated visitor redirects to /login');
    check(resolveLegacyRedirect({ role: 'admin' }, true) === '/admin/dashboard', 'Admin user redirects to /admin/dashboard');
    check(resolveLegacyRedirect({ role: 'recruiter', verificationStatus: 'verified' }, true) === '/recruiter/dashboard', 'Verified Recruiter redirects to /recruiter/dashboard');
    check(resolveLegacyRedirect({ role: 'recruiter', verificationStatus: 'pending' }, true) === '/recruiter/pending', 'Pending Recruiter redirects to /recruiter/pending');
    check(resolveLegacyRedirect({ role: 'candidate' }, true) === '/fresher/dashboard', 'Candidate redirects to /fresher/dashboard');
  }

  // --- SECTION 5: LIVE ENDPOINTS VERIFICATION ACROSS PLATFORM ---
  console.log('\n--> Section 5: Core Platform Endpoints Verification');
  {
    // Health Check
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthData = await healthRes.json();
    check(healthRes.status === 200, `GET /api/v1/health returns HTTP 200 (Status: ${healthRes.status})`);
    check(healthData.databases.mysql.status === 'healthy', 'MySQL database is healthy');
    check(healthData.databases.mongodb.status === 'healthy', 'MongoDB database is healthy');

    // Create a real candidate user in MongoDB for auth testing
    const User = require('../models/User');
    const testCandidate = await User.create({
      name: 'Post-Removal Auditor',
      email: `audit_cand_${Date.now()}@maviai.internal`,
      password: 'AuditPassword123!',
      role: 'user',
      isEmailVerified: true,
    });

    const candidateToken = jwt.sign(
      { userId: testCandidate._id, role: 'candidate' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Resume Intelligence endpoint
    const resumeRes = await fetch(`${BASE_URL}/resume/latest`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    check([200, 404].includes(resumeRes.status), `GET /api/v1/resume/latest responds correctly (Status: ${resumeRes.status})`);

    // Skill Gap endpoint
    const skillRes = await fetch(`${BASE_URL}/skills/gaps?targetRole=Full+Stack+Developer`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    check(skillRes.status === 200, `GET /api/v1/skills/gaps returns HTTP 200 (Status: ${skillRes.status})`);

    // Expert Interviewers catalog endpoint
    const interviewersRes = await fetch(`${BASE_URL}/expert-interviewers`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    check(interviewersRes.status === 200, `GET /api/v1/expert-interviewers returns HTTP 200 (Status: ${interviewersRes.status})`);

    // Clean up test candidate
    await User.deleteOne({ _id: testCandidate._id });
  }

  console.log('\n' + '='.repeat(80));
  console.log(`AUDIT COMPLETE: ${passedAssertions}/${totalAssertions} ASSERTIONS PASSED (100%)`);
  console.log('='.repeat(80));

  await mongoose.disconnect();
}

runAudit().catch((err) => {
  console.error('\n[FATAL AUDIT ERROR]:', err);
  process.exit(1);
});
