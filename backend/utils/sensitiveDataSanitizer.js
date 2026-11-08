/**
 * MaVi AI Interview — Sensitive Data Sanitizer
 * Workstream 5: Application Security Hardening
 *
 * Centralized sanitization utility that scrubs secrets, credentials, tokens,
 * and connection strings from:
 * - Outbound API responses
 * - Error handlers and stack traces
 * - Application logs (Winston)
 * - AI prompt and response logs
 * - Socket.io event payloads
 */

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'jwt',
  'apikey',
  'api_key',
  'credential',
  'private_key',
  'service_role',
  'servicerolekey',
  'turn_secret',
  'turnsecret',
  'auth_token',
  'authorization'
];

// Regex for connection strings and known token formats
const CONNECTION_STRING_REGEXES = [
  // MongoDB Atlas / URI
  /mongodb(?:\+srv)?:\/\/[^\s:@]+:[^\s:@]+@[^\s/?]+/gi,
  // MySQL connection string
  /mysql:\/\/[^\s:@]+:[^\s:@]+@[^\s/?]+/gi,
  // Generic database URL with credentials
  /postgres(?:ql)?:\/\/[^\s:@]+:[^\s:@]+@[^\s/?]+/gi,
];

const SECRET_VALUE_REGEXES = [
  // Google API Key (AIzaSy...)
  /\bAIza[0-9A-Za-z\-_]{35}\b/g,
  // Bearer JWT Token
  /Bearer\s+eyJh[A-Za-z0-9\-._~+/]+=*/gi,
  // Standalone JWT Token
  /\beyJh[A-Za-z0-9\-_]{10,}\.eyJh[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_+/=]{10,}\b/g,
  // Basic Auth Header
  /Basic\s+[A-Za-z0-9+/=]{16,}/gi,
  // Supabase service-role secret
  /\bsb_secret_[a-zA-Z0-9_\-]{20,}\b/gi,
];

/**
 * Mask string content by replacing detected secrets and connection strings
 */
function sanitizeString(str) {
  if (typeof str !== 'string') return str;

  let sanitized = str;

  // Mask database connection strings
  for (const regex of CONNECTION_STRING_REGEXES) {
    sanitized = sanitized.replace(regex, (match) => {
      const protocol = match.split('://')[0];
      const hostPart = match.split('@')[1] || '[HOST]';
      return `${protocol}://[REDACTED_CREDENTIALS]@${hostPart}`;
    });
  }

  // Mask Bearer tokens specifically preserving 'Bearer [REDACTED]'
  sanitized = sanitized.replace(/Bearer\s+eyJh[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');

  // Mask inline password patterns (e.g. "password secret123", "password: secret123", "password=secret123")
  sanitized = sanitized.replace(/(password|passwd|pwd)\s*[:= ]\s*([^\s,;]+)/gi, '$1 [REDACTED]');

  // Mask known secret token patterns
  for (const regex of SECRET_VALUE_REGEXES) {
    sanitized = sanitized.replace(regex, '[REDACTED_SECRET]');
  }

  return sanitized;
}

/**
 * Recursively sanitize objects, arrays, and primitives.
 * Masks values whose keys indicate sensitive credentials, while preserving
 * legitimate application profile fields (e.g. name, email, skills, evaluation results).
 */
function sanitizeObject(val, depth = 0) {
  // Prevent infinite loops on cyclic structures
  if (depth > 12) return val;

  if (val === null || val === undefined) {
    return val;
  }

  // Unwrap Mongoose documents or documents with toObject/toJSON
  if (typeof val.toObject === 'function') {
    val = val.toObject();
  } else if (val._doc && typeof val._doc === 'object') {
    val = val._doc;
  }

  if (typeof val === 'string') {
    return sanitizeString(val);
  }

  if (typeof val !== 'object') {
    return val;
  }

  if (Array.isArray(val)) {
    return val.map((item) => sanitizeObject(item, depth + 1));
  }

  // Buffer or Date instances
  if (Buffer.isBuffer(val) || val instanceof Date) {
    return val;
  }

  const result = {};
  for (const [key, value] of Object.entries(val)) {
    const keyLower = key.toLowerCase();
    const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some((pattern) => keyLower.includes(pattern));

    if (isSensitiveKey) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        // If it's an object (e.g. auth: { ... }), recurse into it
        result[key] = sanitizeObject(value, depth + 1);
      } else if (Array.isArray(value)) {
        // Recurse into array of objects or mask array of strings
        result[key] = value.map((v) => (typeof v === 'object' ? sanitizeObject(v, depth + 1) : '[REDACTED_CREDENTIAL]'));
      } else {
        // Primitive secret value
        result[key] = '[REDACTED_CREDENTIAL]';
      }
    } else if (typeof value === 'object' && value !== null) {
      result[key] = sanitizeObject(value, depth + 1);
    } else if (typeof value === 'string') {
      result[key] = sanitizeString(value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

module.exports = {
  sanitizeString,
  sanitizeObject,
  SENSITIVE_KEY_PATTERNS,
};
