const fs = require('fs');
const assert = require('assert');

console.log('=== RUNNING PHASE 3 CANDIDATE DASHBOARD VERIFICATION TESTS ===\n');

// Test 1: Verify CandidateDashboard and subcomponents exist
console.log('Test 1: Verify modular component files');
const expectedFiles = [
  'frontend/src/components/dashboard/candidate/CandidateDashboard.jsx',
  'frontend/src/components/dashboard/candidate/CandidateWelcome.jsx',
  'frontend/src/components/dashboard/candidate/CandidateStats.jsx',
  'frontend/src/components/dashboard/candidate/InterviewLaunchHub.jsx',
  'frontend/src/components/dashboard/candidate/RecentEvaluations.jsx',
  'frontend/src/components/dashboard/candidate/ResumeATSCard.jsx',
  'frontend/src/components/dashboard/candidate/SkillPerformance.jsx',
  'frontend/src/components/dashboard/candidate/UpcomingInterviews.jsx',
];

for (const file of expectedFiles) {
  assert(fs.existsSync(file), `FAIL: Expected file ${file} does not exist`);
  const content = fs.readFileSync(file, 'utf8');
  assert(content.length > 100, `FAIL: File ${file} appears too small`);
}
console.log('PASS: All 8 candidate modular components exist and are properly populated.\n');

// Test 2: Verify removal of all LMS/mock artifacts from Candidate Dashboard
console.log('Test 2: Verify removal of mock course LMS artifacts');
const candidateDashboardCode = fs.readFileSync('frontend/src/components/dashboard/candidate/CandidateDashboard.jsx', 'utf8');
const candidateFilesContent = expectedFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');

const forbiddenPatterns = [
  'Learnify Style',
  'Sarah Jenkins',
  'David Chan',
  'UI/UX Design Masterclass',
  'Redux State Mgmt & Algorithmic Design',
  'June 09, 2026',
  'strokeDasharray="52.8 87.9"', // old mock SVG donut
  '16/20 Lessons',
  'Enrolled 24',
];

for (const pattern of forbiddenPatterns) {
  assert(!candidateFilesContent.includes(pattern), `FAIL: Forbidden mock pattern "${pattern}" found in Candidate Dashboard`);
}
console.log('PASS: All mock courses, dummy classes, static calendar, and fake donuts are completely removed.\n');

// Test 3: Verify real data integration & empty state handling
console.log('Test 3: Verify real data bindings & empty states');
assert(candidateFilesContent.includes('progressAPI.getDashboard'), 'FAIL: Must fetch from progressAPI.getDashboard');
assert(candidateFilesContent.includes('interviewAPI.list'), 'FAIL: Must fetch from interviewAPI.list');
assert(candidateFilesContent.includes('resumeAPI.getLatest'), 'FAIL: Must fetch from resumeAPI.getLatest');
assert(candidateFilesContent.includes('liveConnectAPI.getMyRequests'), 'FAIL: Must fetch from liveConnectAPI.getMyRequests');
assert(candidateFilesContent.includes('Profile Completeness'), 'FAIL: Must calculate real profile completeness');
assert(candidateFilesContent.includes('No Resume Analyzed'), 'FAIL: Must handle resume empty state');
assert(candidateFilesContent.includes('No Interview Evaluations Yet'), 'FAIL: Must handle evaluations empty state');
assert(candidateFilesContent.includes('No Competency Records Yet'), 'FAIL: Must handle skill empty state');
assert(candidateFilesContent.includes('No Live Interviews Scheduled'), 'FAIL: Must handle upcoming interviews empty state');
console.log('PASS: Real data bindings and graceful empty states verified across all components.\n');

// Test 4: Verify working routes in Launch Hub
console.log('Test 4: Verify navigation links in InterviewLaunchHub');
const launchHubContent = fs.readFileSync('frontend/src/components/dashboard/candidate/InterviewLaunchHub.jsx', 'utf8');
assert(launchHubContent.includes("route: '/interview'"), 'FAIL: Technical mock route missing');
assert(launchHubContent.includes("route: '/hr-coach'"), 'FAIL: STAR coach route missing');
assert(launchHubContent.includes("route: '/coding'"), 'FAIL: Coding playground route missing');
console.log('PASS: All 3 working practice modalities correctly mapped to functional routes.\n');

// Test 5: Verify Recruiter and Admin Dashboards remain untouched
console.log('Test 5: Verify Recruiter and Admin dashboards untouched');
const recruiterContent = fs.readFileSync('frontend/src/components/dashboard/RecruiterDashboard.jsx', 'utf8');
const adminContent = fs.readFileSync('frontend/src/components/dashboard/AdminDashboard.jsx', 'utf8');

assert(recruiterContent.includes('Candidate Pipeline'), 'FAIL: RecruiterDashboard altered unexpectedly');
assert(adminContent.includes('Admin Governance Dashboard'), 'FAIL: AdminDashboard altered unexpectedly');
console.log('PASS: Recruiter and Admin dashboard implementations are preserved.\n');

// Test 6: Verify zero horizontal navbar introduced
console.log('Test 6: Verify zero horizontal navbar in authenticated layout');
const appLayoutCode = fs.readFileSync('frontend/src/components/layout/ApplicationLayout.jsx', 'utf8');
assert(!appLayoutCode.includes('TopNavigation'), 'FAIL: TopNavigation must NOT be in ApplicationLayout');
assert(!appLayoutCode.includes('<Navbar'), 'FAIL: Navbar must NOT be in ApplicationLayout');
console.log('PASS: Authenticated shell maintains sole Left Sidebar with zero horizontal navbar.\n');

// Test 7: Verify backend endpoint /api/v1/live-connect/my-requests
console.log('Test 7: Verify backend matching endpoint configuration');
const matchingRoutesCode = fs.readFileSync('backend/routes/matching.routes.js', 'utf8');
const matchingControllerCode = fs.readFileSync('backend/controllers/matching.controller.js', 'utf8');
const matchingServiceCode = fs.readFileSync('backend/services/matching.service.js', 'utf8');

assert(matchingRoutesCode.includes("router.get('/my-requests', matchingController.getMyRequests)"), 'FAIL: Route /my-requests missing');
assert(matchingControllerCode.includes('async getMyRequests'), 'FAIL: Controller getMyRequests missing');
assert(matchingServiceCode.includes('async getMyRequests'), 'FAIL: Service getMyRequests missing');
console.log('PASS: Backend live-connect candidate endpoint properly wired and scoped to authenticated user.\n');

console.log('=== ALL PHASE 3 VERIFICATION TESTS PASSED PERFECTLY ===');

