/**
 * MaVi AI Interview — Helmet & Content Security Policy Configuration
 * Workstream 5: Application Security Hardening
 *
 * Implements strict, production-appropriate HTTP security headers:
 * - Content-Security-Policy (with Report-Only toggle for staged rollout)
 * - Anti-Clickjacking (frame-ancestors 'none', X-Frame-Options: DENY)
 * - Object-src 'none' (blocks Flash/applet execution)
 * - Base-URI 'self' (prevents base tag hijacking)
 * - Monaco Editor compatibility (web workers via blob:, CDN codicons)
 * - WebRTC STUN/TURN (stun:, turn:, turns:) and WebSocket (ws:, wss:) connectivity
 * - Supabase Auth/Storage and Google Gemini API connectivity
 */

const helmet = require('helmet');

/**
 * Build CSP Directives
 */
function buildCspDirectives() {
  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    frameSrc: ["'none'"],
    formAction: ["'self'"],

    scriptSrc: [
      "'self'",
      // Monaco Editor is served via cdn.jsdelivr.net in React Monaco Editor
      'https://cdn.jsdelivr.net',
      // Vite builds static assets. Monaco and dynamic bundler workers require inline/eval in production
      "'unsafe-inline'",
      "'unsafe-eval'",
    ],

    styleSrc: [
      "'self'",
      // Tailwind CSS dynamic utility injection, Framer Motion, and Monaco Editor themes
      "'unsafe-inline'",
      'https://cdn.jsdelivr.net',
    ],

    imgSrc: [
      "'self'",
      'data:',
      'blob:',
      'https://*.supabase.co',
      'https://images.unsplash.com',
    ],

    fontSrc: [
      "'self'",
      'data:',
      'https://cdn.jsdelivr.net',
    ],

    connectSrc: [
      "'self'",
      // Supabase Auth and Storage APIs
      'https://*.supabase.co',
      'wss://*.supabase.co',
      // Google Gemini Generative AI API
      'https://generativelanguage.googleapis.com',
      // Real-time WebSockets (Socket.io)
      'ws:',
      'wss:',
      // WebRTC STUN/TURN Relays
      'stun:',
      'turn:',
      'turns:',
      // Monaco Editor assets
      'https://cdn.jsdelivr.net',
    ],

    workerSrc: [
      "'self'",
      // Critical for Monaco Editor web workers (editorWorker, tsWorker, cssWorker)
      'blob:',
    ],

    childSrc: [
      "'self'",
      'blob:',
    ],

    reportUri: ['/api/v1/csp-report'],
  };
}

/**
 * Create configured Helmet middleware instance
 */
function createHelmetMiddleware(options = {}) {
  const isReportOnly = options.reportOnly !== undefined
    ? options.reportOnly
    : process.env.CSP_REPORT_ONLY === 'true';

  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      reportOnly: isReportOnly,
      directives: buildCspDirectives(),
    },
    // Cross-Origin headers configured to avoid breaking WebRTC media and OAuth flows
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    noSniff: true,
    xssFilter: true,
    frameguard: { action: 'deny' },
  });
}

module.exports = {
  createHelmetMiddleware,
  buildCspDirectives,
};

