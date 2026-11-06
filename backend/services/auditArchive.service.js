/**
 * MaVi AI Interview — Audit Log Retention & Cold Storage Archival Service
 * Workstream 4: Audit Log Retention & Cold Storage Archival (Hardened)
 *
 * Capabilities:
 * - 90-Day Hot-Storage Retention: Strictly bounded cutoff query (created_at < cutoffDate).
 * - Cutoff Invariant Assertion: Validates that zero records newer than cutoff enter the archive.
 * - Lossless Compressed NDJSON: Newline-delimited JSON with GZIP level 9 compression.
 * - Cryptographic Tamper-Evidence: SHA-256 digests and versioned HMAC-SHA256 signed manifests.
 * - Constant-Time Verification: crypto.timingSafeEqual against timing attacks.
 * - Atomic Directory Staging: Writes to .tmp_<id> and renames only after full verification.
 * - Strict Archive-Only Mode: Defends live audit records; zero automatic hot-store deletions.
 * - Dual-Key Purge Guard: Requires explicit boolean AND exact confirmation string to purge.
 * - Offline / Cold Query Engine: Search across compressed cold archives without hot DB reload.
 * - PII Masking: Redacts sensitive parameters, tokens, and credentials in administrative exports.
 * - Independent Storage Delivery: Filesystem / volume replication with SHA-256 verification.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const logger = require('../utils/logger');
const env = require('../config/env');

const DEFAULT_ARCHIVES_ROOT = path.resolve(__dirname, '../archives/audit');

/**
 * Resolve HMAC Secret for Manifest Signing (supports versioned rotation)
 */
function getSigningSecret(version = 'v1') {
  const dynamicEnv = `AUDIT_SIGNING_SECRET_${String(version).toUpperCase()}`;
  if (process.env[dynamicEnv]) {
    return process.env[dynamicEnv];
  }
  if (version === 'v2' && process.env.AUDIT_SIGNING_SECRET_V2) {
    return process.env.AUDIT_SIGNING_SECRET_V2;
  }
  return (
    process.env.AUDIT_SIGNING_SECRET ||
    process.env.AUDIT_SIGNING_SECRET_V1 ||
    process.env.BACKUP_ENCRYPTION_KEY ||
    env.SUPABASE_JWT_SECRET ||
    'mavi-audit-log-tamper-evident-signature-secret-key-2026'
  );
}

/**
 * Recursively canonicalize data structures to guarantee deterministic serialization (RFC 8785 subset):
 * - Omits undefined and functions
 * - Omits `manifestSignature` at the root level
 * - Recursively sorts all object keys in ascending lexicographical order
 * - Preserves array element order strictly
 */
function canonicalizeData(value, isRoot = true) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => canonicalizeData(item, false));
  }

  const sortedKeys = Object.keys(value).sort();
  const canonicalObj = {};
  for (const key of sortedKeys) {
    if (isRoot && key === 'manifestSignature') {
      continue;
    }
    const val = value[key];
    if (val !== undefined && typeof val !== 'function') {
      canonicalObj[key] = canonicalizeData(val, false);
    }
  }
  return canonicalObj;
}

/**
 * Deterministically stringify manifest payload with recursive key sorting
 */
function canonicalStringify(payload) {
  return JSON.stringify(canonicalizeData(payload, true));
}

/**
 * Generate HMAC-SHA256 signature for manifest payload using recursive canonical serialization
 */
function signManifestPayload(payload, version = 'v1') {
  const secret = getSigningSecret(version);
  const canonicalString = canonicalStringify(payload);
  return crypto.createHmac('sha256', secret).update(canonicalString).digest('hex');
}

/**
 * Verify HMAC-SHA256 signature of manifest using constant-time comparison
 */
function verifyManifestSignature(manifest) {
  if (!manifest || !manifest.manifestSignature) return false;
  const version = manifest.keyVersion || 'v1';
  const expectedSig = signManifestPayload(manifest, version);

  try {
    const bufA = Buffer.from(manifest.manifestSignature, 'hex');
    const bufB = Buffer.from(expectedSig, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Mask PII and sensitive credentials in exported audit details and affected_records
 */
function sanitizeAuditRecord(record) {
  if (!record) return record;
  const sanitized = { ...record };

  const sensitiveKeys = ['password', 'secret', 'token', 'credential', 'accessToken', 'refreshToken', 'jwt', 'auth'];

  const scrubValue = (val) => {
    if (!val || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      return val.map(item => scrubValue(item));
    }
    const copy = { ...val };
    for (const [k, v] of Object.entries(copy)) {
      const isSensitiveKey = sensitiveKeys.some(sk => k.toLowerCase().includes(sk));
      if (typeof v === 'object' && v !== null) {
        copy[k] = scrubValue(v);
      } else if (isSensitiveKey) {
        copy[k] = '[REDACTED_PII]';
      }
    }
    return copy;
  };

  const sanitizeField = (fieldVal) => {
    if (!fieldVal) return fieldVal;
    try {
      let parsed = typeof fieldVal === 'string' ? JSON.parse(fieldVal) : fieldVal;
      if (parsed && typeof parsed === 'object') {
        return scrubValue(parsed);
      }
      return fieldVal;
    } catch {
      if (/password|secret|token|credential|jwt/i.test(String(fieldVal))) {
        return '[REDACTED_SENSITIVE_DATA]';
      }
      return fieldVal;
    }
  };

  if (sanitized.details) {
    sanitized.details = sanitizeField(sanitized.details);
  }
  if (sanitized.affected_records) {
    sanitized.affected_records = sanitizeField(sanitized.affected_records);
  }

  return sanitized;
}

class AuditArchiveService {
  constructor(archivesRoot = DEFAULT_ARCHIVES_ROOT) {
    this.archivesRoot = archivesRoot;
  }

  /**
   * Deterministic canonical JSON serialization (RFC 8785)
   */
  canonicalStringify(payload) {
    return canonicalStringify(payload);
  }

  /**
   * Generate HMAC signature for a manifest
   */
  signManifest(payload, version = 'v1') {
    return signManifestPayload(payload, version);
  }

  /**
   * Verify HMAC signature of a manifest
   */
  verifyManifest(manifest) {
    return verifyManifestSignature(manifest);
  }

  /**
   * Mask sensitive PII credentials in an audit record
   */
  sanitizeRecord(record) {
    return sanitizeAuditRecord(record);
  }

  /**
   * Ensure directory exists
   */
  ensureDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  /**
   * Convert records to compressed NDJSON buffer with SHA-256 digest
   */
  compressRecordsToNDJSON(records) {
    if (!records || records.length === 0) {
      const emptyRaw = Buffer.from('', 'utf8');
      const emptyGz = zlib.gzipSync(emptyRaw, { level: 9 });
      return {
        rawBuffer: emptyRaw,
        gzippedBuffer: emptyGz,
        sha256: crypto.createHash('sha256').update(emptyGz).digest('hex'),
        rawBytes: 0,
        compressedBytes: emptyGz.length,
        rowCount: 0
      };
    }

    const lines = records.map(r => JSON.stringify(r)).join('\n') + '\n';
    const rawBuffer = Buffer.from(lines, 'utf8');
    const gzippedBuffer = zlib.gzipSync(rawBuffer, { level: 9 });
    const sha256 = crypto.createHash('sha256').update(gzippedBuffer).digest('hex');

    return {
      rawBuffer,
      gzippedBuffer,
      sha256,
      rawBytes: rawBuffer.length,
      compressedBytes: gzippedBuffer.length,
      rowCount: records.length
    };
  }

  /**
   * Record archival event in security_audit_logs
   */
  async recordArchiveSecurityAudit(action, details, targetTable = 'security_audit_logs') {
    if (details && details.skipAuditLogging) return;
    try {
      const table = (targetTable && /^[a-zA-Z0-9_]+$/.test(targetTable))
        ? targetTable
        : 'security_audit_logs';
      await mysqlService.query(
        `INSERT INTO ${table} (admin_id, admin_email, operation_type, backup_reference, affected_records, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())`,
        [
          '612ccd7c-ae33-487a-a3f7-abad0a642f99',
          'nodemoon1718@gmail.com',
          action,
          details.archiveId || null,
          JSON.stringify(details),
          details.status || 'COMPLETED'
        ]
      );
    } catch (err) {
      logger.warn(`Could not record archival audit entry: ${err.message}`);
    }
  }

  /**
   * Archive Audit Logs older than cutoffDays (Archive-Only by Default)
   */
  async archiveAuditLogs(options = {}) {
    const cutoffDays = typeof options.cutoffDays === 'number' ? options.cutoffDays : 90;
    const onLog = options.quiet ? () => {} : (msg) => console.log(`[AUDIT_ARCHIVE ${new Date().toISOString().slice(11, 19)}] ${msg}`);

    onLog(`Initiating audit log archival (Retention Cutoff: ${cutoffDays} days)...`);

    // 0. Pre-Flight Purge Safety Validation
    if (options.enablePurge === true) {
      const expectedConfirm = `CONFIRM_PURGE_HOT_AUDIT_LOGS_OLDER_THAN_${cutoffDays}`;
      if (options.confirmPurge !== expectedConfirm) {
        throw new Error(
          `CRITICAL SAFETY HALT: Deletion of hot audit records was requested (--enable-purge), ` +
          `but the mandatory confirmation token did not match.\n` +
          `Required: --confirm-purge "${expectedConfirm}"\n` +
          `No records deleted from hot storage. Operation aborted.`
        );
      }
    }

    // 1. Calculate Single, Consistent Cutoff Timestamp
    // Align to second boundary (000ms) to ensure exact match with MySQL DATETIME column precision
    const cutoffDate = options.cutoffDate instanceof Date
      ? new Date(Math.floor(options.cutoffDate.getTime() / 1000) * 1000)
      : (typeof options.cutoffDate === 'string' && !isNaN(new Date(options.cutoffDate).getTime())
          ? new Date(Math.floor(new Date(options.cutoffDate).getTime() / 1000) * 1000)
          : new Date(Math.floor((Date.now() - cutoffDays * 24 * 60 * 60 * 1000) / 1000) * 1000));
    // Format cutoff in YYYY-MM-DD HH:MM:SS format
    const cutoffSql = cutoffDate.toISOString().slice(0, 19).replace('T', ' ');

    const auditTable = (options.auditTable && /^[a-zA-Z0-9_]+$/.test(options.auditTable))
      ? options.auditTable
      : 'audit_logs';
    const securityAuditTable = (options.securityAuditTable && /^[a-zA-Z0-9_]+$/.test(options.securityAuditTable))
      ? options.securityAuditTable
      : 'security_audit_logs';

    // 2. Query Candidate Records within a Single Transactional Snapshot
    onLog(`Acquiring consistent database snapshot for ${auditTable} and ${securityAuditTable} with created_at < '${cutoffSql}'...`);
    const { auditLogs, securityAuditLogs } = await mysqlService.transaction(async (conn) => {
      const [aLogs] = await conn.execute(
        `SELECT * FROM ${auditTable} WHERE created_at < ? ORDER BY created_at ASC`,
        [cutoffSql]
      );
      const [sLogs] = await conn.execute(
        `SELECT * FROM ${securityAuditTable} WHERE created_at < ? ORDER BY created_at ASC`,
        [cutoffSql]
      );
      return { auditLogs: aLogs, securityAuditLogs: sLogs };
    });

    const totalRecords = auditLogs.length + securityAuditLogs.length;
    onLog(`Found ${totalRecords} historical records for cold archival (${auditLogs.length} audit_logs, ${securityAuditLogs.length} security_audit_logs).`);

    if (totalRecords === 0 && !options.forceEmptyArchive) {
      onLog(`Zero records exceed the ${cutoffDays}-day retention cutoff (${cutoffSql}). No archival required.`);
      return {
        success: true,
        archived: false,
        reason: 'NO_RECORDS_OLDER_THAN_CUTOFF',
        cutoffDays,
        cutoffDate: cutoffDate.toISOString(),
        totalRecords: 0
      };
    }

    // 3. Strict Cutoff Invariant Verification: Ensure EVERY archived record is strictly older than cutoffDate
    for (const r of auditLogs) {
      const rTime = new Date(r.created_at).getTime();
      if (rTime >= cutoffDate.getTime()) {
        throw new Error(
          `CUTOFF VIOLATION: audit_logs record ID ${r.id} has created_at (${new Date(r.created_at).toISOString()}) ` +
          `which is newer than or equal to cutoffDate (${cutoffDate.toISOString()})!`
        );
      }
    }

    for (const r of securityAuditLogs) {
      const rTime = new Date(r.created_at).getTime();
      if (rTime >= cutoffDate.getTime()) {
        throw new Error(
          `CUTOFF VIOLATION: security_audit_logs record ID ${r.id} has created_at (${new Date(r.created_at).toISOString()}) ` +
          `which is newer than or equal to cutoffDate (${cutoffDate.toISOString()})!`
        );
      }
    }

    // 4. Compute Date Boundaries Strictly from Archived Records
    const allDates = [
      ...auditLogs.map(r => new Date(r.created_at).getTime()),
      ...securityAuditLogs.map(r => new Date(r.created_at).getTime())
    ].filter(Boolean);

    const earliestDate = allDates.length > 0 ? new Date(Math.min(...allDates)).toISOString() : null;
    const latestDate = allDates.length > 0 ? new Date(Math.max(...allDates)).toISOString() : null;

    if (latestDate && new Date(latestDate).getTime() >= cutoffDate.getTime()) {
      throw new Error(`INVARIANT VIOLATION: Manifest latestDate (${latestDate}) cannot be newer than or equal to cutoffDate (${cutoffDate.toISOString()})!`);
    }

    // 5. Determine Target & Atomic Staging Directory
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const archiveId = `audit_archive_${timestampStr}`;
    const finalArchiveDir = options.outputDir
      ? path.resolve(options.outputDir)
      : path.join(this.archivesRoot, archiveId);

    // Write to a temporary staging folder first to ensure atomic generation
    const stagingArchiveDir = path.join(path.dirname(finalArchiveDir), `.tmp_${archiveId}`);
    this.ensureDirectory(stagingArchiveDir);

    try {
      // 6. Compress to NDJSON
      onLog('Compressing audit_logs to NDJSON GZIP archive...');
      const auditCompressed = this.compressRecordsToNDJSON(auditLogs);
      const auditFileName = 'audit_logs.ndjson.gz';
      fs.writeFileSync(path.join(stagingArchiveDir, auditFileName), auditCompressed.gzippedBuffer);

      onLog('Compressing security_audit_logs to NDJSON GZIP archive...');
      const securityCompressed = this.compressRecordsToNDJSON(securityAuditLogs);
      const securityFileName = 'security_audit_logs.ndjson.gz';
      fs.writeFileSync(path.join(stagingArchiveDir, securityFileName), securityCompressed.gzippedBuffer);

      // 7. Build Manifest & Cryptographic Signature
      const manifestPayload = {
        archiveId,
        keyVersion: 'v1',
        createdAt: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'production',
        cutoffDays,
        cutoffDate: cutoffDate.toISOString(),
        dateRange: {
          earliest: earliestDate,
          latest: latestDate
        },
        recordCounts: {
          auditLogs: auditLogs.length,
          securityAuditLogs: securityAuditLogs.length,
          total: totalRecords
        },
        checksums: {
          auditLogs: {
            fileName: auditFileName,
            sha256: auditCompressed.sha256,
            rawBytes: auditCompressed.rawBytes,
            compressedBytes: auditCompressed.compressedBytes,
            rowCount: auditLogs.length
          },
          securityAuditLogs: {
            fileName: securityFileName,
            sha256: securityCompressed.sha256,
            rawBytes: securityCompressed.rawBytes,
            compressedBytes: securityCompressed.compressedBytes,
            rowCount: securityAuditLogs.length
          }
        },
        policy: {
          mode: 'ARCHIVE_ONLY',
          purgedFromHotStorage: false,
          tamperEvident: true
        }
      };

      // Sign manifest with HMAC-SHA256
      manifestPayload.manifestSignature = signManifestPayload(manifestPayload, 'v1');

      const stagingManifestPath = path.join(stagingArchiveDir, 'manifest.json');
      fs.writeFileSync(stagingManifestPath, JSON.stringify(manifestPayload, null, 2), 'utf8');

      // 8. Staging Self-Verification Prior to Finalization
      const verifyResult = this.verifyArchive(stagingArchiveDir);
      if (!verifyResult.verified) {
        throw new Error(`CRITICAL INTEGRITY FAILURE: Staging archive self-verification failed! ${verifyResult.error}`);
      }

      // 9. Atomic Directory Finalization: Rename staging directory to final archive directory
      if (fs.existsSync(finalArchiveDir)) {
        fs.rmSync(finalArchiveDir, { recursive: true, force: true });
      }
      fs.renameSync(stagingArchiveDir, finalArchiveDir);
      const finalManifestPath = path.join(finalArchiveDir, 'manifest.json');
      onLog(`Archive finalized and verified at: ${finalArchiveDir}`);

      // 10. Replicate to Independent Secondary Storage (Filesystem / Volume mount)
      const offsiteDestination = options.destination || process.env.AUDIT_COLD_STORAGE_PATH;
      let offsiteResult = null;
      if (offsiteDestination) {
        onLog(`Replicating cold archive to secondary independent storage: ${offsiteDestination}...`);
        this.ensureDirectory(offsiteDestination);
        const offsiteArchiveDir = path.join(offsiteDestination, archiveId);
        this.ensureDirectory(offsiteArchiveDir);

        const filesToCopy = [auditFileName, securityFileName, 'manifest.json'];
        for (const f of filesToCopy) {
          const src = path.join(finalArchiveDir, f);
          const dest = path.join(offsiteArchiveDir, f);
          fs.copyFileSync(src, dest);
          const srcSha = crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex');
          const destSha = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
          if (srcSha !== destSha) {
            throw new Error(`Offsite copy checksum mismatch for ${f}!`);
          }
        }
        offsiteResult = { success: true, destination: offsiteArchiveDir };
        onLog('Offsite replication verified successfully.');
      }

      // 11. Record Archival Audit Event in security_audit_logs
      await this.recordArchiveSecurityAudit('AUDIT_LOGS_ARCHIVED', {
        archiveId,
        cutoffDays,
        totalRecords,
        archiveDir: finalArchiveDir,
        sha256Audit: auditCompressed.sha256,
        sha256Security: securityCompressed.sha256,
        status: 'COMPLETED',
        skipAuditLogging: options.skipAuditLogging
      }, securityAuditTable);

      // 12. Purge Execution (Only if authorized with dual tokens)
      let purgedCount = 0;
      const shouldPurge = options.enablePurge === true;

      if (shouldPurge) {
        onLog(`*** AUTHORIZED HOT STORAGE PURGE INITIATED (OLDER THAN ${cutoffDays} DAYS) ***`);

        const archivedAuditIds = auditLogs.map(r => r.id).filter(id => id !== undefined && id !== null);
        const archivedSecIds = securityAuditLogs.map(r => r.id).filter(id => id !== undefined && id !== null);

        await mysqlService.transaction(async (conn) => {
          // Delete audit_logs strictly by exact verified archived IDs in chunks of 500
          if (archivedAuditIds.length > 0) {
            let auditPurged = 0;
            const chunkSize = 500;
            for (let i = 0; i < archivedAuditIds.length; i += chunkSize) {
              const chunk = archivedAuditIds.slice(i, i + chunkSize);
              const placeholders = chunk.map(() => '?').join(',');
              const [delRes] = await conn.execute(
                `DELETE FROM ${auditTable} WHERE id IN (${placeholders}) AND created_at < ?`,
                [...chunk, cutoffSql]
              );
              auditPurged += delRes.affectedRows || 0;
            }
            purgedCount += auditPurged;
            onLog(`Purged ${auditPurged} verified archived records from ${auditTable}.`);
          }

          // Delete security_audit_logs strictly by exact verified archived IDs in chunks of 500
          if (archivedSecIds.length > 0) {
            let secPurged = 0;
            const chunkSize = 500;
            for (let i = 0; i < archivedSecIds.length; i += chunkSize) {
              const chunk = archivedSecIds.slice(i, i + chunkSize);
              const placeholders = chunk.map(() => '?').join(',');
              const [delSecRes] = await conn.execute(
                `DELETE FROM ${securityAuditTable} WHERE id IN (${placeholders}) AND created_at < ?`,
                [...chunk, cutoffSql]
              );
              secPurged += delSecRes.affectedRows || 0;
            }
            purgedCount += secPurged;
            onLog(`Purged ${secPurged} verified archived records from ${securityAuditTable}.`);
          }
        });

        manifestPayload.policy.purgedFromHotStorage = true;
        manifestPayload.policy.purgedAt = new Date().toISOString();
        manifestPayload.policy.purgedCount = purgedCount;
        manifestPayload.manifestSignature = signManifestPayload(manifestPayload, manifestPayload.keyVersion || 'v1');
        fs.writeFileSync(finalManifestPath, JSON.stringify(manifestPayload, null, 2), 'utf8');

        await this.recordArchiveSecurityAudit('AUDIT_LOGS_PURGED', {
          archiveId,
          cutoffDays,
          purgedCount,
          status: 'COMPLETED',
          skipAuditLogging: options.skipAuditLogging
        }, securityAuditTable);
      } else {
        onLog('Archive-Only Mode: Hot database records remain intact (zero deletions executed).');
      }

      return {
        success: true,
        archived: true,
        archiveId,
        archiveDir: finalArchiveDir,
        manifestPath: finalManifestPath,
        manifest: manifestPayload,
        recordCounts: manifestPayload.recordCounts,
        purged: shouldPurge,
        purgedCount,
        offsite: offsiteResult
      };
    } catch (err) {
      // Clean up incomplete staging folder if error occurred
      if (fs.existsSync(stagingArchiveDir)) {
        try { fs.rmSync(stagingArchiveDir, { recursive: true, force: true }); } catch {}
      }
      throw err;
    }
  }

  /**
   * Cryptographically verify cold archive integrity & HMAC signature
   */
  verifyArchive(archiveDir) {
    const manifestPath = path.join(archiveDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { verified: false, error: 'manifest.json missing in archive directory' };
    }

    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (err) {
      return { verified: false, error: `manifest.json parsing failed: ${err.message}` };
    }

    // 1. Verify HMAC Signature
    if (!verifyManifestSignature(manifest)) {
      return {
        verified: false,
        error: 'TAMPER_DETECTED: manifest.json signature verification failed! Archive metadata has been modified.',
        manifest
      };
    }

    // 2. Verify Files & SHA-256 Checksums
    const checksums = manifest.checksums || {};
    const fileChecks = {};

    for (const [key, meta] of Object.entries(checksums)) {
      const filePath = path.join(archiveDir, meta.fileName);
      if (!fs.existsSync(filePath)) {
        return { verified: false, error: `Archive file missing: ${meta.fileName}`, manifest };
      }

      const fileBytes = fs.readFileSync(filePath);
      const computedSha = crypto.createHash('sha256').update(fileBytes).digest('hex');

      if (computedSha !== meta.sha256) {
        return {
          verified: false,
          error: `TAMPER_DETECTED: Checksum mismatch for ${meta.fileName}! Expected: ${meta.sha256}, Actual: ${computedSha}`,
          manifest
        };
      }

      // Decompress and verify line counts
      try {
        const rawBytes = zlib.gunzipSync(fileBytes);
        const lines = rawBytes.toString('utf8').trim().split('\n').filter(Boolean);
        if (lines.length !== meta.rowCount) {
          return {
            verified: false,
            error: `Record count mismatch for ${meta.fileName}! Manifest states: ${meta.rowCount}, Decompressed lines: ${lines.length}`,
            manifest
          };
        }
        fileChecks[key] = {
          fileName: meta.fileName,
          sha256Verified: true,
          rowCountVerified: true,
          rowCount: lines.length
        };
      } catch (err) {
        return { verified: false, error: `Decompression failed for ${meta.fileName}: ${err.message}`, manifest };
      }
    }

    return {
      verified: true,
      archiveId: manifest.archiveId,
      manifest,
      fileChecks,
      tamperEvident: manifest.policy ? manifest.policy.tamperEvident === true : true
    };
  }

  /**
   * List all cold storage archives
   */
  listArchives() {
    if (!fs.existsSync(this.archivesRoot)) return [];

    const entries = fs.readdirSync(this.archivesRoot, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name.startsWith('audit_archive_'))
      .map(d => {
        const dirPath = path.join(this.archivesRoot, d.name);
        const manifestPath = path.join(dirPath, 'manifest.json');
        if (!fs.existsSync(manifestPath)) return null;

        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          const sigValid = verifyManifestSignature(manifest);
          return {
            archiveId: manifest.archiveId,
            directory: dirPath,
            createdAt: manifest.createdAt,
            cutoffDays: manifest.cutoffDays,
            recordCounts: manifest.recordCounts,
            dateRange: manifest.dateRange,
            tamperEvident: manifest.policy?.tamperEvident,
            signatureValid: sigValid,
            purgedFromHotStorage: manifest.policy?.purgedFromHotStorage
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return entries;
  }

  /**
   * Clean up any orphaned staging folders (.tmp_audit_archive_*) from interrupted or aborted runs
   */
  cleanupOrphanedStagingArchives(maxAgeMs = 60 * 60 * 1000) {
    if (!fs.existsSync(this.archivesRoot)) return [];
    const cleaned = [];
    const now = Date.now();
    try {
      const entries = fs.readdirSync(this.archivesRoot, { withFileTypes: true });
      for (const d of entries) {
        if (d.isDirectory() && d.name.startsWith('.tmp_audit_archive_')) {
          const dirPath = path.join(this.archivesRoot, d.name);
          try {
            const stats = fs.statSync(dirPath);
            if (now - stats.mtimeMs > maxAgeMs) {
              fs.rmSync(dirPath, { recursive: true, force: true });
              cleaned.push(d.name);
            }
          } catch {
            // Ignore individual stat/removal error
          }
        }
      }
    } catch {
      // Ignore root directory access error
    }
    return cleaned;
  }

  /**
   * Search historical records across cold storage NDJSON archives
   */
  async searchColdArchives({ startDate, endDate, userId, action, search, limit = 50, page = 1 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const archives = this.listArchives();

    const startFilter = startDate ? new Date(startDate).getTime() : null;
    const endFilter = endDate ? new Date(endDate).getTime() : null;

    const matchedRecords = [];

    for (const arch of archives) {
      if (arch.dateRange?.earliest && endFilter && new Date(arch.dateRange.earliest).getTime() > endFilter) {
        continue;
      }
      if (arch.dateRange?.latest && startFilter && new Date(arch.dateRange.latest).getTime() < startFilter) {
        continue;
      }

      const files = ['audit_logs.ndjson.gz', 'security_audit_logs.ndjson.gz'];
      for (const fileName of files) {
        const filePath = path.join(arch.directory, fileName);
        if (!fs.existsSync(filePath)) continue;

        try {
          const compressed = fs.readFileSync(filePath);
          const raw = zlib.gunzipSync(compressed);
          const lines = raw.toString('utf8').trim().split('\n').filter(Boolean);

          for (const line of lines) {
            const record = JSON.parse(line);
            const recTime = new Date(record.created_at).getTime();

            // Date filtering
            if (startFilter && recTime < startFilter) continue;
            if (endFilter && recTime > endFilter) continue;

            // Actor ID filtering
            const actorId = record.user_id || record.admin_id;
            if (userId && actorId !== userId) continue;

            // Action / Operation filtering
            const recAction = record.action || record.operation_type;
            if (action && !recAction?.toLowerCase().includes(action.toLowerCase())) continue;

            // Free search matching
            if (search) {
              const searchStr = `${actorId || ''} ${recAction || ''} ${record.resource_type || ''} ${JSON.stringify(record.details || '')} ${record.admin_email || ''}`.toLowerCase();
              if (!searchStr.includes(search.toLowerCase())) continue;
            }

            matchedRecords.push({
              ...sanitizeAuditRecord(record),
              _archiveId: arch.archiveId,
              _sourceTable: fileName.startsWith('security') ? 'security_audit_logs' : 'audit_logs',
              _isColdStorage: true
            });
          }
        } catch (err) {
          logger.warn(`Could not search file ${filePath}: ${err.message}`);
        }
      }
    }

    matchedRecords.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const totalFound = matchedRecords.length;
    const offset = (pageNum - 1) * limitNum;
    const paginated = matchedRecords.slice(offset, offset + limitNum);

    return {
      results: paginated,
      totalFound,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(totalFound / limitNum) || 1
    };
  }
}

module.exports = new AuditArchiveService();
