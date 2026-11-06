const winston = require('winston');
const env = require('../config/env');
const { sanitizeString, sanitizeObject } = require('./sensitiveDataSanitizer');

/**
 * Custom Winston formatter that scrubs sensitive credentials, API keys,
 * passwords, JWTs, and database connection strings from all log outputs.
 */
const redactSensitiveData = winston.format((info) => {
  if (typeof info.message === 'string') {
    info.message = sanitizeString(info.message);
  } else if (typeof info.message === 'object' && info.message !== null) {
    info.message = sanitizeObject(info.message);
  }

  if (typeof info.stack === 'string') {
    info.stack = sanitizeString(info.stack);
  }

  for (const key of Object.keys(info)) {
    if (key !== 'level' && key !== 'timestamp' && key !== 'message' && key !== 'stack') {
      info[key] = sanitizeObject(info[key]);
    }
  }

  return info;
});

/**
 * Winston logger configuration.
 * - Console transport with colorized output in development
 * - JSON format in production for log aggregation
 * - Mandatory credential redaction across all environments
 */
const logger = winston.createLogger({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    redactSensitiveData(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    env.NODE_ENV === 'production'
      ? winston.format.json()
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message, stack }) => {
            return `${timestamp} [${level}]: ${stack || message}`;
          })
        )
  ),
  transports: [
    new winston.transports.Console(),
  ],
  exitOnError: false,
});

module.exports = logger;
