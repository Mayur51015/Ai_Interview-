const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const env = require('../config/env');
const logger = require('../utils/logger');

class AuditSecurityService {
  /**
   * Updates or seeds the active archival secret hash in audit_archival_credentials.
   * Uses cryptographically random salt and SHA-256 to ensure zero hardcoded secrets.
   *
   * @param {string} secret
   */
  async setAuthorizedArchivalSecret(secret) {
    if (!secret || typeof secret !== 'string' || secret.trim().length < 8) {
      throw new Error('Archival secret must be at least 8 characters long');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto
      .createHash('sha256')
      .update(secret.trim() + salt)
      .digest('hex');

    await mysqlService.query(
      `INSERT INTO audit_archival_credentials (credential_name, credential_hash, salt, is_active)
       VALUES ('ACTIVE_ARCHIVAL_SECRET', ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         credential_hash = VALUES(credential_hash),
         salt = VALUES(salt),
         is_active = 1,
         updated_at = CURRENT_TIMESTAMP`,
      [hash, salt]
    );

    logger.info('[AuditSecurity] Active archival credentials updated with salted SHA-256 hash');
    return { success: true, credentialName: 'ACTIVE_ARCHIVAL_SECRET' };
  }

  /**
   * Initializes archival credentials from env.AUDIT_ARCHIVE_SECRET if configured.
   */
  async initializeFromEnv() {
    const secret = env.AUDIT_ARCHIVE_SECRET;
    if (secret) {
      await this.setAuthorizedArchivalSecret(secret);
    }
  }

  /**
   * Verifies an archival token against the salted hash in audit_archival_credentials
   * using constant-time comparison.
   *
   * @param {string} token
   * @returns {Promise<boolean>}
   */
  async verifyArchivalSecret(token) {
    if (!token || typeof token !== 'string') return false;

    const row = await mysqlService.queryOne(
      `SELECT credential_hash, salt, is_active
       FROM audit_archival_credentials
       WHERE credential_name = 'ACTIVE_ARCHIVAL_SECRET' AND is_active = 1 LIMIT 1`
    );

    if (!row || !row.credential_hash || !row.salt) return false;

    const computed = crypto
      .createHash('sha256')
      .update(token.trim() + row.salt)
      .digest('hex');

    const expectedBuf = Buffer.from(row.credential_hash, 'utf8');
    const computedBuf = Buffer.from(computed, 'utf8');

    if (expectedBuf.length !== computedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, computedBuf);
  }

  /**
   * Generates a deterministic idempotency key if one is not provided by the client.
   *
   * @param {object} params
   * @returns {string} SHA-256 hex digest
   */
  generateDeterministicIdempotencyKey(params) {
    const {
      interviewId,
      reviewerId,
      reviewerEmail,
      action,
      reasonCode,
      questionNumber,
      adjustedScore,
      reviewerNotes,
    } = params;

    const canonical = [
      String(interviewId || '').trim(),
      String(reviewerId || reviewerEmail || '').trim().toLowerCase(),
      String(action || '').trim().toUpperCase(),
      String(reasonCode || '').trim().toUpperCase(),
      questionNumber !== null && questionNumber !== undefined ? String(questionNumber) : 'session',
      adjustedScore !== null && adjustedScore !== undefined ? String(Number(adjustedScore).toFixed(1)) : 'null',
      String(reviewerNotes || '').trim(),
    ].join(':');

    return crypto.createHash('sha256').update(canonical).digest('hex');
  }
}

module.exports = new AuditSecurityService();
