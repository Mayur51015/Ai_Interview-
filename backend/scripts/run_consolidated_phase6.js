const { spawn } = require('child_process');
const path = require('path');

const suites = [
  { name: 'Phase 6.1: Capabilities & Roles', script: 'test_phase6_1_capabilities.js' },
  { name: 'Phase 6.2: Booking Concurrency', script: 'test_phase6_2_booking_concurrency.js' },
  { name: 'Phase 6.3: Live Room Security', script: 'test_phase6_3_live_room_security.js' },
  { name: 'Phase 6.3.1: Security Hardening', script: 'test_phase6_3_1_security_hardening.js' },
  { name: 'Phase 6.3.2: Reliability & Sockets', script: 'test_phase6_3_2_reliability.js' },
  { name: 'Phase 6.4: Human Scorecard & Dual Synthesis', script: 'test_phase6_4_human_scorecard.js' },
  { name: 'Phase 6.5: Reviewer Audit & Dispute Resolution', script: 'test_phase6_5_reviewer_audit.js' },
  { name: 'Phase 6.5.1: Immutable Audit Trail & Integrity', script: 'test_phase6_5_1_audit_integrity.js' },
  { name: 'Phase 6.5.2: Audit Concurrency & Privilege Isolation', script: 'test_phase6_5_2_concurrency_and_privileges.js' },
  { name: 'Phase 6.5.3: Audit Reliability & Production Readiness', script: 'test_phase6_5_3_audit_reliability.js' },
];

function runScript(script) {
  return new Promise((resolve) => {
    const fullPath = path.join(__dirname, script);
    const proc = spawn('node', [fullPath], { stdio: 'inherit', shell: true });
    proc.on('close', (code) => {
      resolve({ script, exitCode: code });
    });
  });
}

async function main() {
  console.log('========================================================================');
  console.log('       MAVI AI INTERVIEW PLATFORM — FULL CONSOLIDATED PHASE 6 SUITE     ');
  console.log('========================================================================\n');

  const results = [];
  for (const suite of suites) {
    console.log(`\n>>> STARTING: ${suite.name} (${suite.script})`);
    const startTime = Date.now();
    const res = await runScript(suite.script);
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    results.push({ ...suite, exitCode: res.exitCode, duration });
    console.log(`>>> FINISHED: ${suite.name} — Exit: ${res.exitCode} (${duration}s)\n`);
  }

  console.log('\n========================================================================');
  console.log('                   CONSOLIDATED TEST EXECUTION MATRIX                   ');
  console.log('========================================================================');
  let allPassed = true;
  for (const r of results) {
    const status = r.exitCode === 0 ? '✓ PASSED' : '✗ FAILED';
    if (r.exitCode !== 0) allPassed = false;
    console.log(`  ${status.padEnd(10)} | ${r.duration.padStart(5)}s | ${r.name}`);
  }
  console.log('========================================================================');
  console.log(`OVERALL STATUS: ${allPassed ? 'ALL SUITES PASSED' : 'SOME SUITES FAILED'}`);
  console.log('========================================================================\n');

  process.exit(allPassed ? 0 : 1);
}

main();
