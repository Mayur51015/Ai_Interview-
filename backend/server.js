const express = require('express');
const { createHelmetMiddleware } = require('./config/helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { corsMiddleware } = require('./config/cors');
const connectDB = require('./config/db');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const sensitiveDataMasker = require('./middleware/sensitiveDataMasker');
const logger = require('./utils/logger');
const resumeService = require('./services/resume.service');

/**
 * MaVi AI Interview Platform — Server Entry Point
 *
 * Bootstraps Express with:
 * 1. Security middleware (helmet CSP, multi-origin CORS, rate limiting, sensitive data masking)
 * 2. Request parsing (JSON, URL-encoded)
 * 3. Logging (morgan in dev)
 * 4. API routes under /api/v1
 * 5. Global error handler
 * 6. MongoDB connection
 */

const app = express();

// Trust reverse proxy (e.g. Nginx, Cloudflare) for rate limiting & secure cookies
app.set('trust proxy', 1);

// ─── Security Middleware ────────────────────────────────
app.use(createHelmetMiddleware()); // Production-hardened Helmet with CSP
app.use(corsMiddleware);          // Multi-origin CORS allowlist
app.use(generalLimiter);          // General distributed rate limiting
app.use(sensitiveDataMasker);     // Outbound credential & PII masker

// ─── CSP Violation Reporting ────────────────────────────
app.post('/api/v1/csp-report', express.json({ type: ['application/json', 'application/csp-report'] }), (req, res) => {
  logger.warn('[CSP REPORT]', req.body);
  res.status(204).end();
});

// ─── Body Parsing ───────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Request Logging ────────────────────────────────────
if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ─── API Routes ─────────────────────────────────────────
app.use('/api/v1', routes);

// ─── Root Endpoint ──────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to MaVi AI Interview Platform API',
    version: '1.0.0',
    docs: '/api/v1/health',
  });
});

// ─── 404 Handler ────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    statusCode: 404,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ─── Global Error Handler ───────────────────────────────
app.use(errorHandler);

const http = require('http');
const attachLiveSignal = require('./sockets/liveSignal');

// ─── Start Server ─────────────────────────────────────────
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Initialize audit security archival credentials from environment
    try {
      const auditSecurityService = require('./services/auditSecurity.service');
      await auditSecurityService.initializeFromEnv();
    } catch (auditSecErr) {
      logger.warn(`[Startup] Archival credentials init warning: ${auditSecErr.message}`);
    }

    // Recover any stale in-flight analyses interrupted by prior server shutdown
    try {
      const recoveredCount = await resumeService.recoverStaleInFlightAnalyses();
      if (recoveredCount > 0) {
        logger.info(`[Startup Recovery] Successfully recovered ${recoveredCount} stale in-flight resume analyses.`);
      }
    } catch (recErr) {
      logger.warn(`[Startup Recovery] Warning during resume analysis recovery: ${recErr.message}`);
    }

    // Create HTTP server for Express + socket.io
    const server = http.createServer(app);
    attachLiveSignal(server);

    server.listen(env.PORT, () => {
      logger.info(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
      logger.info(`API available at http://localhost:${env.PORT}/api/v1`);
      try {
        const reminderScheduler = require('./services/reminderScheduler.service');
        reminderScheduler.start(60000);
      } catch (remErr) {
        logger.warn(`[Startup] Reminder scheduler notice: ${remErr.message}`);
      }
      try {
        const opportunityScheduler = require('./services/opportunityScheduler.service');
        opportunityScheduler.start(60000);
      } catch (oppSchedErr) {
        logger.warn(`[Startup] Opportunity scheduler notice: ${oppSchedErr.message}`);
      }
    });
  } catch (error) {
    logger.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`);
  // Close server gracefully then exit
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`);
  process.exit(1);
});

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.app = app;
module.exports.startServer = startServer;
