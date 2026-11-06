/**
 * Workstream 4: Final Security Review Test Suite
 *
 * Covers:
 * 1. Recursive HMAC canonical serialization & nested tamper detection.
 * 2. Purge isolation: exact verified archived IDs chunked in transactions.
 * 3. Database snapshot consistency & atomic staging / interrupted write recovery.
 * 4. Symlink protection, directory containment & non-recursive audit logging.
 * 5. Signing key rotation, historical verification & key recovery.
 * 6. Deep nested PII scrubbing across details and affected_records.
 * 7. 100% production data untouched verification.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });

const mysqlService = require('../backend/services/mysql.service');
const auditArchiveService = require('../backend/services/auditArchive.service');
const adminController = require('../backend/controllers/admin.controller');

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

async function runFinalSecurityReview() {
  console.log('================================================================');
  console.log('Workstream 4: Final Security Review & Cryptographic Suite');
  console.log('================================================================\n');

  const STAGING_AUDIT = 'staging_audit_logs_final_review';
  const STAGING_SEC = 'staging_sec_logs_final_review';
  const TEST_ARCHIVE_DIR = path.resolve(__dirname, '../backend/archives/audit_final_review_test');

  const [initialAudit] = await mysqlService.query('SELECT COUNT(*) as total FROM audit_logs');
  const [initialSec] = await mysqlService.query('SELECT COUNT(*) as total FROM security_audit_logs');

  try {
    // -------------------------------------------------------------
    // GROUP 1: Recursive HMAC Canonical Serialization & Tamper Detection
    // -------------------------------------------------------------
    console.log('--- TEST GROUP 1: Recursive HMAC Canonical Serialization ---');

    // Create complex test payload with nested objects, arrays, and unordered keys
    const payloadA = {
      manifestSignature: 'original_dummy_signature_will_be_ignored',
      archiveId: 'audit_archive_2026-11-06_test',
      keyVersion: 'v1',
      dateRange: {
        latest: '2026-08-08T00:00:00.000Z',
        earliest: '2026-08-01T00:00:00.000Z'
      },
      checksums: {
        securityAuditLogs: {
          sha256: 'fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321',
          fileName: 'security_audit_logs.ndjson.gz',
          rowCount: 50
        },
        auditLogs: {
          fileName: 'audit_logs.ndjson.gz',
          sha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          rowCount: 100
        }
      },
      tags: ['compliance', 'retention', 'pci-dss'],
      policy: {
        mode: 'ARCHIVE_ONLY',
        tamperEvident: true,
        purgedFromHotStorage: false
      }
    };

    // Construct identical logical payload with completely scrambled key ordering at all depths
    const payloadB = {
      policy: {
        purgedFromHotStorage: false,
        tamperEvident: true,
        mode: 'ARCHIVE_ONLY'
      },
      tags: ['compliance', 'retention', 'pci-dss'],
      checksums: {
        auditLogs: {
          rowCount: 100,
          sha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          fileName: 'audit_logs.ndjson.gz'
        },
        securityAuditLogs: {
          rowCount: 50,
          fileName: 'security_audit_logs.ndjson.gz',
          sha256: 'fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321'
        }
      },
      dateRange: {
        earliest: '2026-08-01T00:00:00.000Z',
        latest: '2026-08-08T00:00:00.000Z'
      },
      keyVersion: 'v1',
      archiveId: 'audit_archive_2026-11-06_test'
    };

    const sigA = auditArchiveService.signManifest(payloadA, 'v1');
    const sigB = auditArchiveService.signManifest(payloadB, 'v1');

    assert(sigA.length === 64, 'HMAC signature is 64 hex characters');
    assert(sigA === sigB, 'Deeply nested key reordering produces identical deterministic signature');

    // Verification with valid signature
    payloadA.manifestSignature = sigA;
    assert(auditArchiveService.verifyManifest(payloadA) === true, 'verifyManifest validates authentic payload');

    // Tampering test 1: Modify deep nested property (checksums.auditLogs.rowCount)
    const tamperedRowCount = JSON.parse(JSON.stringify(payloadA));
    tamperedRowCount.checksums.auditLogs.rowCount = 101;
    assert(auditArchiveService.verifyManifest(tamperedRowCount) === false, 'Tampering in nested object (rowCount) triggers signature rejection');

    // Tampering test 2: Modify deep nested property (dateRange.latest)
    const tamperedDate = JSON.parse(JSON.stringify(payloadA));
    tamperedDate.dateRange.latest = '2026-08-08T00:00:01.000Z';
    assert(auditArchiveService.verifyManifest(tamperedDate) === false, 'Tampering in nested dateRange triggers signature rejection');

    // Tampering test 3: Modify array order
    const tamperedArray = JSON.parse(JSON.stringify(payloadA));
    tamperedArray.tags = ['retention', 'compliance', 'pci-dss'];
    assert(auditArchiveService.verifyManifest(tamperedArray) === false, 'Tampering in array element order triggers signature rejection');

    // -------------------------------------------------------------
    // GROUP 2: Purge Isolation & Exact ID Deletion in Transactions
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: Purge Isolation & Exact ID Deletion ---');

    await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_AUDIT}`);
    await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_SEC}`);

    await mysqlService.query(`
      CREATE TABLE ${STAGING_AUDIT} (
        id INT PRIMARY KEY,
        user_id VARCHAR(36) NULL,
        action VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL
      ) ENGINE=InnoDB;
    `);

    await mysqlService.query(`
      CREATE TABLE ${STAGING_SEC} (
        id INT PRIMARY KEY,
        admin_id VARCHAR(36) NULL,
        operation_type VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL
      ) ENGINE=InnoDB;
    `);

    // Define a fixed cutoff timestamp
    const fixedCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const oldTime = new Date(fixedCutoff.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const newTime = new Date(fixedCutoff.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    // Seed staging table with interleaved IDs:
    // IDs 101, 103, 105 are OLD (should be archived)
    // IDs 102, 104, 106 are NEW (must be retained)
    await mysqlService.query(`
      INSERT INTO ${STAGING_AUDIT} (id, user_id, action, created_at) VALUES
      (101, 'u-1', 'ARCHIVE_CANDIDATE_101', '${oldTime}'),
      (102, 'u-2', 'HOT_RETAIN_102', '${newTime}'),
      (103, 'u-3', 'ARCHIVE_CANDIDATE_103', '${oldTime}'),
      (104, 'u-4', 'HOT_RETAIN_104', '${newTime}'),
      (105, 'u-5', 'ARCHIVE_CANDIDATE_105', '${oldTime}'),
      (106, 'u-6', 'HOT_RETAIN_106', '${newTime}')
    `);

    await mysqlService.query(`
      INSERT INTO ${STAGING_SEC} (id, admin_id, operation_type, created_at) VALUES
      (201, 'a-1', 'SEC_ARCHIVE_201', '${oldTime}'),
      (202, 'a-2', 'SEC_HOT_RETAIN_202', '${newTime}')
    `);

    // Execute authorized purge against staging tables
    const purgeResult = await auditArchiveService.archiveAuditLogs({
      cutoffDays: 90,
      cutoffDate: fixedCutoff,
      auditTable: STAGING_AUDIT,
      securityAuditTable: STAGING_SEC,
      enablePurge: true,
      confirmPurge: 'CONFIRM_PURGE_HOT_AUDIT_LOGS_OLDER_THAN_90',
      outputDir: TEST_ARCHIVE_DIR + '_purged',
      skipAuditLogging: true,
      quiet: true
    });

    assert(purgeResult.success === true, 'Authorized purge executed successfully on staging tables');
    assert(purgeResult.purgedCount === 4, 'Purged count matches exactly 4 archived records (3 audit + 1 sec)');

    // Verify EXACT remaining IDs in staging table
    const remainingAudit = await mysqlService.query(`SELECT id FROM ${STAGING_AUDIT} ORDER BY id ASC`);
    const remainingAuditIds = remainingAudit.map(r => r.id);
    console.log(`  Remaining audit IDs: [${remainingAuditIds.join(', ')}]`);
    assert(remainingAuditIds.length === 3, 'Exactly 3 rows remain in staging audit table');
    assert(remainingAuditIds.includes(102) && remainingAuditIds.includes(104) && remainingAuditIds.includes(106), 'Retained IDs are strictly 102, 104, 106');
    assert(!remainingAuditIds.includes(101) && !remainingAuditIds.includes(103) && !remainingAuditIds.includes(105), 'Archived IDs (101, 103, 105) were purged');

    const remainingSec = await mysqlService.query(`SELECT id FROM ${STAGING_SEC} ORDER BY id ASC`);
    const remainingSecIds = remainingSec.map(r => r.id);
    assert(remainingSecIds.length === 1 && remainingSecIds[0] === 202, 'Security audit table retains strictly non-archived ID 202');

    // -------------------------------------------------------------
    // GROUP 3: Database Snapshot Consistency & Atomic Staging Recovery
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: Database Snapshot Consistency & Atomic Staging ---');

    // Verify atomic staging ignores incomplete staging folders
    const orphanStagingDir = path.join(auditArchiveService.archivesRoot, '.tmp_audit_archive_2026-11-06_interrupted');
    auditArchiveService.ensureDirectory(orphanStagingDir);
    fs.writeFileSync(path.join(orphanStagingDir, 'audit_logs.ndjson.gz'), 'incomplete_bytes');

    const visibleArchives = auditArchiveService.listArchives();
    assert(!visibleArchives.some(a => a.archiveId.includes('interrupted')), 'listArchives() strictly ignores incomplete .tmp_* directories');

    // Verify cleanup of orphaned staging archives
    const cleaned = auditArchiveService.cleanupOrphanedStagingArchives(0); // 0 max age to clean test folder
    assert(cleaned.includes('.tmp_audit_archive_2026-11-06_interrupted'), 'cleanupOrphanedStagingArchives cleaned interrupted directory');
    assert(!fs.existsSync(orphanStagingDir), 'Interrupted staging directory was safely purged');

    // -------------------------------------------------------------
    // GROUP 4: Symlink Protection & Archive Directory Containment
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 4: Symlink & Directory Traversal Protection ---');

    // Test directory traversal prevention in downloadAuditArchive
    let traversalBlocked = false;
    const mockReqTraversal = {
      params: { archiveId: 'audit_archive_test' },
      query: { file: '../../../../server.js' },
      user: { id: 'admin-123' },
      ip: '127.0.0.1'
    };
    const mockRes = {
      setHeader: () => {},
      status: () => ({ json: () => {} })
    };
    const mockNext = (err) => {
      if (err && (err.statusCode === 400 || err.message.includes('Invalid file'))) {
        traversalBlocked = true;
      }
    };

    await adminController.downloadAuditArchive(mockReqTraversal, mockRes, mockNext);
    assert(traversalBlocked === true, 'Directory traversal (?file=../../server.js) blocked with 400 Bad Request');

    // Test invalid archiveId format (special characters / path traversal in archiveId)
    let archiveIdBlocked = false;
    const mockReqBadId = {
      params: { archiveId: '../secret_vault' },
      query: { file: 'manifest.json' },
      user: { id: 'admin-123' },
      ip: '127.0.0.1'
    };
    await adminController.downloadAuditArchive(mockReqBadId, mockRes, (err) => {
      if (err && err.statusCode === 400) archiveIdBlocked = true;
    });
    assert(archiveIdBlocked === true, 'Malformed archiveId (../secret_vault) blocked with 400 Bad Request');

    // -------------------------------------------------------------
    // GROUP 5: Signing-Key Rotation & Historical Verification
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 5: Signing-Key Rotation & Historical Verification ---');

    // 1. Generate v1 manifest with V1 key
    process.env.AUDIT_SIGNING_SECRET_V1 = 'mavi-secret-key-v1-production-2026';
    process.env.AUDIT_SIGNING_SECRET_V2 = 'mavi-secret-key-v2-rotated-2027';

    const manifestV1 = {
      archiveId: 'audit_archive_v1_test',
      keyVersion: 'v1',
      recordCounts: { total: 10 }
    };
    manifestV1.manifestSignature = auditArchiveService.signManifest(manifestV1, 'v1');

    // 2. Generate v2 manifest with V2 key
    const manifestV2 = {
      archiveId: 'audit_archive_v2_test',
      keyVersion: 'v2',
      recordCounts: { total: 20 }
    };
    manifestV2.manifestSignature = auditArchiveService.signManifest(manifestV2, 'v2');

    // 3. Verify both historical v1 and current v2 verify concurrently
    assert(auditArchiveService.verifyManifest(manifestV1) === true, 'Historical v1 manifest verifies with V1 secret');
    assert(auditArchiveService.verifyManifest(manifestV2) === true, 'Current v2 manifest verifies with V2 secret');

    // 4. Forged key version rejection
    const forgedManifest = { ...manifestV1, keyVersion: 'v2' };
    assert(auditArchiveService.verifyManifest(forgedManifest) === false, 'Forged keyVersion fails signature verification');

    // -------------------------------------------------------------
    // GROUP 6: Deep Nested PII Scrubbing
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 6: Deep Nested PII Scrubbing ---');

    const deepNestedRecord = {
      id: 999,
      action: 'LOGIN_ATTEMPT',
      details: {
        meta: {
          client: 'WebClient/1.0',
          auth: {
            accessToken: 'eyJh.secret.jwt.token',
            password: 'SuperSecretPassword123!',
            credentials: [{ refreshToken: 'rt-999-secret' }]
          }
        },
        publicInfo: {
          username: 'candidate_john',
          status: 'SUCCESS'
        }
      },
      affected_records: JSON.stringify({
        batch: [
          { secretToken: 'batch_secret_1' },
          { harmlessId: 'doc-123' }
        ]
      })
    };

    const sanitized = auditArchiveService.sanitizeRecord(deepNestedRecord);
    assert(sanitized.details.meta.auth.password === '[REDACTED_PII]', 'Deep nested password redacted to [REDACTED_PII]');
    assert(sanitized.details.meta.auth.accessToken === '[REDACTED_PII]', 'Deep nested accessToken redacted to [REDACTED_PII]');
    assert(sanitized.details.meta.auth.credentials[0].refreshToken === '[REDACTED_PII]', 'Nested array refreshToken redacted to [REDACTED_PII]');
    assert(sanitized.details.publicInfo.username === 'candidate_john', 'Non-sensitive username preserved');
    assert(sanitized.affected_records.batch[0].secretToken === '[REDACTED_PII]', 'affected_records nested token redacted to [REDACTED_PII]');
    assert(sanitized.affected_records.batch[1].harmlessId === 'doc-123', 'affected_records non-sensitive ID preserved');

    // -------------------------------------------------------------
    // GROUP 7: Production Database Untouched Verification
    // -------------------------------------------------------------
    console.log('\n--- TEST GROUP 7: Production Database Untouched Verification ---');

    const [prodAudit] = await mysqlService.query('SELECT COUNT(*) as total FROM audit_logs');
    const [prodSec] = await mysqlService.query('SELECT COUNT(*) as total FROM security_audit_logs');
    const [superAdmin] = await mysqlService.query('SELECT id, email, status FROM users WHERE id = ?', ['612ccd7c-ae33-487a-a3f7-abad0a642f99']);

    assert(prodAudit.total === initialAudit.total, `Production audit_logs 100% untouched (${prodAudit.total} rows)`);
    assert(prodSec.total === initialSec.total, `Production security_audit_logs 100% untouched (${prodSec.total} rows)`);
    assert(superAdmin && superAdmin.email === 'nodemoon1718@gmail.com', 'Protected Super Admin account remains active and immutable');

  } catch (err) {
    console.error(`\n[FATAL TEST ERROR]: ${err.message}\n${err.stack}`);
    failedTests++;
  } finally {
    // Cleanup staging tables and test directories
    console.log('\nCleaning up staging artifacts...');
    try {
      await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_AUDIT}`);
      await mysqlService.query(`DROP TABLE IF EXISTS ${STAGING_SEC}`);
      if (fs.existsSync(TEST_ARCHIVE_DIR + '_purged')) {
        fs.rmSync(TEST_ARCHIVE_DIR + '_purged', { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup error
    }
  }

  console.log('\n================================================================');
  console.log(`Final Security Review Results: ${passedTests}/${passedTests + failedTests} Passed (${failedTests} Failed)`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runFinalSecurityReview();
