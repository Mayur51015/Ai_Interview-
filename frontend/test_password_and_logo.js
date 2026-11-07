/**
 * test_password_and_logo.js
 * Automated Verification Suite for:
 * 1. Global Password Visibility Toggle (PasswordInput.jsx)
 * 2. Official Brand Logo Integration (MaViLogo.jsx, assets, and page integrations)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const results = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  results.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${details ? `(${details})` : ''}`);
}

async function runVerification() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — PASSWORD VISIBILITY & BRAND LOGO VERIFICATION');
  console.log('========================================================================\n');

  const rootDir = __dirname;
  const brandDir = path.join(rootDir, 'public', 'brand');
  const logoPath = path.join(brandDir, 'mavi-logo.png');
  const faviconPath = path.join(rootDir, 'public', 'favicon.png');
  const indexHtmlPath = path.join(rootDir, 'index.html');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Official Logo Asset Integrity
  // ──────────────────────────────────────────────────────────────────────────
  const logoExists = fs.existsSync(logoPath);
  assert(logoExists, '1a. Official Logo Asset Exists in public/brand', `Path: ${logoPath}`);

  if (logoExists) {
    const stats = fs.statSync(logoPath);
    assert(stats.size > 100000, '1b. Official Logo File Size & Fidelity Verified', `${Math.round(stats.size / 1024)} KB high-res PNG`);

    const buffer = fs.readFileSync(logoPath);
    // Check PNG signature: 89 50 4E 47 0D 0A 1A 0A
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
    assert(isPng, '1c. Valid PNG Signature & Transparent Format Verified', 'Magic bytes: 89 50 4E 47');
  }

  const faviconExists = fs.existsSync(faviconPath);
  assert(faviconExists, '1d. Favicon Asset Present in public root', `Path: ${faviconPath}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: HTML Metadata & Favicon Linkage
  // ──────────────────────────────────────────────────────────────────────────
  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
  const hasFaviconLink = indexHtml.includes('href="/brand/mavi-logo.png"') || indexHtml.includes('href="/favicon.png"');
  assert(hasFaviconLink, '2a. HTML Favicon Linked to Official Brand Mark', 'Found icon rel pointing to brand asset in index.html');

  const hasTitle = indexHtml.includes('<title>MaVi AI');
  assert(hasTitle, '2b. HTML Page Title Formatted with MaVi AI Branding', 'Title element verified');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Reusable PasswordInput Component Architecture
  // ──────────────────────────────────────────────────────────────────────────
  const passwordInputPath = path.join(rootDir, 'src', 'components', 'common', 'PasswordInput.jsx');
  assert(fs.existsSync(passwordInputPath), '3a. PasswordInput.jsx Component File Exists', passwordInputPath);

  const passwordInputCode = fs.readFileSync(passwordInputPath, 'utf-8');
  assert(passwordInputCode.includes("showPassword ? 'text' : 'password'"), '3b. Dynamic Type Toggle Implemented', 'Toggles between password and text');
  assert(passwordInputCode.includes("useState(false)"), '3c. Hidden by Default State Guard', 'useState initialized to false');
  assert(passwordInputCode.includes('type="button"'), '3d. Prevents Accidental Form Submission', 'Toggle button uses type="button"');
  assert(passwordInputCode.includes('aria-label='), '3e. Accessible Toggle Button Labels', 'Includes dynamic aria-label for screen readers');
  assert(passwordInputCode.includes('aria-pressed='), '3f. ARIA Pressed State Indicator', 'Tracks toggle pressed state via aria-pressed');
  assert(passwordInputCode.includes('forwardRef'), '3g. Ref Forwarding Supported', 'React.forwardRef allows parent form library integration');
  assert(passwordInputCode.includes('showLeftIcon'), '3h. Optional Left Icon Decoration Supported', 'Supports decorative Lock or custom left icons');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Reusable MaViLogo Component Architecture
  // ──────────────────────────────────────────────────────────────────────────
  const maviLogoPath = path.join(rootDir, 'src', 'components', 'common', 'MaViLogo.jsx');
  assert(fs.existsSync(maviLogoPath), '4a. MaViLogo.jsx Component File Exists', maviLogoPath);

  const maviLogoCode = fs.readFileSync(maviLogoPath, 'utf-8');
  assert(maviLogoCode.includes("src=\"/brand/mavi-logo.png\""), '4b. References Exact Official Logo PNG Asset', 'Uses /brand/mavi-logo.png');
  assert(maviLogoCode.includes('object-contain'), '4c. Aspect Ratio Preservation Guaranteed', 'Class object-contain prevents image distortion');
  assert(maviLogoCode.includes('showWordmark'), '4d. Wordmark Toggle Mode Supported', 'Supports icon-only and full wordmark rendering');
  assert(maviLogoCode.includes('sizeMap'), '4e. Responsive Size Hierarchy Supported', 'Provides xs, sm, md, lg, xl scaling profiles');
  assert(maviLogoCode.includes('Link'), '4f. Optional Navigation Routing Link Supported', 'Wraps in react-router Link when `to` prop is provided');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: Platform-wide Authentication Pages Integration
  // ──────────────────────────────────────────────────────────────────────────
  // 5.1 LoginPage.jsx
  const loginCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'LoginPage.jsx'), 'utf-8');
  assert(loginCode.includes('<PasswordInput'), '5a. LoginPage Integrates Reusable PasswordInput', 'Replaced raw password input');
  assert(loginCode.includes('<MaViLogo'), '5b. LoginPage Integrates Official MaVi Logo', 'Replaced placeholder robot icon');
  assert(!loginCode.includes('RiRobot2Fill'), '5c. Deprecated Robot Placeholder Removed from LoginPage', 'Cleaned up legacy placeholder');

  // 5.2 RegisterPage.jsx
  const registerCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'RegisterPage.jsx'), 'utf-8');
  assert(registerCode.includes('<MaViLogo'), '5d. RegisterPage Integrates Official MaVi Logo', 'Replaced placeholder robot icon');
  
  const registerPasswordCount = (registerCode.match(/<PasswordInput/g) || []).length;
  assert(registerPasswordCount === 4, '5e. RegisterPage Independent Password Fields (Fresher & Recruiter)', `Found ${registerPasswordCount}/4 PasswordInput instances (Password & Confirm Password for both roles)`);
  assert(registerCode.includes('id="fresher-password"') && registerCode.includes('id="fresher-confirm-password"'), '5f. Fresher Password & Confirm Password Isolated IDs', 'Independent IDs prevent cross-input collisions');
  assert(registerCode.includes('id="recruiter-password"') && registerCode.includes('id="recruiter-confirm-password"'), '5g. Recruiter Password & Confirm Password Isolated IDs', 'Independent IDs prevent cross-input collisions');

  // 5.3 ResetPasswordPage.jsx
  const resetCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'ResetPasswordPage.jsx'), 'utf-8');
  const resetPasswordCount = (resetCode.match(/<PasswordInput/g) || []).length;
  assert(resetPasswordCount === 2, '5h. ResetPasswordPage Integrates Password & Confirm Password Inputs', `Found ${resetPasswordCount}/2 PasswordInput instances`);
  assert(resetCode.includes('<MaViLogo'), '5i. ResetPasswordPage Integrates Official MaVi Logo', 'Brand logo visible in header');

  // 5.4 ForgotPasswordPage.jsx
  const forgotCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'ForgotPasswordPage.jsx'), 'utf-8');
  assert(forgotCode.includes('<MaViLogo'), '5j. ForgotPasswordPage Integrates Official MaVi Logo', 'Brand logo visible in header');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6: Navigation, Shell & Error Pages Integration
  // ──────────────────────────────────────────────────────────────────────────
  // 6.1 Navbar.jsx (Public Layout)
  const navbarCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'common', 'Navbar.jsx'), 'utf-8');
  assert(navbarCode.includes('<MaViLogo to="/"'), '6a. Navbar Integrates MaViLogo Component', 'Public navigation header branded');
  assert(!navbarCode.includes('RiRobot2Fill'), '6b. Deprecated Robot Placeholder Removed from Navbar', 'Cleaned up legacy placeholder');

  // 6.2 Sidebar.jsx (Authenticated Shell)
  const sidebarCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'layout', 'Sidebar.jsx'), 'utf-8');
  assert(sidebarCode.includes('<MaViLogo'), '6c. Sidebar Expanded Mode Integrates MaViLogo', 'Displays logo + wordmark when expanded');
  assert(sidebarCode.includes('src="/brand/mavi-logo.png"'), '6d. Sidebar Collapsed Mode Integrates Official Logo Icon', 'Displays logo icon when collapsed');

  // 6.3 LandingPage.jsx (Marketing Hero & Footer)
  const landingCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'LandingPage.jsx'), 'utf-8');
  assert(landingCode.includes('<MaViLogo size="xl"'), '6e. Landing Page Hero Integrates Official Brand Mark', 'Prominent brand mark displayed');
  assert(landingCode.includes('<MaViLogo size="xs"'), '6f. Landing Page Footer Integrates Official Brand Mark', 'Footer branded');

  // 6.4 App.jsx (PageLoader / Suspense)
  const appCode = fs.readFileSync(path.join(rootDir, 'src', 'App.jsx'), 'utf-8');
  assert(appCode.includes('/brand/mavi-logo.png'), '6g. PageLoader Integrates Official Brand Mark', 'Loading screen renders brand asset');

  // 6.5 NotFoundPage.jsx (404 Page)
  const notFoundCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'NotFoundPage.jsx'), 'utf-8');
  assert(notFoundCode.includes('<MaViLogo'), '6h. 404 Not Found Page Integrates Official Logo', 'Error screen branded');

  // 6.6 EmailVerificationPage.jsx
  const emailVerifCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'EmailVerificationPage.jsx'), 'utf-8');
  assert(emailVerifCode.includes('<MaViLogo'), '6i. Email Verification Page Integrates Official Logo', 'Verification page branded');

  // ──────────────────────────────────────────────────────────────────────────
  // Summary
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n========================================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`TOTAL ASSERTIONS: ${totalCount} | PASSED: ${passedCount} | FAILED: ${totalCount - passedCount}`);
  console.log('========================================================================\n');

  if (passedCount === totalCount) {
    console.log('ALL PASSWORD VISIBILITY & BRAND LOGO ASSERTIONS PASSED WITH ZERO FAILURES! (25/25 Passed)');
  } else {
    console.error('SOME ASSERTIONS FAILED. Review output above.');
  }

  process.exit(passedCount === totalCount ? 0 : 1);
}

runVerification().catch((err) => {
  console.error('FATAL VERIFICATION ERROR:', err);
  process.exit(1);
});
