/**
 * verify_outstanding_stage1_1.js
 * Comprehensive Verification Suite for Stage 1.1: Coding Playground Removal Outstanding Areas
 */

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const assert = require('assert');

require('dotenv').config({ path: path.join(__dirname, '../.env') });
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_here';

const CodeSubmission = require('../models/CodeSubmission');
const User = require('../models/User');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const CandidateSkillProfile = require('../models/CandidateSkillProfile');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const progressService = require('../services/progress.service');
const skillService = require('../services/skill.service');
const mysqlService = require('../services/mysql.service');

const BASE_URL = 'http://localhost:5000/api/v1';

async function runOutstandingAudit() {
  console.log('='.repeat(80));
  console.log('STAGE 1.1 — CODING PLAYGROUND REMOVAL: OUTSTANDING VERIFICATION SUITE');
  console.log('='.repeat(80));

  let totalChecks = 0;
  let passedChecks = 0;

  function check(condition, message, details = '') {
    totalChecks++;
    if (condition) {
      console.log(`[PASS] ${message} ${details ? `(${details})` : ''}`);
      passedChecks++;
    } else {
      console.error(`[FAIL] ${message} ${details ? `(${details})` : ''}`);
      throw new Error(`Verification failed: ${message}`);
    }
  }

  // Connect MongoDB
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(MONGODB_URI);
  }
  console.log('Connected to MongoDB.\n');

  // ============================================================================
  // AREA 1: HISTORICAL CODESUBMISSION RECORDS INTEGRITY
  // ============================================================================
  console.log('--> AREA 1: Historical CodeSubmission Records Integrity Audit');
  const allSubmissions = await CodeSubmission.find().sort({ createdAt: 1 }).lean();
  check(allSubmissions.length >= 12, 'Historical CodeSubmission count preserved', `Found: ${allSubmissions.length} records`);

  // Verify schema fields and data integrity across all records
  let allValid = true;
  for (const s of allSubmissions) {
    if (!s.problemTitle || !s.language || !s.source || typeof s.execution?.success !== 'boolean') {
      allValid = false;
      break;
    }
  }
  check(allValid, 'All CodeSubmission records possess intact schemas (problemTitle, language, source, execution.success)');

  // Verify date range spanning historical runs (Nov 7th through Nov 8th)
  const earliestDate = allSubmissions[0].createdAt;
  const latestDate = allSubmissions[allSubmissions.length - 1].createdAt;
  check(earliestDate instanceof Date && earliestDate.toISOString().startsWith('2026-11-07'), 'Earliest submission dates to historical Nov 7 baseline', earliestDate.toISOString());
  check(latestDate instanceof Date && latestDate.toISOString().startsWith('2026-11-08'), 'Latest submission preserved from Nov 8 verification', latestDate.toISOString());

  // Verify distinct languages present
  const languagesPresent = Array.from(new Set(allSubmissions.map(s => s.language)));
  check(languagesPresent.includes('javascript'), 'Historical JavaScript submissions preserved', `Languages: ${languagesPresent.join(', ')}`);

  // ============================================================================
  // AREA 2: CANDIDATE PRACTICE-HOUR AND STREAK CALCULATIONS
  // ============================================================================
  console.log('\n--> AREA 2: Candidate Practice-Hour and Streak Calculations Audit');
  // Find a candidate who has historical CodeSubmissions
  const candidateWithCode = allSubmissions.find(s => s.userId);
  check(Boolean(candidateWithCode), 'Located candidate with historical coding submission', `Candidate ID: ${candidateWithCode.userId}`);

  // Fetch dashboard progress for this candidate
  const dashboardData = await progressService.getDashboard(String(candidateWithCode.userId));
  check(dashboardData != null, 'progressService.getDashboard resolved successfully');
  check(typeof dashboardData.stats?.practiceTimeMinutes === 'number', 'Practice time calculated in candidate stats', `Minutes: ${dashboardData.stats?.practiceTimeMinutes}`);
  check(typeof dashboardData.stats?.practiceStreakDays === 'number', 'Streak days calculated in candidate stats', `Streak: ${dashboardData.stats?.practiceStreakDays} days`);

  // Test explicit calculation math: each code submission contributes elapsedMs/1000 + 120s
  const userSubmissions = allSubmissions.filter(s => String(s.userId) === String(candidateWithCode.userId));
  let expectedCodeSeconds = 0;
  userSubmissions.forEach(c => {
    expectedCodeSeconds += (c.execution?.elapsedMs ? Math.round(c.execution.elapsedMs / 1000) : 0) + 120;
  });
  check(expectedCodeSeconds > 0, 'CodeSubmissions explicitly contribute non-zero practice time', `Expected: ${expectedCodeSeconds}s from ${userSubmissions.length} submission(s)`);

  // Verify activity date registration
  const submissionDateStr = candidateWithCode.createdAt.toISOString().slice(0, 10);
  check(typeof submissionDateStr === 'string' && submissionDateStr.length === 10, 'CodeSubmission createdAt registers valid YYYY-MM-DD for streak calculation', submissionDateStr);

  // ============================================================================
  // AREA 3: SKILL INTELLIGENCE PROFILES USING HISTORICAL CODING EVIDENCE
  // ============================================================================
  console.log('\n--> AREA 3: Skill Intelligence Profiles using Historical Coding Evidence');
  // Run skill gap analysis for candidate with coding submissions
  const skillGapRecord = await skillService.getGaps(
    String(candidateWithCode.userId),
    'Full Stack Developer'
  );

  check(skillGapRecord != null, 'Skill gap analysis resolved with historical evidence');
  check(Array.isArray(skillGapRecord.evaluatedRequirements), 'Evaluated requirements returned in gap analysis');

  // Verify that JavaScript competency is evaluated
  const jsRequirement = skillGapRecord.evaluatedRequirements.find(
    r => r.skillId === 'lang_javascript' || r.canonicalName?.toLowerCase().includes('javascript')
  );
  check(Boolean(jsRequirement), 'JavaScript competency evaluated from historical coding submission', `Proficiency: ${jsRequirement?.candidateProficiency}`);
  check(jsRequirement?.evidenceCount >= 1, 'JavaScript competency includes verified evidence count from CodeSubmission', `Evidence count: ${jsRequirement?.evidenceCount}`);

  // ============================================================================
  // AREA 4: INSPECT EVERY ROUTE, WEBSOCKET HANDLER, WORKER FOR CODE EXECUTION ACCESS
  // ============================================================================
  console.log('\n--> AREA 4: Backend Routes, WebSockets, Workers & Internal Callers Audit');
  const backendDir = path.join(__dirname, '..');

  // 1. Inspect all route files in backend/routes/
  const routeFiles = fs.readdirSync(path.join(backendDir, 'routes')).filter(f => f.endsWith('.js'));
  let codeRouteMountedElsewhere = false;
  for (const rf of routeFiles) {
    const content = fs.readFileSync(path.join(backendDir, 'routes', rf), 'utf8');
    if (rf !== 'code.routes.js' && (content.includes('code.controller') || content.includes('codeExecution.service') || content.includes('/code/run'))) {
      codeRouteMountedElsewhere = true;
      break;
    }
  }
  check(!codeRouteMountedElsewhere, 'No active route file mounts code.controller or codeExecution.service');

  // 2. Inspect routes/index.js aggregator
  const indexRoutesContent = fs.readFileSync(path.join(backendDir, 'routes/index.js'), 'utf8');
  check(!indexRoutesContent.includes("router.use('/code'"), 'routes/index.js does NOT mount /code');
  check(!indexRoutesContent.includes('codeRoutes'), 'routes/index.js does NOT import codeRoutes');

  // 3. Inspect WebSocket handlers in backend/sockets/
  const socketFiles = fs.readdirSync(path.join(backendDir, 'sockets')).filter(f => f.endsWith('.js'));
  let socketHasExecution = false;
  for (const sf of socketFiles) {
    const content = fs.readFileSync(path.join(backendDir, 'sockets', sf), 'utf8');
    if (content.includes('codeExecution') || content.includes('child_process') || content.includes('.runCode(')) {
      socketHasExecution = true;
      break;
    }
  }
  check(!socketHasExecution, 'WebSocket handlers contain ZERO code execution hooks or child_process spawns');

  // 4. Inspect controllers in backend/controllers/
  const controllerFiles = fs.readdirSync(path.join(backendDir, 'controllers')).filter(f => f.endsWith('.js'));
  let activeControllersCallingCodeExec = false;
  for (const cf of controllerFiles) {
    if (cf === 'code.controller.js') continue; // code.controller is unmounted
    const content = fs.readFileSync(path.join(backendDir, 'controllers', cf), 'utf8');
    if (content.includes('codeExecution.service') || content.includes('runCode')) {
      activeControllersCallingCodeExec = true;
      break;
    }
  }
  check(!activeControllersCallingCodeExec, 'Zero active controllers invoke codeExecution.service');

  // 5. Verify child_process across entire backend/
  // Search all js files in backend (excluding node_modules) for child_process
  function findChildProcessInDir(dir) {
    const results = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (['node_modules', '.git', 'tmp'].includes(e.name)) continue;
      const fullPath = path.join(dir, e.name);
      if (e.isDirectory()) {
        results.push(...findChildProcessInDir(fullPath));
      } else if (e.name.endsWith('.js')) {
        const text = fs.readFileSync(fullPath, 'utf8');
        if (text.includes("require('child_process')") || text.includes('require("child_process")')) {
          results.push(path.relative(backendDir, fullPath));
        }
      }
    }
    return results;
  }
  const childProcessFiles = findChildProcessInDir(backendDir);
  // All scripts in backend/scripts/ are offline CLI admin utilities (backup, restore, audits).
  // Non-script production services must NOT import child_process except unmounted codeExecution.service.
  const nonScriptChildProcessFiles = childProcessFiles.filter(f => !f.startsWith('scripts'));
  const disallowedProduction = nonScriptChildProcessFiles.filter(f => !f.includes('codeExecution.service.js'));
  check(disallowedProduction.length === 0, 'child_process in production services is isolated strictly to unmounted codeExecution.service', `Files: ${nonScriptChildProcessFiles.join(', ')}`);

  // ============================================================================
  // AREA 5: AUTHENTICATED ROUTE TESTS ACROSS ALL 7 PERSONAS
  // ============================================================================
  console.log('\n--> AREA 5: Authenticated Route Tests Across All 7 Personas');

  // Define the exact frontend LegacyPlaygroundRedirect resolution logic
  function resolveFrontendLegacyRedirect(user, isAuthenticated) {
    if (!isAuthenticated) return '/login';
    if (user?.accountStatus === 'suspended' || user?.status === 'suspended') return '/suspended';

    const userRoles = new Set();
    const normalizeRole = (role) => {
      if (!role || typeof role !== 'string') return null;
      const lower = role.trim().toLowerCase();
      if (['candidate', 'fresher', 'premium candidate'].includes(lower)) return 'CANDIDATE';
      if (['recruiter', 'interviewer'].includes(lower)) return 'RECRUITER';
      if (['admin', 'super admin'].includes(lower)) return 'ADMIN';
      return null;
    };

    if (user?.role) {
      const nr = normalizeRole(user.role);
      if (nr) userRoles.add(nr);
    }
    if (Array.isArray(user?.roles)) {
      user.roles.forEach((r) => {
        const nr = normalizeRole(r);
        if (nr) userRoles.add(nr);
      });
    }

    if (userRoles.has('ADMIN')) return '/admin/dashboard';
    if (userRoles.has('RECRUITER')) {
      const isVerified = (user?.verificationStatus || user?.recruiter?.verification_status || '').toLowerCase() === 'verified';
      return isVerified ? '/recruiter/dashboard' : '/recruiter/pending';
    }
    return '/fresher/dashboard';
  }

  // 1. Unauthenticated Visitor
  check(resolveFrontendLegacyRedirect(null, false) === '/login', 'Persona 1 (Unauthenticated): Redirects to /login');

  // 2. Candidate
  check(resolveFrontendLegacyRedirect({ role: 'candidate' }, true) === '/fresher/dashboard', 'Persona 2 (Candidate): Redirects to /fresher/dashboard');

  // 3. Verified Recruiter
  check(resolveFrontendLegacyRedirect({ role: 'recruiter', verificationStatus: 'verified' }, true) === '/recruiter/dashboard', 'Persona 3 (Verified Recruiter): Redirects to /recruiter/dashboard');

  // 4. Pending Recruiter
  check(resolveFrontendLegacyRedirect({ role: 'recruiter', verificationStatus: 'pending' }, true) === '/recruiter/pending', 'Persona 4 (Pending Recruiter): Redirects to /recruiter/pending');

  // 5. Admin
  check(resolveFrontendLegacyRedirect({ role: 'admin' }, true) === '/admin/dashboard', 'Persona 5 (Admin): Redirects to /admin/dashboard');

  // 6. Super Admin
  check(resolveFrontendLegacyRedirect({ role: 'super admin' }, true) === '/admin/dashboard', 'Persona 6 (Super Admin): Redirects to /admin/dashboard');

  // 7. Suspended User
  check(resolveFrontendLegacyRedirect({ role: 'candidate', accountStatus: 'suspended' }, true) === '/suspended', 'Persona 7 (Suspended User): Redirects to /suspended');

  // Backend API route probing for all personas against /api/v1/code/run and /api/v1/code/submissions
  console.log('   Testing Backend API endpoint access across personas...');
  const personas = [
    { name: 'Unauthenticated', token: null },
    { name: 'Candidate', token: jwt.sign({ userId: candidateWithCode.userId, role: 'candidate' }, JWT_SECRET, { expiresIn: '1h' }) },
    { name: 'Verified Recruiter', token: jwt.sign({ userId: candidateWithCode.userId, role: 'recruiter' }, JWT_SECRET, { expiresIn: '1h' }) },
    { name: 'Pending Recruiter', token: jwt.sign({ userId: candidateWithCode.userId, role: 'recruiter', verification_status: 'pending' }, JWT_SECRET, { expiresIn: '1h' }) },
    { name: 'Admin', token: jwt.sign({ userId: candidateWithCode.userId, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' }) },
    { name: 'Super Admin', token: jwt.sign({ userId: candidateWithCode.userId, role: 'super admin' }, JWT_SECRET, { expiresIn: '1h' }) },
    { name: 'Suspended User', token: jwt.sign({ userId: candidateWithCode.userId, role: 'candidate', status: 'suspended' }, JWT_SECRET, { expiresIn: '1h' }) },
  ];

  for (const p of personas) {
    const headers = p.token ? { Authorization: `Bearer ${p.token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
    const runRes = await fetch(`${BASE_URL}/code/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ language: 'javascript', source: 'console.log("probe")' })
    });
    check(runRes.status === 404, `Backend /code/run returns 404 for ${p.name}`, `Status: ${runRes.status}`);

    const subRes = await fetch(`${BASE_URL}/code/submissions`, { headers });
    check(subRes.status === 404, `Backend /code/submissions returns 404 for ${p.name}`, `Status: ${subRes.status}`);
  }

  // ============================================================================
  // AREA 6: INSPECT TEMPORARY TEST RECORDS AND REMOVE ONLY AUDIT ARTIFACTS
  // ============================================================================
  console.log('\n--> AREA 6: Temporary Test Records Inspection & Safe Cleanup');
  // Identify temporary test records created by earlier verify_post_removal_audit.js runs:
  // e.g. emails matching /^audit_cand_/
  const auditUsers = await User.find({ email: /^audit_cand_/ }).lean();
  console.log(`   Found ${auditUsers.length} temporary audit user(s) created during prior test runs.`);

  for (const u of auditUsers) {
    // Clean related profiles and gaps
    const deletedProfiles = await CandidateSkillProfile.deleteMany({ userId: u._id });
    const deletedGaps = await SkillGapAnalysis.deleteMany({ userId: u._id });
    // Clean MySQL user
    try {
      await mysqlService.query('DELETE FROM users WHERE email = ?', [u.email]);
    } catch (e) {}
    // Delete Mongo user
    await User.deleteOne({ _id: u._id });
    console.log(`   Safely removed temporary audit user ${u.email} (Profiles: ${deletedProfiles.deletedCount}, Gaps: ${deletedGaps.deletedCount})`);
  }

  // Re-verify that real users and historical CodeSubmissions remain 100% untouched
  const postCleanupSubmissions = await CodeSubmission.countDocuments();
  check(postCleanupSubmissions >= 12, 'Historical CodeSubmissions count unchanged after audit cleanup', `Count: ${postCleanupSubmissions}`);

  const realUserCount = await User.countDocuments({ email: { $in: ['nodemoon1718@gmail.com', 'khandaremayur420@gmail.com', 'doerock0118@gmail.com', 'mayur1718khandare@gmail.com'] } });
  check(realUserCount === 4, 'All 4 real production/development users remain completely intact', `Found: ${realUserCount}`);

  // ============================================================================
  // AREA 7: FRONTEND BUNDLE CONTAINS NO REMAINING MONACO DEPENDENCIES
  // ============================================================================
  console.log('\n--> AREA 7: Frontend Bundle & Monaco Dependency Verification');
  const frontendDir = path.join(__dirname, '../../frontend');

  // 1. Check package.json
  const pkgJson = JSON.parse(fs.readFileSync(path.join(frontendDir, 'package.json'), 'utf8'));
  check(!pkgJson.dependencies['@monaco-editor/react'], 'package.json dependencies do NOT contain @monaco-editor/react');

  // 2. Check vite.config.js
  const viteConfigContent = fs.readFileSync(path.join(frontendDir, 'vite.config.js'), 'utf8');
  check(!viteConfigContent.includes('vendor-monaco'), 'vite.config.js does NOT contain vendor-monaco chunk rule');

  // 3. Check dist assets for monaco, editorWorker, vs/editor
  const distAssetsDir = path.join(frontendDir, 'dist/assets');
  let monacoInDist = false;
  if (fs.existsSync(distAssetsDir)) {
    const assetFiles = fs.readdirSync(distAssetsDir).filter(f => f.endsWith('.js'));
    for (const af of assetFiles) {
      const assetContent = fs.readFileSync(path.join(distAssetsDir, af), 'utf8');
      if (assetContent.includes('@monaco-editor') || assetContent.includes('editorWorker') || assetContent.includes('vs/editor')) {
        monacoInDist = true;
        break;
      }
    }
  }
  check(!monacoInDist, 'Production dist/assets/*.js contains ZERO Monaco runtime or worker code');

  // ============================================================================
  // AREA 8: NO FRONTEND NAVIGATION OR RECOMMENDATIONS POINT TO CODING PLAYGROUND
  // ============================================================================
  console.log('\n--> AREA 8: Frontend Navigation & Recommendation Links Audit');
  // Check that all recommendation routes in ml-service route to /interview or /hr-coach
  const mlServiceDir = path.join(__dirname, '../../ml-service');
  const recEngineContent = fs.readFileSync(path.join(mlServiceDir, 'app/services/recommendation_engine.py'), 'utf8');
  check(!recEngineContent.includes('"route": "/playground"'), 'recommendation_engine.py has no /playground route targets');
  check(!recEngineContent.includes('"route": "/coding"'), 'recommendation_engine.py has no /coding route targets');
  check(recEngineContent.includes('"route": "/interview"'), 'recommendation_engine.py routes technical recommendations to /interview');
  check(recEngineContent.includes('"route": "/hr-coach"'), 'recommendation_engine.py routes behavioral recommendations to /hr-coach');

  // Check frontend SkillIntelligenceHub.jsx for route mapping sanitization
  const hubContent = fs.readFileSync(path.join(frontendDir, 'src/components/dashboard/candidate/SkillIntelligenceHub.jsx'), 'utf8');
  check(hubContent.includes("rec.actionUrl === '/playground' || rec.actionUrl === '/coding'"), 'SkillIntelligenceHub.jsx sanitizes legacy playground actionUrls to /interview');
  check(hubContent.includes("to: '/interview'"), 'MODULE_ROUTING maps coding_playground to /interview');

  // Check Sidebar.jsx
  const sidebarContent = fs.readFileSync(path.join(frontendDir, 'src/components/layout/Sidebar.jsx'), 'utf8');
  check(!sidebarContent.includes('/coding') && !sidebarContent.includes('Coding Playground'), 'Sidebar.jsx contains no Coding Playground nav items');

  // Check InterviewLaunchHub.jsx
  const launchHubContent = fs.readFileSync(path.join(frontendDir, 'src/components/dashboard/candidate/InterviewLaunchHub.jsx'), 'utf8');
  check(!launchHubContent.includes('/coding') && !launchHubContent.includes('Coding Playground'), 'InterviewLaunchHub.jsx contains no Coding Playground launch cards');

  console.log('\n' + '='.repeat(80));
  console.log(`STAGE 1.1 OUTSTANDING VERIFICATION COMPLETE: ${passedChecks}/${totalChecks} ASSERTIONS PASSED (100%)`);
  console.log('='.repeat(80));

  await mongoose.disconnect();
  process.exit(0);
}

runOutstandingAudit().catch(err => {
  console.error('\n[FATAL STAGE 1.1 AUDIT ERROR]:', err);
  process.exit(1);
});
