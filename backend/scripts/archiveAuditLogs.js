/**
 * MaVi AI Interview — Audit Log Cold Storage CLI Utility
 * Workstream 4: Audit Log Retention & Cold Storage Archival
 *
 * Usage:
 *   node backend/scripts/archiveAuditLogs.js [options]
 *
 * Options:
 *   --cutoff-days <n>    Days of hot logs to retain (default: 90)
 *   --destination <path> Independent offsite cold storage destination directory
 *   --output-dir <path>  Specific output directory for archive
 *   --list               List all existing cold storage audit archives
 *   --verify <path>      Verify integrity and signature of a specific archive
 *   --search <term>      Search historical records across cold archives
 *   --enable-purge       Attempt hot storage record deletion (requires --confirm-purge)
 *   --confirm-purge <s>  Mandatory confirmation token: "CONFIRM_PURGE_HOT_AUDIT_LOGS_OLDER_THAN_<n>"
 *   --quiet              Suppress console logs
 */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
const envPath = path.resolve(__dirname, '../.env');
require('fs').existsSync(envPath) && dotenv.config({ path: envPath });

const auditArchiveService = require('../services/auditArchive.service');

async function main() {
  const args = process.argv.slice(2);

  // 1. Verify Mode
  const verifyIdx = args.indexOf('--verify');
  if (verifyIdx !== -1 && args[verifyIdx + 1]) {
    const targetDir = path.resolve(args[verifyIdx + 1]);
    console.log(`[VERIFY] Validating audit cold archive: ${targetDir}...`);
    const result = auditArchiveService.verifyArchive(targetDir);
    if (result.verified) {
      console.log(`\n=== ARCHIVE VERIFICATION: PASSED ===`);
      console.log(`Archive ID: ${result.archiveId}`);
      console.log(`HMAC Signature: VALID (Tamper-evident)`);
      console.log(`Audit Logs: ${result.fileChecks.auditLogs?.rowCount} rows (SHA-256 MATCH)`);
      console.log(`Security Audit Logs: ${result.fileChecks.securityAuditLogs?.rowCount} rows (SHA-256 MATCH)`);
      process.exit(0);
    } else {
      console.error(`\n=== ARCHIVE VERIFICATION: FAILED ===`);
      console.error(`Error: ${result.error}`);
      process.exit(1);
    }
  }

  // 2. List Mode
  if (args.includes('--list')) {
    console.log(`[LIST] Discovering cold storage audit archives...`);
    const archives = auditArchiveService.listArchives();
    console.log(`Found ${archives.length} archives:\n`);
    for (const a of archives) {
      console.log(`- ${a.archiveId}:`);
      console.log(`    Created: ${a.createdAt}`);
      console.log(`    Records: ${a.recordCounts.total} (${a.recordCounts.auditLogs} audit, ${a.recordCounts.securityAuditLogs} security)`);
      console.log(`    Range: ${a.dateRange.earliest} -> ${a.dateRange.latest}`);
      console.log(`    Signature: ${a.signatureValid ? 'VALID' : 'TAMPERED/INVALID'}`);
      console.log(`    Hot Purged: ${a.purgedFromHotStorage ? 'YES' : 'NO (Archive-Only)'}`);
    }
    process.exit(0);
  }

  // 3. Search Mode
  const searchIdx = args.indexOf('--search');
  if (searchIdx !== -1 && args[searchIdx + 1]) {
    const term = args[searchIdx + 1];
    console.log(`[SEARCH] Querying cold storage archives for "${term}"...`);
    const searchRes = await auditArchiveService.searchColdArchives({ search: term, limit: 10 });
    console.log(`\nMatched ${searchRes.totalFound} records across cold archives:\n`);
    for (const r of searchRes.results) {
      console.log(`[${r.created_at}] [${r._sourceTable}] Action: ${r.action || r.operation_type} | User: ${r.user_id || r.admin_id || 'System'} | IP: ${r.ip_address || 'N/A'}`);
    }
    process.exit(0);
  }

  // 4. Default: Run Archival Job
  let cutoffDays = 90;
  const cutoffIdx = args.indexOf('--cutoff-days');
  if (cutoffIdx !== -1 && args[cutoffIdx + 1]) {
    cutoffDays = parseInt(args[cutoffIdx + 1], 10);
  }

  let destination = null;
  const destIdx = args.indexOf('--destination');
  if (destIdx !== -1 && args[destIdx + 1]) {
    destination = path.resolve(args[destIdx + 1]);
  }

  let outputDir = null;
  const outIdx = args.indexOf('--output-dir');
  if (outIdx !== -1 && args[outIdx + 1]) {
    outputDir = path.resolve(args[outIdx + 1]);
  }

  const enablePurge = args.includes('--enable-purge');
  let confirmPurge = null;
  const confirmIdx = args.indexOf('--confirm-purge');
  if (confirmIdx !== -1 && args[confirmIdx + 1]) {
    confirmPurge = args[confirmIdx + 1];
  }

  const result = await auditArchiveService.archiveAuditLogs({
    cutoffDays,
    destination,
    outputDir,
    enablePurge,
    confirmPurge,
    quiet: args.includes('--quiet')
  });

  if (!result.archived) {
    console.log(`\n[AUDIT ARCHIVE] No historical records exceeded the ${cutoffDays}-day cutoff. Hot retention is up to date.`);
    process.exit(0);
  }

  console.log(`\n=== AUDIT ARCHIVE COMPLETED ===`);
  console.log(`Archive ID: ${result.archiveId}`);
  console.log(`Directory: ${result.archiveDir}`);
  console.log(`Audit Logs Archived: ${result.recordCounts.auditLogs}`);
  console.log(`Security Logs Archived: ${result.recordCounts.securityAuditLogs}`);
  console.log(`Hot Storage Purged: ${result.purged ? `YES (${result.purgedCount} rows)` : 'NO (Archive-Only Mode)'}`);
  if (result.offsite) {
    console.log(`Offsite Delivery: VERIFIED (${result.offsite.destination})`);
  }
  process.exit(0);
}

main().catch(err => {
  console.error(`\n[FATAL AUDIT ARCHIVE ERROR]`, err.message);
  process.exit(1);
});

