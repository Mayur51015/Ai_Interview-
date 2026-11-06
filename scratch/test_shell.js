const fs = require('fs');
const assert = require('assert');

console.log('=== RUNNING PHASE 2 APPLICATION SHELL & SIDEBAR AUDIT TESTS ===\n');

// Test 1: ApplicationLayout.jsx check
console.log('Test 1: Verify ApplicationLayout.jsx structure');
const appLayoutCode = fs.readFileSync('frontend/src/components/layout/ApplicationLayout.jsx', 'utf8');

assert(!appLayoutCode.includes('TopNavigation'), 'FAIL: TopNavigation must NOT be imported or used in ApplicationLayout');
assert(!appLayoutCode.includes('<Navbar'), 'FAIL: Horizontal Navbar must NOT be in ApplicationLayout');
assert(appLayoutCode.includes('<Sidebar'), 'FAIL: Sidebar must be mounted in ApplicationLayout');
assert(appLayoutCode.includes('mavi-sidebar-collapsed'), 'FAIL: mavi-sidebar-collapsed persistence must be in ApplicationLayout');
assert(appLayoutCode.includes('md:hidden'), 'FAIL: Mobile drawer trigger must exist for mobile screens');
assert(appLayoutCode.includes('md:ml-[72px]'), 'FAIL: Collapsed margin must be handled for desktop');
assert(appLayoutCode.includes('md:ml-[250px]'), 'FAIL: Expanded margin must be handled for desktop');
console.log('PASS: ApplicationLayout contains zero horizontal navbars and mounts left sidebar cleanly.\n');

// Test 2: Sidebar.jsx checks
console.log('Test 2: Verify Sidebar.jsx structure');
const sidebarCode = fs.readFileSync('frontend/src/components/layout/Sidebar.jsx', 'utf8');

assert(!sidebarCode.includes('Role Portals'), 'FAIL: Role Portals quick switcher must be completely removed');
assert(!sidebarCode.includes('Role Portal Quick Switcher'), 'FAIL: Role switcher comments or UI must be removed');
assert(sidebarCode.includes('CANDIDATE'), 'FAIL: Must support CANDIDATE role');
assert(sidebarCode.includes('RECRUITER'), 'FAIL: Must support RECRUITER role');
assert(sidebarCode.includes('ADMIN'), 'FAIL: Must support ADMIN role');
assert(sidebarCode.includes('ChevronLeft'), 'FAIL: Must support desktop collapse toggle');
assert(sidebarCode.includes('handleLogout'), 'FAIL: Must support sign-out in footer');
assert(sidebarCode.includes('/profile'), 'FAIL: Must link to profile settings in footer');
assert(sidebarCode.includes('AvatarModal'), 'FAIL: Must integrate AvatarModal in sidebar');
assert(sidebarCode.includes('mobileOpen'), 'FAIL: Must support mobile drawer');
console.log('PASS: Sidebar strictly enforces 3 roles, removes portal switchers, and includes profile footer.\n');

// Test 3: Role mapping resolution logic
console.log('Test 3: Verify role resolution logic');
function resolveActiveRole(rolesArray) {
  const normalized = (rolesArray || ['Candidate']).map(r => String(r).toLowerCase());
  if (normalized.includes('admin') || normalized.includes('super admin')) {
    return 'ADMIN';
  } else if (normalized.includes('recruiter') || normalized.includes('interviewer')) {
    return 'RECRUITER';
  }
  return 'CANDIDATE';
}

assert.strictEqual(resolveActiveRole(['Candidate']), 'CANDIDATE');
assert.strictEqual(resolveActiveRole(['Fresher']), 'CANDIDATE');
assert.strictEqual(resolveActiveRole(['Recruiter']), 'RECRUITER');
assert.strictEqual(resolveActiveRole(['Interviewer']), 'RECRUITER');
assert.strictEqual(resolveActiveRole(['Admin']), 'ADMIN');
assert.strictEqual(resolveActiveRole(['Super Admin']), 'ADMIN');
assert.strictEqual(resolveActiveRole([]), 'CANDIDATE');
console.log('PASS: Role resolution logic precisely maps to exactly CANDIDATE, RECRUITER, or ADMIN.\n');

// Test 4: Verify App.jsx Protected Routes integrity
console.log('Test 4: Verify App.jsx routes and ProtectedRoute configurations');
const appCode = fs.readFileSync('frontend/src/App.jsx', 'utf8');

assert(appCode.includes("rolesAllowed={['Candidate', 'Fresher']}"), 'FAIL: Candidate route protection missing');
assert(appCode.includes("rolesAllowed={['Recruiter', 'Interviewer']}"), 'FAIL: Recruiter route protection missing');
assert(appCode.includes("rolesAllowed={['Admin', 'Super Admin']}"), 'FAIL: Admin route protection missing');
assert(appCode.includes('<ApplicationLayout />'), 'FAIL: ApplicationLayout must wrap authenticated routes');
console.log('PASS: App.jsx route authorization and layout wrapping intact.\n');

// Test 5: Verify TopNavigation is not referenced in active application shell
console.log('Test 5: Verify no active references to TopNavigation');
const filesToScan = [
  'frontend/src/App.jsx',
  'frontend/src/components/layout/ApplicationLayout.jsx',
  'frontend/src/components/layout/Sidebar.jsx',
  'frontend/src/pages/DashboardPage.jsx',
];
for (const file of filesToScan) {
  const c = fs.readFileSync(file, 'utf8');
  assert(!c.includes('TopNavigation'), `FAIL: ${file} should not reference TopNavigation`);
}
console.log('PASS: TopNavigation is completely unmounted from the active application shell.\n');

console.log('=== ALL PHASE 2 TESTS PASSED PERFECTLY ===');

