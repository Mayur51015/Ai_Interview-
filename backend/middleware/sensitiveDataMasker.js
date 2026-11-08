/**
 * MaVi AI Interview — Outbound Sensitive Data Masker Middleware
 * Workstream 5: Application Security Hardening
 *
 * Intercepts res.json and res.send to ensure no raw passwords, JWTs, API keys,
 * or database connection strings escape to client applications or error responses.
 */

const { sanitizeObject, sanitizeString } = require('../utils/sensitiveDataSanitizer');

function sensitiveDataMasker(req, res, next) {
  // Allow legitimate authentication endpoints to return issued session tokens to clients
  if (req.originalUrl && (req.originalUrl.includes('/auth/login') || req.originalUrl.includes('/auth/register') || req.originalUrl.includes('/auth/refresh'))) {
    return next();
  }

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  res.json = function (body) {
    if (body && typeof body === 'object') {
      try {
        // Convert any Mongoose documents / class instances to clean POJOs before sanitization
        const pojo = JSON.parse(JSON.stringify(body));
        const sanitizedBody = sanitizeObject(pojo);
        return originalJson(sanitizedBody);
      } catch {
        const sanitizedBody = sanitizeObject(body);
        return originalJson(sanitizedBody);
      }
    }
    return originalJson(body);
  };

  res.send = function (body) {
    if (typeof body === 'string') {
      // If it looks like a JSON string, parse, sanitize and re-stringify
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === 'object') {
          return originalSend(JSON.stringify(sanitizeObject(parsed)));
        }
      } catch {
        return originalSend(sanitizeString(body));
      }
    }
    return originalSend(body);
  };

  next();
}

module.exports = sensitiveDataMasker;

