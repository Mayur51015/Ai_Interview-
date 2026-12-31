const crypto = require('crypto');
const env = require('../config/env');

const ALGORITHM = 'aes-256-gcm';

function deriveKey() {
  const seed = env.AUDIT_ARCHIVE_SECRET || env.JWT_SECRET || 'mavi_integrity_fallback_seed_dev_only';
  return crypto.createHash('sha256').update(String(seed)).digest();
}

/**
 * Encrypts sensitive operational evidence metadata using AES-256-GCM.
 * Never returns plaintext secrets or unauthenticated ciphertext.
 */
function encryptEvidencePayload(payload) {
  if (!payload || (typeof payload === 'object' && Object.keys(payload).length === 0)) {
    return null;
  }
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  let encrypted = cipher.update(serialized, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag().toString('base64');
  return {
    iv: iv.toString('base64'),
    authTag,
    ciphertext: encrypted,
    algorithm: ALGORITHM,
    keyVersion: 'v1',
  };
}

/**
 * Decrypts AES-256-GCM encrypted integrity evidence for authorized admin audit view.
 */
function decryptEvidencePayload(envelope) {
  if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.authTag) {
    return null;
  }
  try {
    const key = deriveKey();
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(envelope.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));
    let decrypted = decipher.update(envelope.ciphertext, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    try {
      return JSON.parse(decrypted);
    } catch {
      return decrypted;
    }
  } catch {
    return null;
  }
}

module.exports = {
  encryptEvidencePayload,
  decryptEvidencePayload,
};
