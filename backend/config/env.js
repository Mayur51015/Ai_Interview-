const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

/**
 * Centralized environment configuration.
 * All env vars are validated and exported from here.
 * Other modules should import from this file, not process.env directly.
 */
const env = {
  PORT: parseInt(process.env.PORT, 10) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',

  // MongoDB
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview',

  // MySQL
  MYSQL_HOST: process.env.MYSQL_HOST || 'localhost',
  MYSQL_PORT: parseInt(process.env.MYSQL_PORT, 10) || 3306,
  MYSQL_USER: process.env.MYSQL_USER || 'root',
  MYSQL_PASSWORD: process.env.MYSQL_PASSWORD || '',
  MYSQL_DATABASE: process.env.MYSQL_DATABASE || 'mavi_interview_db',
  MYSQL_CONNECTION_LIMIT: parseInt(process.env.MYSQL_CONNECTION_LIMIT, 10) || 10,

  // Supabase
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET || '',

  // Legacy JWT (for fallback/migration)
  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? undefined : 'dev_jwt_secret'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || (process.env.NODE_ENV === 'production' ? undefined : 'dev_jwt_refresh_secret'),
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Google Gemini AI
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_API_URL: process.env.GEMINI_API_URL || 'https://api.generativeai.googleapis.com/v1',

  // WebRTC STUN / Coturn TURN Relay
  TURN_SERVER_URL: process.env.TURN_SERVER_URL || '',
  TURN_HOST: process.env.TURN_HOST || process.env.COTURN_HOST || '',
  TURN_PORT: parseInt(process.env.TURN_PORT || process.env.COTURN_PORT, 10) || 3478,
  TURN_TLS_PORT: parseInt(process.env.TURN_TLS_PORT || process.env.COTURN_TLS_PORT, 10) || 5349,
  TURN_SECRET: process.env.TURN_SECRET || process.env.COTURN_SHARED_SECRET || '',
  TURN_TTL_SECONDS: parseInt(process.env.TURN_TTL_SECONDS, 10) || 3600, // 1 hour default (3600s)
  TURN_USERNAME: process.env.TURN_USERNAME || '',

  // Archival and Audit Hardening
  AUDIT_ARCHIVE_SECRET: process.env.AUDIT_ARCHIVE_SECRET || (process.env.NODE_ENV === 'test' ? 'test_audit_archive_secret_2026' : 'bootstrap_audit_archive_secret_2026'),
  TURN_CREDENTIAL: process.env.TURN_CREDENTIAL || '',
  STUN_SERVERS: (process.env.STUN_SERVERS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302').split(',').map((s) => s.trim()),

  // Remote Code Execution (Judge0 CE / RapidAPI / Isolated Cluster)
  JUDGE0_API_URL: process.env.JUDGE0_API_URL || '',
  JUDGE0_API_KEY: process.env.JUDGE0_API_KEY || '',
  JUDGE0_AUTH_TOKEN: process.env.JUDGE0_AUTH_TOKEN || '',

  // Frontend URL & Multi-Origin CORS
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS || '',

  // Content Security Policy
  CSP_REPORT_ONLY: process.env.CSP_REPORT_ONLY === 'true',

  // Distributed Rate Limiting (Redis)
  REDIS_URL: process.env.REDIS_URL || '',
  REDIS_HOST: process.env.REDIS_HOST || '',
  REDIS_PORT: parseInt(process.env.REDIS_PORT, 10) || 6379,

  // Permanently Protected Super Admin
  SUPER_ADMIN_EMAIL: (process.env.SUPER_ADMIN_EMAIL || 'nodemoon1718@gmail.com').trim().toLowerCase(),

  // ML Microservice
  ML_SERVICE_URL: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  INTERNAL_SERVICE_KEY: process.env.INTERNAL_SERVICE_KEY || 'mavi_internal_ml_secret_key_2026',

  // Live Interview Booking Window Buffers (Phase 6.3.2)
  INTERVIEW_EARLY_JOIN_BUFFER_MINUTES: parseInt(process.env.INTERVIEW_EARLY_JOIN_BUFFER_MINUTES, 10) || 15,
  INTERVIEW_LATE_JOIN_BUFFER_MINUTES: parseInt(process.env.INTERVIEW_LATE_JOIN_BUFFER_MINUTES, 10) || 60,
};

// Validate required env vars in production
const requiredInProduction = ['MONGODB_URI', 'MYSQL_DATABASE', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'GEMINI_API_KEY'];

if (env.NODE_ENV === 'production') {
  const missing = requiredInProduction.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables in production: ${missing.join(', ')}`);
  }
}

module.exports = env;
