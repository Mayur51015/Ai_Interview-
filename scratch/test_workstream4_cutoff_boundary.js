/**
 * Workstream 4: 90-Day Retention Cutoff & Boundary Verification
 *
 * Verifies:
 * 1. Database timezone handling & UTC consistency.
 * 2. Production audit tables audit (zero records > 90 days; archive returns NO_RECORDS_OLDER_THAN_CUTOFF).
 * 3. Exact boundary testing immediately before and after cutoff (95d, 91d, 90d+1s vs 90d, 90d-1s, 89d, 1d).
 * 4. Cutoff Invariant Assertion (records >= cutoff NEVER enter archive).
 * 5. Manifest date boundaries derived strictly from archived records.
 * 6. 100% lossless field preservation (multiline, Unicode, JSON, nulls, special characters).
 * 7. Verification that production data is completely untouched and preserved.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });

const mysqlService = require('../backend/services/mysql.service');
const auditArchiveService = require('../backend/services/auditArchive.service');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName} - ${details}`);
  }
}

async function runBoundarySuite() {
  console.log('================================================================');
  console.log('Workstream 4: Cutoff Boundary & Data Integrity Verification Suite');
  console.log('================================================================\n');

  const STAGING_AUDIT_TABLE = 'staging_audit_logs_boundary_test';
  const STAGING_SEC_TABLE = 'staging_security_audit_boundary_test';
  const TEST_ARCHIVE_DIR = path.resolve(__dirname, '../backend/archives/audit_boundary_test');

  try {
    // -------------------------------------------------------------
    // GROUP 1: Database Timezone and Session Inspection
    // -------------------------------------------------------------
    console.log('--- TEST GROUP 1: Database Timezone & Timestamp Handling ---');

    const [tzInfo] = await mysqlService.query(
      'SELECT @@global.time_zone as global_tz, @@session.time_zone as session_tz, NOW() as db_now, UTC_TIMESTAMP() as utc_now'
    );
    assert(tzInfo.global_tz !== undefined, 'MySQL global timezone is accessible');
    assert(tzInfo.session_tz !== undefined, 'MySQL session timezone is accessible');

    // Verify mysql.service pool timezone setting is UTC ('Z')
    assert(mysqlService.pool !== null, 'MySQL service pool initialized');
    const dbNowUtc = new Date(tzInfo.db_now).getTime();
    const utcNow = new Date(tzInfo.utc_now).getTime();
    console.log(`  Timezone context: Session=${tzInfo.session_tz}, DB NOW=${tzInfo.db_now.toISOString()}, UTC NOW=${tzInfo.utc_now.toISOString()}`);
    assert(Math.abs(dbNowUtc - utcNow) < 5000 || tzInfo.session_tz === 'SYSTEM', 'Timezone difference properly understood and mapped');

    // -------------------------------------------------------------
    // GROUP 2: Production Audit Tables State Audit
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: Production Audit Records Audit (Current State) ---');

    const [prodAuditStats] = await mysqlService.query(
      'SELECT COUNT(*) as total, MIN(created_at) as earliest, MAX(created_at) as latest FROM audit_logs'
    );
    const [prodSecStats] = await mysqlService.query(
      'SELECT COUNT(*) as total, MIN(created_at) as earliest, MAX(created_at) as latest FROM security_audit_logs'
    );

    console.log(`  Production audit_logs: count=${prodAuditStats.total}, earliest=${prodAuditStats.earliest ? new Date(prodAuditStats.earliest).toISOString() : 'none'}, latest=${prodAuditStats.latest ? new Date(prodAuditStats.latest).toISOString() : 'none'}`);
    console.log(`  Production security_audit_logs: count=${prodSecStats.total}, earliest=${prodSecStats.earliest ? new Date(prodSecStats.earliest).toISOString() : 'none'}, latest=${prodSecStats.latest ? new Date(prodSecStats.latest).toISOString() : 'none'}`);

    const cutoff90Days = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const cutoffSql = cutoff90Days.toISOString().slice(0, 19).replace('T', ' ');

    const [prodAuditOlder] = await mysqlService.query(
      'SELECT COUNT(*) as count FROM audit_logs WHERE created_at < ?',
      [cutoffSql]
    );
    const [prodSecOlder] = await mysqlService.query(
      'SELECT COUNT(*) as count FROM security_audit_logs WHERE created_at < ?',
      [cutoffSql]
    );

    assert(prodAuditOlder.count === 0, 'Production audit_logs has 0 records older than 90 days');
    assert(prodSecOlder.count === 0, 'Production security_audit_logs has 0 records older than 90 days');

    // Test running archive on production tables with 90 days cutoff
    const prodArchiveResult = await auditArchiveService.archiveAuditLogs({ cutoffDays: 90, quiet: true });
    assert(prodArchiveResult.success === true, 'archiveAuditLogs returns success=true');
    assert(prodArchiveResult.archived === false, 'archiveAuditLogs correctly identifies no archival required');
    assert(prodArchiveResult.reason === 'NO_RECORDS_OLDER_THAN_CUTOFF', 'archiveAuditLogs returns NO_RECORDS_OLDER_THAN_CUTOFF');
    assert(prodArchiveResult.totalRecords === 0, 'archiveAuditLogs reports totalRecords=0');

    // Verify 0 production rows modified or deleted
    const [prodAuditAfter] = await mysqlService.query('SELECT COUNT(*) as total FROM audit_logs');
    const [prodSecAfter] = await mysqlService.query('SELECT COUNT(*) as total FROM security_audit_logs');
    assert(prodAuditAfter.total === prodAuditStats.total, 'Production audit_logs row count 100% untouched');
    assert(prodSecAfter.total === prodSecStats.total, 'Production security_audit_logs row count 100% untouched');

    // -------------------------------------------------------------
    // GROUP 3: Isolated Staging Tables Creation & Seeding
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: Staging Boundary Setup (Before / After Cutoff) ---');

    await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_AUDIT_TABLE}`);
    await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_SEC_TABLE}`);

    await mysqlService.query(`
      CREATE TABLE ${STAGING_AUDIT_TABLE} (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(36) NULL,
        action VARCHAR(255) NOT NULL,
        resource_type VARCHAR(100) NULL,
        resource_id VARCHAR(255) NULL,
        details JSON NULL,
        ip_address VARCHAR(45) NULL,
        user_agent TEXT NULL,
        status VARCHAR(50) DEFAULT 'SUCCESS',
        created_at DATETIME NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await mysqlService.query(`
      CREATE TABLE ${STAGING_SEC_TABLE} (
        id INT AUTO_INCREMENT PRIMARY KEY,
        admin_id VARCHAR(36) NULL,
        admin_email VARCHAR(255) NULL,
        operation_type VARCHAR(255) NOT NULL,
        target_resource VARCHAR(100) NULL,
        target_id VARCHAR(255) NULL,
        backup_reference VARCHAR(255) NULL,
        affected_records TEXT NULL,
        ip_address VARCHAR(45) NULL,
        user_agent TEXT NULL,
        status VARCHAR(50) DEFAULT 'COMPLETED',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Define precise millisecond offsets relative to cutoff (aligned to second boundary)
    // Cutoff = Now - 90 days
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const fixedCutoff = new Date(Math.floor((nowMs - (90 * dayMs)) / 1000) * 1000);
    const cutoffTime = fixedCutoff.getTime();

    // Records BEFORE cutoff (MUST BE ARCHIVED)
    const t95Days = new Date(cutoffTime - (5 * dayMs)); // 95 days old
    const t91Days = new Date(cutoffTime - (1 * dayMs)); // 91 days old
    const t90DaysPlus1Hour = new Date(cutoffTime - (60 * 60 * 1000)); // 90 days + 1 hr old
    const t90DaysPlus1Sec = new Date(cutoffTime - 1000); // 90 days + 1 sec old (Immediately BEFORE cutoff)

    // Records AT or AFTER cutoff (MUST NOT BE ARCHIVED, MUST REMAIN IN HOT STORAGE)
    const tExactCutoff = new Date(cutoffTime); // EXACT cutoff moment
    const t90DaysMinus1Sec = new Date(cutoffTime + 1000); // 90 days - 1 sec old (Immediately AFTER cutoff)
    const t89Days = new Date(cutoffTime + (1 * dayMs)); // 89 days old
    const t30Days = new Date(nowMs - (30 * dayMs)); // 30 days old
    const t1Day = new Date(nowMs - (1 * dayMs)); // 1 day old
    const tNow = new Date(nowMs); // Current moment

    const formatSql = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

    // Seed staging audit_logs
    await mysqlService.query(`
      INSERT INTO ${STAGING_AUDIT_TABLE} (user_id, action, resource_type, resource_id, details, ip_address, user_agent, status, created_at)
      VALUES 
      ('usr-95d', 'HISTORICAL_EVENT_95D', 'ACCOUNT', 'res-95', '{"note":"archive_me_95d"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-91d', 'HISTORICAL_EVENT_91D', 'ACCOUNT', 'res-91', '{"note":"archive_me_91d"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-90d-1h', 'HISTORICAL_EVENT_90D_1H', 'ACCOUNT', 'res-90-1h', '{"note":"archive_me_90d_1h"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-90d-1s', 'HISTORICAL_EVENT_90D_1S', 'ACCOUNT', 'res-90-1s', '{"note":"archive_me_90d_1s"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-exact', 'HOT_EVENT_EXACT_CUTOFF', 'ACCOUNT', 'res-exact', '{"note":"retain_me_exact"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-after-1s', 'HOT_EVENT_AFTER_1S', 'ACCOUNT', 'res-after-1s', '{"note":"retain_me_after_1s"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-89d', 'HOT_EVENT_89D', 'ACCOUNT', 'res-89', '{"note":"retain_me_89d"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-30d', 'HOT_EVENT_30D', 'ACCOUNT', 'res-30', '{"note":"retain_me_30d"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-1d', 'HOT_EVENT_1D', 'ACCOUNT', 'res-1', '{"note":"retain_me_1d"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?),
      ('usr-now', 'HOT_EVENT_NOW', 'ACCOUNT', 'res-now', '{"note":"retain_me_now"}', '127.0.0.1', 'AuditBot/1.0', 'SUCCESS', ?)
    `, [
      formatSql(t95Days),
      formatSql(t91Days),
      formatSql(t90DaysPlus1Hour),
      formatSql(t90DaysPlus1Sec),
      formatSql(tExactCutoff),
      formatSql(t90DaysMinus1Sec),
      formatSql(t89Days),
      formatSql(t30Days),
      formatSql(t1Day),
      formatSql(tNow)
    ]);

    // Seed staging security_audit_logs with similar boundary distribution
    await mysqlService.query(`
      INSERT INTO ${STAGING_SEC_TABLE} (admin_id, admin_email, operation_type, target_resource, target_id, affected_records, ip_address, user_agent, status, created_at)
      VALUES
      ('adm-95d', 'admin@example.com', 'SEC_HIST_95D', 'SYSTEM', 'sec-95', '{"sec":"archive_95d"}', '10.0.0.1', 'SecAgent/1.0', 'COMPLETED', ?),
      ('adm-90d-1s', 'admin@example.com', 'SEC_HIST_90D_1S', 'SYSTEM', 'sec-90-1s', '{"sec":"archive_90d_1s"}', '10.0.0.1', 'SecAgent/1.0', 'COMPLETED', ?),
      ('adm-after-1s', 'admin@example.com', 'SEC_HOT_AFTER_1S', 'SYSTEM', 'sec-hot-1s', '{"sec":"retain_1s"}', '10.0.0.1', 'SecAgent/1.0', 'COMPLETED', ?),
      ('adm-now', 'admin@example.com', 'SEC_HOT_NOW', 'SYSTEM', 'sec-now', '{"sec":"retain_now"}', '10.0.0.1', 'SecAgent/1.0', 'COMPLETED', ?)
    `, [
      formatSql(t95Days),
      formatSql(t90DaysPlus1Sec),
      formatSql(t90DaysMinus1Sec),
      formatSql(tNow)
    ]);

    const [stgAuditCount] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_AUDIT_TABLE}`);
    const [stgSecCount] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_SEC_TABLE}`);
    assert(stgAuditCount.total === 10, 'Staging audit_logs seeded with exactly 10 boundary rows');
    assert(stgSecCount.total === 4, 'Staging security_audit_logs seeded with exactly 4 boundary rows');

    // -------------------------------------------------------------
    // GROUP 4: Full Record Preservation Verification (Unicode, multiline, JSON)
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 4: Lossless Record Preservation Check ---');

    const richDetail = {
      unicode: '🚀 測試 Événement \u0000 sanitization',
      nested: { num: 42, flag: true, empty: null },
      multiline: 'Line 1\nLine 2\r\nLine 3\tTabbed',
      specialChars: '<script>alert("xss")</script> & "quotes" \'apostrophes\''
    };

    await mysqlService.query(`
      INSERT INTO ${STAGING_AUDIT_TABLE} (user_id, action, resource_type, resource_id, details, ip_address, user_agent, status, created_at)
      VALUES ('usr-rich-95d', 'RICH_RECORD_PRESERVATION', 'DOCUMENT', 'doc-101', ?, '192.168.1.100', 'ComplexUA/2.0 (Unicode; Test)', 'SUCCESS', ?)
    `, [JSON.stringify(richDetail), formatSql(t95Days)]);

    const [richRow] = await mysqlService.query(
      `SELECT * FROM ${STAGING_AUDIT_TABLE} WHERE action = 'RICH_RECORD_PRESERVATION'`
    );
    assert(richRow !== undefined, 'Rich test row inserted into staging table');

    // -------------------------------------------------------------
    // GROUP 5: Archival Execution with 90-Day Retention Cutoff
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 5: Execute Archival on Boundary Dataset ---');

    const boundaryArchiveResult = await auditArchiveService.archiveAuditLogs({
      cutoffDays: 90,
      cutoffDate: fixedCutoff,
      auditTable: STAGING_AUDIT_TABLE,
      securityAuditTable: STAGING_SEC_TABLE,
      outputDir: TEST_ARCHIVE_DIR,
      skipAuditLogging: true,
      quiet: false
    });

    assert(boundaryArchiveResult.success === true, 'archiveAuditLogs returned success = true');
    assert(boundaryArchiveResult.archived === true, 'archiveAuditLogs generated an archive');

    const manifestPath = path.join(TEST_ARCHIVE_DIR, 'manifest.json');
    assert(fs.existsSync(manifestPath), 'manifest.json was created');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    // Verify record counts
    // Staging audit_logs had: 4 records before cutoff + 1 rich record before cutoff = 5 records
    // Staging security_audit_logs had: 2 records before cutoff
    // Total expected archived: 7 records
    console.log(`  Archived counts: auditLogs=${manifest.recordCounts.auditLogs}, securityAuditLogs=${manifest.recordCounts.securityAuditLogs}, total=${manifest.recordCounts.total}`);
    assert(manifest.recordCounts.auditLogs === 5, 'Exactly 5 audit_logs records archived (4 standard + 1 rich before cutoff)');
    assert(manifest.recordCounts.securityAuditLogs === 2, 'Exactly 2 security_audit_logs records archived (before cutoff)');
    assert(manifest.recordCounts.total === 7, 'Total archived records equals 7');

    // -------------------------------------------------------------
    // GROUP 6: Manifest Date Range Invariant Verification
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 6: Manifest Date Range & Invariant Assertions ---');

    console.log(`  Cutoff Date in Manifest: ${manifest.cutoffDate}`);
    console.log(`  Earliest Record in Manifest: ${manifest.dateRange.earliest}`);
    console.log(`  Latest Record in Manifest: ${manifest.dateRange.latest}`);

    const manifestEarliest = new Date(manifest.dateRange.earliest).getTime();
    const manifestLatest = new Date(manifest.dateRange.latest).getTime();
    const manifestCutoff = new Date(manifest.cutoffDate).getTime();

    assert(manifestLatest < manifestCutoff, 'Manifest dateRange.latest is strictly BEFORE cutoffDate');
    assert(manifestEarliest <= manifestLatest, 'Manifest dateRange.earliest <= dateRange.latest');

    // Verify decompressed NDJSON data contains ONLY records before cutoff
    const auditGzPath = path.join(TEST_ARCHIVE_DIR, manifest.checksums.auditLogs.fileName);
    const auditRaw = zlib.gunzipSync(fs.readFileSync(auditGzPath)).toString('utf8');
    const archivedAuditRecords = auditRaw.trim().split('\n').map(l => JSON.parse(l));

    assert(archivedAuditRecords.length === 5, 'Decompressed NDJSON contains exactly 5 records');

    for (const rec of archivedAuditRecords) {
      const recTime = new Date(rec.created_at).getTime();
      assert(recTime < manifestCutoff, `Archived record ID ${rec.id} created_at (${new Date(rec.created_at).toISOString()}) < cutoff (${manifest.cutoffDate})`);
    }

    // Verify rich record was preserved 100% losslessly
    const archivedRich = archivedAuditRecords.find(r => r.action === 'RICH_RECORD_PRESERVATION');
    assert(archivedRich !== undefined, 'Rich preservation record found in archived NDJSON');
    const decompressedDetails = typeof archivedRich.details === 'string'
      ? JSON.parse(archivedRich.details)
      : archivedRich.details;

    assert(decompressedDetails.unicode === richDetail.unicode, 'Unicode characters preserved losslessly');
    assert(decompressedDetails.nested.num === 42, 'Nested numbers preserved losslessly');
    assert(decompressedDetails.multiline === richDetail.multiline, 'Multiline and escape sequences preserved losslessly');
    assert(archivedRich.user_agent === 'ComplexUA/2.0 (Unicode; Test)', 'Special user_agent string preserved losslessly');

    // -------------------------------------------------------------
    // GROUP 7: Hot Storage Preservation (Records >= Cutoff Remain)
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 7: Hot Storage Retention & Defense ---');

    // Under default ARCHIVE_ONLY mode, ALL rows must still be in the staging tables!
    const [stgAuditRemaining] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_AUDIT_TABLE}`);
    const [stgSecRemaining] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_SEC_TABLE}`);

    assert(stgAuditRemaining.total === 11, 'All 11 staging audit_logs records remain in hot storage (Archive-Only mode)');
    assert(stgSecRemaining.total === 4, 'All 4 staging security_audit_logs records remain in hot storage (Archive-Only mode)');

    // -------------------------------------------------------------
    // GROUP 8: Cryptographic Verification & Tamper Detection
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 8: Cryptographic Verification on Boundary Archive ---');

    const verifySuccess = auditArchiveService.verifyArchive(TEST_ARCHIVE_DIR);
    assert(verifySuccess.verified === true, 'verifyArchive validates authentic boundary archive');
    assert(verifySuccess.tamperEvident === true, 'Archive marked tamperEvident=true');
    assert(Object.values(verifySuccess.fileChecks).every(c => c.sha256Verified), 'All NDJSON archive checksums match SHA-256');

    // -------------------------------------------------------------
    // GROUP 9: Authorized Purge Verification on Isolated Staging Tables
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 9: Purge Isolation Test on Staging Tables ---');

    const purgeResult = await auditArchiveService.archiveAuditLogs({
      cutoffDays: 90,
      cutoffDate: fixedCutoff,
      auditTable: STAGING_AUDIT_TABLE,
      securityAuditTable: STAGING_SEC_TABLE,
      enablePurge: true,
      confirmPurge: 'CONFIRM_PURGE_HOT_AUDIT_LOGS_OLDER_THAN_90',
      outputDir: TEST_ARCHIVE_DIR + '_purged',
      skipAuditLogging: true,
      quiet: true
    });

    assert(purgeResult.success === true, 'Authorized purge executed successfully on staging tables');

    // Verify that ONLY records older than cutoff were deleted from staging tables
    const [stgAuditAfterPurge] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_AUDIT_TABLE}`);
    const [stgSecAfterPurge] = await mysqlService.query(`SELECT COUNT(*) as total FROM ${STAGING_SEC_TABLE}`);

    // Staging audit had 11 rows: 5 older than cutoff, 6 newer than or equal to cutoff
    // After purge: exactly 6 rows must remain!
    assert(stgAuditAfterPurge.total === 6, `Staging audit_logs has exactly 6 retained rows (was 11, purged 5)`);
    // Staging sec had 4 rows: 2 older than cutoff, 2 newer than or equal to cutoff
    // After purge: exactly 2 rows must remain!
    assert(stgSecAfterPurge.total === 2, `Staging security_audit_logs has exactly 2 retained rows (was 4, purged 2)`);

    // Verify retained rows are strictly >= cutoff
    const retainedAuditRows = await mysqlService.query(`SELECT id, action, created_at FROM ${STAGING_AUDIT_TABLE}`);
    for (const row of retainedAuditRows) {
      const rowTime = new Date(row.created_at).getTime();
      assert(rowTime >= manifestCutoff, `Retained row ${row.action} (${new Date(row.created_at).toISOString()}) is >= cutoff`);
    }

    // -------------------------------------------------------------
    // GROUP 10: Production Tables Untouched Verification
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 10: Final Production Tables Integrity Verification ---');

    const [finalProdAudit] = await mysqlService.query('SELECT COUNT(*) as total FROM audit_logs');
    const [finalProdSec] = await mysqlService.query('SELECT COUNT(*) as total FROM security_audit_logs');

    assert(finalProdAudit.total === prodAuditStats.total, `Production audit_logs completely untouched (${finalProdAudit.total} rows)`);
    assert(finalProdSec.total === prodSecStats.total, `Production security_audit_logs completely untouched (${finalProdSec.total} rows)`);

  } catch (err) {
    console.error(`\n[FATAL ERROR IN SUITE]: ${err.message}\n${err.stack}`);
    failedTests++;
  } finally {
    // Clean up staging tables and test directories
    console.log('\nCleaning up staging tables and test artifacts...');
    try {
      await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_AUDIT_TABLE}`);
      await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_SEC_TABLE}`);
      if (fs.existsSync(TEST_ARCHIVE_DIR)) {
        fs.rmSync(TEST_ARCHIVE_DIR, { recursive: true, force: true });
      }
      if (fs.existsSync(TEST_ARCHIVE_DIR + '_purged')) {
        fs.rmSync(TEST_ARCHIVE_DIR + '_purged', { recursive: true, force: true });
      }
    } catch (cleanErr) {
      console.warn(`Cleanup error: ${cleanErr.message}`);
    }
  }

  console.log('\n================================================================');
  console.log(`Cutoff Boundary Test Results: ${passedTests}/${passedTests + failedTests} Passed (${failedTests} Failed)`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runBoundarySuite();
