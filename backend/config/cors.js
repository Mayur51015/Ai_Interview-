/**
 * MaVi AI Interview — Multi-Origin CORS Security Configuration
 * Workstream 5: Application Security Hardening
 *
 * Requirements:
 * - Never use wildcard origin (*) with credentialed requests.
 * - Never reflect arbitrary Origin headers (strictly reject unauthorized origins).
 * - Exact origin matching (protocol + hostname + port).
 * - Read permitted origins from environment variables (CORS_ALLOWED_ORIGINS).
 * - In production: restrict strictly to configured production/staging domains.
 * - In development/test: allow local Vite/React development origins.
 * - Support both Express REST APIs and Socket.io handshake validation.
 */

const cors = require('cors');
const env = require('./env');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Resolve the dynamic allowlist of authorized origins based on environment
 */
function getAllowedOrigins() {
  const allowed = new Set();

  // 1. Primary Client URL from env
  if (env.CLIENT_URL) {
    allowed.add(env.CLIENT_URL.trim().replace(/\/+$/, ''));
  }

  // 2. Additional configured comma-separated origins (e.g. production, staging, admin dashboard)
  const envOrigins = process.env.CORS_ALLOWED_ORIGINS || '';
  if (envOrigins) {
    envOrigins
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
      .forEach((o) => allowed.add(o));
  }

  // 3. In non-production environments (development and test), permit standard local dev origins
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:5173');
    allowed.add('http://127.0.0.1:3000');
  }

  return Array.from(allowed);
}

/**
 * Strict origin validator function
 * Used by both Express cors() middleware and Socket.io cors configuration.
 */
function validateOrigin(origin, callback) {
  // If no Origin header is present (same-origin, curl, mobile native, server-to-server)
  if (!origin) {
    return callback(null, true);
  }

  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  const allowedOrigins = getAllowedOrigins();

  // Exact match validation against allowed origin list
  if (allowedOrigins.includes(normalizedOrigin)) {
    return callback(null, true);
  }

  // Log rejection for security observability
  logger.warn(`[CORS SECURITY] Blocked unauthorized request from origin: ${normalizedOrigin}`);

  // Reject origin explicitly (do NOT reflect arbitrary origin)
  const corsError = ApiError.forbidden(
    `CORS policy violation: Origin '${normalizedOrigin}' is not permitted to access this resource.`
  );
  return callback(corsError, false);
}

const corsOptions = {
  origin: validateOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
  ],
  exposedHeaders: ['Retry-After', 'Content-Disposition'],
  maxAge: 86400, // 24 hours preflight cache
  optionsSuccessStatus: 204,
};

module.exports = {
  corsMiddleware: cors(corsOptions),
  validateOrigin,
  getAllowedOrigins,
  corsOptions,
};
