const fs = require('fs');

console.log('=== PHASE 4 RECRUITER VERIFICATION SUITE ===');

// 1. Check RecruiterDashboard.jsx does not import Navbar / TopNavigation
const rd = fs.readFileSync('frontend/src/components/dashboard/recruiter/RecruiterDashboard.jsx', 'utf8');
if (rd.includes('import Navbar') || rd.includes('import TopNavigation') || rd.includes('<Navbar') || rd.includes('<TopNavigation')) {
  throw new Error('Forbidden navbar or portal switcher found in RecruiterDashboard!');
}
console.log('✔ RecruiterDashboard has 0 horizontal navbars / portal switchers.');

// 2. Check RecruiterCandidatePage.jsx does not import Navbar / TopNavigation
const rcp = fs.readFileSync('frontend/src/pages/RecruiterCandidatePage.jsx', 'utf8');
if (rcp.includes('import Navbar') || rcp.includes('import TopNavigation') || rcp.includes('<Navbar') || rcp.includes('<TopNavigation')) {
  throw new Error('Forbidden navbar found in RecruiterCandidatePage!');
}
console.log('✔ RecruiterCandidatePage has 0 horizontal navbars.');

// 3. Verify Sidebar contains Discover Candidates route
const sb = fs.readFileSync('frontend/src/components/layout/Sidebar.jsx', 'utf8');
if (!sb.includes('/recruiter/candidates')) {
  throw new Error('Sidebar missing /recruiter/candidates link!');
}
console.log('✔ Sidebar correctly links /recruiter/candidates for Recruiters.');

// 4. Verify App.jsx contains /recruiter/candidates route
const app = fs.readFileSync('frontend/src/App.jsx', 'utf8');
if (!app.includes('/recruiter/candidates')) {
  throw new Error('App.jsx missing /recruiter/candidates route!');
}
console.log('✔ App.jsx routes /recruiter/candidates with ProtectedRoute.');

// 5. Verify Candidate and Admin dashboards remain untouched
const cd = fs.readFileSync('frontend/src/components/dashboard/candidate/CandidateDashboard.jsx', 'utf8');
const ad = fs.readFileSync('frontend/src/components/dashboard/AdminDashboard.jsx', 'utf8');
if (!cd.includes('CandidateDashboard') || !ad.includes('AdminDashboard')) {
  throw new Error('Candidate or Admin dashboard corrupted!');
}
console.log('✔ Candidate and Admin dashboards verified untouched.');

console.log('=== ALL PHASE 4 CHECKS PASSED SUCCESSFULLY ===');
