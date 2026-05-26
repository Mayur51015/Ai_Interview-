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
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',

  // MongoDB
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview',

  // JWT
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Google Gemini AI
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_API_URL: process.env.GEMINI_API_URL || 'https://api.generativeai.googleapis.com/v1',

  // Frontend URL
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
};

// Validate required env vars in production
const requiredInProduction = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'MONGODB_URI', 'GEMINI_API_KEY'];

if (env.NODE_ENV === 'production') {
  const missing = requiredInProduction.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

module.exports = env;
