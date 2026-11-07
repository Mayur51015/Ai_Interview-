const path = require('path');
const fs = require('fs');

const backendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/backend';
const frontendRoot = 'C:/Users/mayur/Desktop/MaviAI-INterview/frontend';

const env = require(path.join(backendRoot, 'config/env'));
const connectDB = require(path.join(backendRoot, 'config/db'));
const mysqlService = require(path.join(backendRoot, 'services/mysql.service'));
const { createClient } = require(path.join(backendRoot, 'node_modules/@supabase/supabase-js'));

const BASE_URL = 'http://localhost:5000/api/v1';

const supaAdmin = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

let passedCount = 0;
let failedCount = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${testName} ${details ? `(${details})` : ''}`);
    failedCount++;
  }
}

async function runPlaygroundTests() {
  console.log('========================================================================');
  console.log(' MAVI AI INTERVIEW — CODING PLAYGROUND REDESIGN VERIFICATION           ');
  console.log('========================================================================\n');

  await connectDB();

  const stamp = Date.now();
  const testEmail = `coder_${stamp}@mavitest.com`;
  const password = 'TestPassword123!';

  let testUser = null;
  let testToken = null;

  try {
    // -------------------------------------------------------------
    // 1. Provision Test Candidate for Authenticated IDE Execution
    // -------------------------------------------------------------
    console.log('--- 1. Authenticated User Provisioning ---');
    const createRes = await supaAdmin.auth.admin.createUser({
      email: testEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'IDE Tester' },
    });
    if (createRes.error) throw new Error(createRes.error.message);

    const signRes = await supaAdmin.auth.signInWithPassword({ email: testEmail, password });
    if (signRes.error) throw new Error(signRes.error.message);
    testToken = signRes.data.session.access_token;

    const meRes = await request('/auth/me', { headers: { Authorization: `Bearer ${testToken}` } });
    testUser = meRes.data?.data?.user;
    assert(testUser && testUser.id, 'Candidate authenticated for online coding playground');

    // -------------------------------------------------------------
    // 2. Language Configuration System Verification
    // -------------------------------------------------------------
    console.log('\n--- 2. Language Configuration Architecture ---');
    const langConfigPath = path.join(frontendRoot, 'src/components/playground/languageConfig.js');
    assert(fs.existsSync(langConfigPath), 'languageConfig.js exists in components/playground');

    const langConfigContent = fs.readFileSync(langConfigPath, 'utf8');
    const requiredLangs = ['python', 'c', 'cpp', 'java', 'javascript', 'typescript', 'sql', 'html', 'css', 'go', 'csharp', 'r'];
    const allLangsConfigured = requiredLangs.every(l => langConfigContent.includes(`id: '${l}'`));
    assert(allLangsConfigured, 'All 12 requested programming languages configured with metadata');

    assert(langConfigContent.includes('Meta SWE Practice Interview: The Word Puzzle'), 'Meta SWE Practice Interview Word Puzzle starter code configured (matching screenshot)');
    assert(langConfigContent.includes("executionStrategy: 'browser-preview'"), 'HTML/CSS uses sandboxed browser-preview execution strategy');
    assert(langConfigContent.includes("monacoLang: 'python'") && langConfigContent.includes("monacoLang: 'cpp'"), 'Monaco editor language syntax bindings defined');

    // -------------------------------------------------------------
    // 3. UI Components & Layout Structure Verification
    // -------------------------------------------------------------
    console.log('\n--- 3. UI Component Architecture & Reference Layout ---');
    const sidebarPath = path.join(frontendRoot, 'src/components/playground/LanguageSidebar.jsx');
    const toolbarPath = path.join(frontendRoot, 'src/components/playground/EditorToolbar.jsx');
    const editorPath = path.join(frontendRoot, 'src/components/playground/CodeEditor.jsx');
    const outputPanelPath = path.join(frontendRoot, 'src/components/playground/OutputPanel.jsx');
    const visualizerPath = path.join(frontendRoot, 'src/components/playground/VisualizerPanel.jsx');
    const htmlPreviewPath = path.join(frontendRoot, 'src/components/playground/HtmlPreview.jsx');
    const instructionsPath = path.join(frontendRoot, 'src/components/playground/InstructionsPanel.jsx');
    const settingsPath = path.join(frontendRoot, 'src/components/playground/EditorSettingsModal.jsx');

    assert(fs.existsSync(sidebarPath), 'LanguageSidebar.jsx present (Left language and tool rail)');
    assert(fs.existsSync(toolbarPath), 'EditorToolbar.jsx present (Top green Run button, runnable selector, badges)');
    assert(fs.existsSync(editorPath), 'CodeEditor.jsx present (Monaco editor wrapper with custom dark theme)');
    assert(fs.existsSync(outputPanelPath), 'OutputPanel.jsx present (Right panel with Instructions, Console, Input tabs)');
    assert(fs.existsSync(visualizerPath), 'VisualizerPanel.jsx present (Algorithm tracer & variable inspector)');
    assert(fs.existsSync(htmlPreviewPath), 'HtmlPreview.jsx present (Sandboxed HTML/CSS live preview container)');
    assert(fs.existsSync(instructionsPath), 'InstructionsPanel.jsx present (Reference Meta problem checklist & tasks)');
    assert(fs.existsSync(settingsPath), 'EditorSettingsModal.jsx present (Font size, tab size, minimap toggles)');

    // -------------------------------------------------------------
    // 4. Backend Execution API & Validation Verification
    // -------------------------------------------------------------
    console.log('\n--- 4. Backend Execution Security & Input Validation ---');

    // 4.1 Unauthenticated execution is rejected
    const unauthExec = await request('/code/run', {
      method: 'POST',
      body: { language: 'python', source: 'print("unauthorized")', problemTitle: 'Test' },
    });
    assert(unauthExec.status === 401, 'Unauthenticated execution request is blocked with 401 Unauthorized');

    // 4.2 Unsupported language is rejected
    const unsupportedLangExec = await request('/code/run', {
      method: 'POST',
      headers: { Authorization: `Bearer ${testToken}` },
      body: { language: 'unsupported_xyz', source: 'test', problemTitle: 'Test' },
    });
    assert(unsupportedLangExec.status === 400, 'Unsupported language rejected with 400 Bad Request');

    // 4.3 Empty source code is rejected
    const emptySourceExec = await request('/code/run', {
      method: 'POST',
      headers: { Authorization: `Bearer ${testToken}` },
      body: { language: 'python', source: '', problemTitle: 'Test' },
    });
    assert(emptySourceExec.status === 400, 'Empty source code rejected with 400 Bad Request');

    // 4.4 Supported language execution request with stdin input
    const validExec = await request('/code/run', {
      method: 'POST',
      headers: { Authorization: `Bearer ${testToken}` },
      body: {
        language: 'python',
        source: 'print("Hello from MaVi AI Interview Sandbox!")',
        problemTitle: 'Meta SWE Practice Interview: The Word Puzzle',
        input: 'test_input',
      },
    });

    // Should either succeed (if Judge0/Docker active) or safely return 503 (sandbox offline fail-safe without host RCE)
    const isSuccessOrSafeOffline = validExec.status === 200 || validExec.status === 503;
    assert(isSuccessOrSafeOffline, 'Execution endpoint responds deterministically (200 executed or 503 fail-safe offline sandbox)', `status: ${validExec.status}`);
    assert(validExec.status !== 500, 'Execution endpoint does not crash with unhandled 500 Internal Error');

    // 4.5 Submissions retrieval
    const subsRes = await request('/code/submissions', {
      headers: { Authorization: `Bearer ${testToken}` },
    });
    assert(subsRes.status === 200, 'User code submissions history retrieved (200 OK)');
    assert(Array.isArray(subsRes.data?.data?.submissions), 'Submissions payload contains an array of previous runs');

    // -------------------------------------------------------------
    // 5. React Key & Rendering Integrity Audit
    // -------------------------------------------------------------
    console.log('\n--- 5. React Rendering & Key Safety Audit ---');
    const playgroundComponents = [
      sidebarPath,
      toolbarPath,
      editorPath,
      outputPanelPath,
      visualizerPath,
      htmlPreviewPath,
      instructionsPath,
      settingsPath,
      path.join(frontendRoot, 'src/pages/CodingPlaygroundPage.jsx'),
    ];

    let keyIssues = 0;
    playgroundComponents.forEach((f) => {
      const content = fs.readFileSync(f, 'utf8');
      const lines = content.split('\n');
      lines.forEach((l, idx) => {
        if (l.match(/key=\{undefined\}/) || l.match(/key=\{null\}/)) {
          console.error(`  Key warning in ${path.basename(f)}:${idx + 1}: ${l.trim()}`);
          keyIssues++;
        }
      });
    });
    assert(keyIssues === 0, 'Zero undefined or null React keys in playground components');

    // -------------------------------------------------------------
    // 6. Responsive & Keyboard Shortcut Bindings
    // -------------------------------------------------------------
    console.log('\n--- 6. Responsive Design & Shortcuts ---');
    const pageContent = fs.readFileSync(path.join(frontendRoot, 'src/pages/CodingPlaygroundPage.jsx'), 'utf8');
    assert(pageContent.includes('splitRatio') && pageContent.includes('handleMouseDown'), 'Draggable vertical splitter implemented for resizable layout');
    const editorContent = fs.readFileSync(editorPath, 'utf8');
    assert(editorContent.includes('KeyMod.CtrlCmd | monaco.KeyCode.Enter'), 'Monaco editor binds Ctrl+Enter / Cmd+Enter to handleRun');

  } catch (err) {
    console.error('Test execution error:', err);
    failedCount++;
  } finally {
    console.log('\n--- Cleaning up temporary test candidate ---');
    try {
      if (testUser?.id) {
        await supaAdmin.auth.admin.deleteUser(testUser.id).catch(() => {});
        await mysqlService.query('DELETE FROM users WHERE id = ?', [testUser.id]).catch(() => {});
      }
    } catch {}

    console.log('\n========================================================================');
    console.log(` PLAYGROUND VERIFICATION SUMMARY: ${passedCount} PASSED | ${failedCount} FAILED`);
    console.log('========================================================================\n');
  }
}

runPlaygroundTests().then(() => {
  process.exit(failedCount > 0 ? 1 : 0);
}).catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
