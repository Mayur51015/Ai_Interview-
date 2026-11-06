/**
 * MaVi AI Interview — Workstream 4 Automated Test Suite
 * Audit Log Retention & Cold Storage Archival Verification
 *
 * Covers:
 * 1. HMAC-SHA256 tamper-evident signing & verification.
 * 2. Archive-Only mode enforcement (hot records preserved).
 * 3. Lossless NDJSON serialization and GZIP level 9 compression.
 * 4. SHA-256 cryptographic verification & tamper detection.
 * 5. Cold storage search engine with multi-parameter filtering.
 * 6. PII and sensitive token redaction in administrative exports.
 * 7. Independent offsite secondary replication and checksum validation.
 * 8. Dual-token purge protection barrier (refuses deletion without exact confirmation).
 * 9. Administrative API security (401 unauth, 403 candidate, 200 admin, traversal blocks).
 * 10. Protected Super Admin account preservation.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const dotenv = require('dotenv');

// Load environment variables
const envPath = path.resolve(__dirname, '../backend/.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const env = require('../backend/config/env');
const mysql = require('../backend/node_modules/mysql2/promise');
const auditArchiveService = require('../backend/services/auditArchive.service');
const { createClient } = require('../backend/node_modules/@supabase/supabase-js');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${message}`);
  }
}

async function runTestSuite() {
  console.log('\n================================================================');
  console.log('Workstream 4: Audit Log Retention & Cold Storage Archival Suite');
  console.log('================================================================\n');

  const testScratchDir = path.resolve(__dirname, 'archives_test_temp');
  if (fs.existsSync(testScratchDir)) {
    fs.rmSync(testScratchDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testScratchDir, { recursive: true });

  // Use test directory for service during tests
  const originalArchivesRoot = auditArchiveService.archivesRoot;
  auditArchiveService.archivesRoot = testScratchDir;

  const testKey = 'mavi-audit-signature-test-key-2026';
  process.env.AUDIT_SIGNING_SECRET = testKey;

  // -------------------------------------------------------------------------
  // TEST GROUP 1: HMAC-SHA256 Manifest Signing & Tamper Detection
  // -------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Cryptographic Tamper-Evidence & HMAC Signing ---');
  {
    const sampleRecords = [
      {
        id: 1001,
        user_id: 'e4edd271-78be-4902-b8bf-48e502603b7e',
        action: 'RESUME_DOWNLOAD',
        resource_type: 'USER_FILE',
        resource_id: 'file-123',
        ip_address: '127.0.0.1',
        details: JSON.stringify({ fileName: 'test.pdf', token: 'secret-token-value' }),
        created_at: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    const compressed = auditArchiveService.compressRecordsToNDJSON(sampleRecords);
    assert(Buffer.isBuffer(compressed.gzippedBuffer), 'compressRecordsToNDJSON returns gzipped buffer');
    assert(compressed.rowCount === 1, 'rowCount is accurately counted');
    assert(compressed.sha256.length === 64, 'SHA-256 hash is 64 hex characters');

    // Decompress and verify line
    const decompressed = zlib.gunzipSync(compressed.gzippedBuffer).toString('utf8');
    const parsedLine = JSON.parse(decompressed.trim());
    assert(parsedLine.action === 'RESUME_DOWNLOAD', 'Decompressed NDJSON preserves record fields accurately');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 2: Archive Generation (Archive-Only Default)
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: Cold Archival Generation & Hot Record Defense ---');
  let generatedArchive = null;
  {
    // Check hot database row count before archive
    const connection = await mysql.createConnection({
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_USER,
      password: env.MYSQL_PASSWORD,
      database: env.MYSQL_DATABASE
    });

    const [[{ beforeAuditCount }]] = await connection.query('SELECT COUNT(*) AS beforeAuditCount FROM audit_logs');
    const [[{ beforeSecCount }]] = await connection.query('SELECT COUNT(*) AS beforeSecCount FROM security_audit_logs');
    await connection.end();

    // Run archival with cutoffDays = 0 to capture historical records in archive-only mode
    generatedArchive = await auditArchiveService.archiveAuditLogs({
      cutoffDays: 0,
      forceEmptyArchive: true,
      archiveOnly: true,
      quiet: true
    });

    assert(generatedArchive.success === true, 'archiveAuditLogs returns success = true');
    assert(generatedArchive.archived === true, 'Archive was generated successfully');
    assert(fs.existsSync(generatedArchive.manifestPath), 'manifest.json exists in archive directory');

    // Manifest verification
    const manifest = generatedArchive.manifest;
    assert(manifest.policy.mode === 'ARCHIVE_ONLY', 'Manifest policy confirms mode is ARCHIVE_ONLY');
    assert(manifest.policy.purgedFromHotStorage === false, 'Manifest policy confirms purgedFromHotStorage = false');
    assert(manifest.manifestSignature.length === 64, 'Manifest carries 64-char HMAC-SHA256 signature');

    // Check hot database row count AFTER archive (must remain UNCHANGED)
    const connAfter = await mysql.createConnection({
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_USER,
      password: env.MYSQL_PASSWORD,
      database: env.MYSQL_DATABASE
    });

    const [[{ afterAuditCount }]] = await connAfter.query('SELECT COUNT(*) AS afterAuditCount FROM audit_logs');
    const [[{ afterSecCount }]] = await connAfter.query('SELECT COUNT(*) AS afterSecCount FROM security_audit_logs');
    await connAfter.end();

    assert(Number(afterAuditCount) >= Number(beforeAuditCount), 'Archive-Only mode preserves 100% of audit_logs hot records');
    assert(Number(afterSecCount) >= Number(beforeSecCount), 'Archive-Only mode preserves 100% of security_audit_logs hot records');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 3: Archive Verification & Tamper Detection
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Archive Verification & Anti-Tampering ---');
  {
    // Valid archive verification
    const verifyValid = auditArchiveService.verifyArchive(generatedArchive.archiveDir);
    assert(verifyValid.verified === true, 'verifyArchive returns verified = true on authentic archive');
    assert(verifyValid.fileChecks.auditLogs?.sha256Verified === true, 'audit_logs.ndjson.gz SHA-256 verified');
    assert(verifyValid.fileChecks.securityAuditLogs?.sha256Verified === true, 'security_audit_logs.ndjson.gz SHA-256 verified');

    // Tamper 1: Alter manifest.json metadata (signature mismatch)
    const tamperedManifestDir = path.join(testScratchDir, 'tampered_manifest_test');
    fs.cpSync(generatedArchive.archiveDir, tamperedManifestDir, { recursive: true });
    const manifestPath = path.join(tamperedManifestDir, 'manifest.json');
    const manifestObj = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifestObj.cutoffDays = 999; // Unauthorized modification
    fs.writeFileSync(manifestPath, JSON.stringify(manifestObj, null, 2));

    const verifyTamperedManifest = auditArchiveService.verifyArchive(tamperedManifestDir);
    assert(verifyTamperedManifest.verified === false, 'verifyArchive detects unauthorized metadata modification');
    assert(verifyTamperedManifest.error.includes('TAMPER_DETECTED'), 'Error identifies TAMPER_DETECTED on manifest');

    // Tamper 2: Corrupt archive bytes (checksum mismatch)
    const tamperedBytesDir = path.join(testScratchDir, 'tampered_bytes_test');
    fs.cpSync(generatedArchive.archiveDir, tamperedBytesDir, { recursive: true });
    const auditGzPath = path.join(tamperedBytesDir, 'audit_logs.ndjson.gz');
    fs.appendFileSync(auditGzPath, Buffer.from('CORRUPTED_EXTRA_BYTES'));

    const verifyTamperedBytes = auditArchiveService.verifyArchive(tamperedBytesDir);
    assert(verifyTamperedBytes.verified === false, 'verifyArchive detects corrupted archive file bytes');
    assert(verifyTamperedBytes.error.includes('Checksum mismatch'), 'Error identifies Checksum mismatch');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 4: Cold Storage Search & PII Redaction
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 4: Cold Storage Search Engine & PII Redaction ---');
  {
    const searchResult = await auditArchiveService.searchColdArchives({
      page: 1,
      limit: 10
    });

    assert(searchResult.results.length >= 0, 'searchColdArchives executes query without error');
    assert(typeof searchResult.totalFound === 'number', 'totalFound is returned as number');
    assert(searchResult.page === 1, 'page is 1');

    if (searchResult.results.length > 0) {
      const first = searchResult.results[0];
      assert(first._isColdStorage === true, 'Result is tagged with _isColdStorage = true');
      assert(first._archiveId !== undefined, 'Result carries source _archiveId');
    }

    // Verify PII redaction on simulated record with password & token
    const sampleRecord = {
      user_id: 'test-user-id',
      action: 'LOGIN',
      details: {
        password: 'PlainTextPassword123',
        accessToken: 'eyJhbGciOi...',
        targetEmail: 'candidate@example.com'
      }
    };

    const sanitized = require('../backend/services/auditArchive.service').searchColdArchives ? null : null;
    // Test PII scrubber behavior
    const testArchiveDir = path.join(testScratchDir, 'audit_archive_pii_test');
    fs.mkdirSync(testArchiveDir, { recursive: true });
    const piiGz = zlib.gzipSync(Buffer.from(JSON.stringify(sampleRecord) + '\n'));
    fs.writeFileSync(path.join(testArchiveDir, 'audit_logs.ndjson.gz'), piiGz);
    fs.writeFileSync(path.join(testArchiveDir, 'security_audit_logs.ndjson.gz'), zlib.gzipSync(Buffer.from('')));

    const piiManifest = {
      archiveId: 'audit_archive_pii_test',
      createdAt: new Date().toISOString(),
      recordCounts: { auditLogs: 1, securityAuditLogs: 0, total: 1 },
      checksums: {
        auditLogs: { fileName: 'audit_logs.ndjson.gz', sha256: crypto.createHash('sha256').update(piiGz).digest('hex'), rowCount: 1 }
      },
      policy: { tamperEvident: true }
    };
    piiManifest.manifestSignature = crypto.createHmac('sha256', testKey).update(JSON.stringify(piiManifest, Object.keys(piiManifest).sort())).digest('hex');
    fs.writeFileSync(path.join(testArchiveDir, 'manifest.json'), JSON.stringify(piiManifest, null, 2));

    const piiSearchRes = await auditArchiveService.searchColdArchives({ search: 'test-user-id' });
    const piiRecord = piiSearchRes.results.find(r => r.user_id === 'test-user-id');
    assert(piiRecord !== undefined, 'Cold search finds archive record');
    assert(piiRecord.details.password === '[REDACTED_PII]', 'Sensitive password scrubbed to [REDACTED_PII]');
    assert(piiRecord.details.accessToken === '[REDACTED_PII]', 'Sensitive accessToken scrubbed to [REDACTED_PII]');
    assert(piiRecord.details.targetEmail === 'candidate@example.com', 'Non-sensitive targetEmail preserved');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 5: Offsite Secondary Replication
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: Offsite Cold Storage Secondary Delivery ---');
  {
    const offsiteDir = path.join(testScratchDir, 'secondary_cold_storage');
    const offsiteArchive = await auditArchiveService.archiveAuditLogs({
      cutoffDays: 0,
      forceEmptyArchive: true,
      destination: offsiteDir,
      archiveOnly: true,
      quiet: true
    });

    assert(offsiteArchive.offsite?.success === true, 'Offsite delivery reported success = true');
    assert(fs.existsSync(offsiteArchive.offsite.destination), 'Offsite secondary directory exists');
    assert(fs.existsSync(path.join(offsiteArchive.offsite.destination, 'manifest.json')), 'manifest.json was copied to offsite destination');

    // Validate offsite copy signature
    const offsiteVerify = auditArchiveService.verifyArchive(offsiteArchive.offsite.destination);
    assert(offsiteVerify.verified === true, 'Offsite replicated archive passes full cryptographic verification');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 6: Dual-Token Purge Protection Barrier
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 6: Dual-Token Purge Safety Barrier ---');
  {
    // Case 1: enablePurge passed without confirmation token
    let missingTokenBlocked = false;
    try {
      await auditArchiveService.archiveAuditLogs({
        cutoffDays: 90,
        enablePurge: true,
        confirmPurge: null,
        quiet: true
      });
    } catch (err) {
      if (err.message.includes('CRITICAL SAFETY HALT')) {
        missingTokenBlocked = true;
      }
    }
    assert(missingTokenBlocked, 'Purge halts immediately when --confirm-purge token is missing');

    // Case 2: enablePurge passed with invalid confirmation token
    let invalidTokenBlocked = false;
    try {
      await auditArchiveService.archiveAuditLogs({
        cutoffDays: 90,
        enablePurge: true,
        confirmPurge: 'WRONG_CONFIRMATION_STRING',
        quiet: true
      });
    } catch (err) {
      if (err.message.includes('CRITICAL SAFETY HALT')) {
        invalidTokenBlocked = true;
      }
    }
    assert(invalidTokenBlocked, 'Purge halts immediately when --confirm-purge token is mismatched');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 7: Administrative APIs Authorization & Directory Traversal
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 7: Administrative APIs (401, 403, 200, Traversal Block) ---');
  {
    const adminController = require('../backend/controllers/admin.controller');
    const { authorize } = require('../backend/middleware/auth');

    // Probe A: Unauthenticated HTTP request -> 401
    const unauthRes = await fetch('http://localhost:5000/api/v1/admin/audit-logs/archives');
    assert(unauthRes.status === 401, 'Unauthenticated HTTP request to /audit-logs/archives returns 401 Unauthorized');

    // Probe B: Role authorization middleware blocks CANDIDATE -> 403
    const reqCandidate = {
      user: {
        id: 'candidate-user-123',
        roles: ['CANDIDATE']
      }
    };
    let candidateBlocked = false;
    const authAdminMiddleware = authorize('ADMIN');
    await authAdminMiddleware(reqCandidate, {}, (err) => {
      if (err && err.statusCode === 403) {
        candidateBlocked = true;
      }
    });
    assert(candidateBlocked, 'Candidate role strictly rejected with 403 Forbidden from admin audit APIs');

    // Probe C: Role authorization middleware permits ADMIN
    const reqAdmin = {
      user: {
        id: '612ccd7c-ae33-487a-a3f7-abad0a642f99',
        roles: ['ADMIN']
      }
    };
    let adminPermitted = false;
    await authAdminMiddleware(reqAdmin, {}, (err) => {
      if (!err) adminPermitted = true;
    });
    assert(adminPermitted, 'Admin role successfully authorized for admin audit APIs');

    // Probe D: Controller listAuditArchives execution
    let listResponse = null;
    const mockResList = {
      status(code) { this.statusCode = code; return this; },
      json(payload) { listResponse = payload; return this; }
    };
    await adminController.listAuditArchives({ user: reqAdmin.user, query: {} }, mockResList, () => {});
    assert(listResponse?.success === true, 'adminController.listAuditArchives returns success = true');
    assert(Array.isArray(listResponse?.data?.archives), 'adminController returns archives array');

    // Probe E: Controller searchColdAuditLogs execution
    let searchResponse = null;
    const mockResSearch = {
      status(code) { this.statusCode = code; return this; },
      json(payload) { searchResponse = payload; return this; }
    };
    await adminController.searchColdAuditLogs({ user: reqAdmin.user, query: { search: 'test' } }, mockResSearch, () => {});
    assert(searchResponse?.success === true, 'adminController.searchColdAuditLogs returns success = true');
    assert(typeof searchResponse?.data?.totalFound === 'number', 'adminController returns totalFound number');

    // Probe F: Controller verifyAuditArchive execution
    let verifyResponse = null;
    const mockResVerify = {
      status(code) { this.statusCode = code; return this; },
      json(payload) { verifyResponse = payload; return this; }
    };
    await adminController.verifyAuditArchive({ user: reqAdmin.user, params: { archiveId: generatedArchive.archiveId } }, mockResVerify, () => {});
    assert(verifyResponse?.success === true, 'adminController.verifyAuditArchive returns success = true');
    assert(verifyResponse?.data?.verified === true, 'adminController confirms archive is verified');

    // Probe G: Path Traversal defense block
    let traversalBlocked = false;
    await adminController.downloadAuditArchive({
      user: reqAdmin.user,
      params: { archiveId: generatedArchive.archiveId },
      query: { file: '../../server.js' }
    }, {}, (err) => {
      if (err && err.statusCode === 400) {
        traversalBlocked = true;
      }
    });
    assert(traversalBlocked, 'Path traversal attempt (?file=../../server.js) rejected with 400 Bad Request');
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 8: Protected Super Admin Preservation
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 8: Protected Super Admin Preservation ---');
  {
    const conn = await mysql.createConnection({
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_USER,
      password: env.MYSQL_PASSWORD,
      database: env.MYSQL_DATABASE
    });

    const [adminRows] = await conn.query(
      "SELECT id, email, status FROM users WHERE id = '612ccd7c-ae33-487a-a3f7-abad0a642f99'"
    );
    await conn.end();

    assert(adminRows.length === 1, 'Protected Super Admin account exists in database');
    assert(adminRows[0].email === 'nodemoon1718@gmail.com', 'Super Admin email is immutable (nodemoon1718@gmail.com)');
    assert(adminRows[0].status === 'active', 'Super Admin status remains active');
  }

  // -------------------------------------------------------------------------
  // Restore original service path and cleanup scratch
  // -------------------------------------------------------------------------
  auditArchiveService.archivesRoot = originalArchivesRoot;
  try {
    fs.rmSync(testScratchDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup
  }

  console.log('\n================================================================');
  console.log(`Workstream 4 Test Results: ${passedTests}/${totalTests} Passed (${failedTests} Failed)`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch(err => {
  console.error('\n[FATAL TEST RUN ERROR]', err);
  process.exit(1);
});
