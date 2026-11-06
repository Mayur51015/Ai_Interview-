#!/usr/bin/env node

/**
 * MaVi AI Interview Platform — Production Environment Verification Script
 * Validates configuration, credentials, and live database connectivity.
 */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from backend/.env or root .env
const envPaths = [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'backend/.env')
];

let loadedPath = null;
for (const p of envPaths) {
  const result = dotenv.config({ path: p });
  if (!result.error) {
    loadedPath = p;
    break;
  }
}

const mysql = require('mysql2/promise');
const mongoose = require('mongoose');
const { createClient } = require('@supabase/supabase-js');

console.log('==============================================================');
console.log('   MAVI AI INTERVIEW — PRODUCTION ENVIRONMENT VERIFICATION     ');
console.log('==============================================================\n');

if (loadedPath) {
  console.log(`[OK] Loaded environment file: ${loadedPath}`);
} else {
  console.log('[WARN] No specific .env file found; inspecting process.env');
}

let checksPassed = 0;
let checksFailed = 0;
let warnings = 0;

function pass(message) {
  console.log(`  ✔ [PASS] ${message}`);
  checksPassed++;
}

function fail(message, fixGuidance) {
  console.error(`  ✖ [FAIL] ${message}`);
  if (fixGuidance) {
    console.error(`     ↳ Remediation: ${fixGuidance}`);
  }
  checksFailed++;
}

function warn(message) {
  console.log(`  ⚠ [WARN] ${message}`);
  warnings++;
}

async function runVerification() {
  console.log('\n--- 1. Core Server Environment ---');
  
  const port = process.env.PORT || '5000';
  pass(`Server PORT configured: ${port}`);

  const nodeEnv = process.env.NODE_ENV || 'development';
  if (nodeEnv === 'production') {
    pass(`NODE_ENV is set to 'production'`);
  } else {
    warn(`NODE_ENV is '${nodeEnv}' (set to 'production' for live deployment)`);
  }

  const clientUrl = process.env.CLIENT_URL;
  if (clientUrl && !clientUrl.includes('placeholder')) {
    pass(`CLIENT_URL configured for CORS: ${clientUrl}`);
  } else {
    warn(`CLIENT_URL is not set; defaults to http://localhost:5173`);
  }

  console.log('\n--- 2. MySQL Relational Database Verification ---');
  const mysqlHost = process.env.MYSQL_HOST || 'localhost';
  const mysqlPort = parseInt(process.env.MYSQL_PORT || '3306', 10);
  const mysqlUser = process.env.MYSQL_USER || 'root';
  const mysqlPassword = process.env.MYSQL_PASSWORD;
  const mysqlDatabase = process.env.MYSQL_DATABASE || 'mavi_interview_db';

  if (!mysqlPassword && mysqlPassword !== '') {
    fail('MYSQL_PASSWORD is not set', 'Define MYSQL_PASSWORD in your environment file.');
  }

  let mysqlConn = null;
  try {
    mysqlConn = await mysql.createConnection({
      host: mysqlHost,
      port: mysqlPort,
      user: mysqlUser,
      password: mysqlPassword,
      database: mysqlDatabase
    });

    const [pingRes] = await mysqlConn.query('SELECT 1 + 1 AS result');
    if (pingRes[0].result === 2) {
      pass(`MySQL connection established (${mysqlHost}:${mysqlPort}/${mysqlDatabase})`);
    }

    // Verify critical tables exist
    const [tables] = await mysqlConn.query(`
      SELECT TABLE_NAME FROM information_schema.TABLES 
      WHERE TABLE_SCHEMA = ?
    `, [mysqlDatabase]);

    const tableNames = tables.map(t => t.TABLE_NAME || t.table_name);
    const requiredTables = [
      'users',
      'roles',
      'user_roles',
      'recruiter_profiles',
      'recruiter_availability',
      'interview_requests',
      'interview_evaluations',
      'recruiter_reviews',
      'notifications',
      'audit_logs'
    ];

    let missingTables = [];
    for (const reqTable of requiredTables) {
      if (!tableNames.includes(reqTable)) {
        missingTables.push(reqTable);
      }
    }

    if (missingTables.length === 0) {
      pass(`All ${requiredTables.length} critical relational tables exist and are verified`);
    } else {
      fail(`Missing MySQL tables: ${missingTables.join(', ')}`, 'Run `npm run db:migrate` to execute database migrations.');
    }

    await mysqlConn.end();
  } catch (err) {
    fail(`MySQL connection failed: ${err.message}`, `Verify MySQL daemon is running on ${mysqlHost}:${mysqlPort} and credentials are correct.`);
  }

  console.log('\n--- 3. MongoDB Document Store Verification ---');
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    fail('MONGODB_URI is not set', 'Define MONGODB_URI=mongodb://localhost:27017/mavi-interview in your .env');
  } else {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
      pass(`MongoDB connection established: ${mongoose.connection.host}/${mongoose.connection.name}`);
      
      const collections = await mongoose.connection.db.listCollections().toArray();
      const colNames = collections.map(c => c.name);
      pass(`MongoDB verified with ${colNames.length} active collection(s) (${colNames.slice(0, 4).join(', ')}...)`);
      
      await mongoose.disconnect();
    } catch (err) {
      fail(`MongoDB connection failed: ${err.message}`, 'Verify MongoDB service is active and accessible via the URI.');
    }
  }

  console.log('\n--- 4. Supabase Auth & Storage Verification ---');
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseUrl.startsWith('https://')) {
    fail('SUPABASE_URL is missing or invalid', 'Set SUPABASE_URL to your Supabase project URL (https://<project>.supabase.co).');
  } else {
    pass(`SUPABASE_URL configured: ${supabaseUrl}`);
  }

  if (!supabaseAnonKey || supabaseAnonKey.length < 20) {
    fail('SUPABASE_ANON_KEY is missing or too short', 'Set SUPABASE_ANON_KEY from your Supabase API settings.');
  } else {
    pass(`SUPABASE_ANON_KEY format validated`);
  }

  if (!supabaseServiceKey || supabaseServiceKey.length < 20) {
    fail('SUPABASE_SERVICE_ROLE_KEY is missing or too short', 'Set SUPABASE_SERVICE_ROLE_KEY for server-side administrative access.');
  } else {
    pass(`SUPABASE_SERVICE_ROLE_KEY format validated`);
  }

  if (supabaseUrl && supabaseServiceKey) {
    try {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });
      let authCheckSuccess = false;
      let lastErrorMessage = '';
      for (let attempt = 1; attempt <= 3; attempt++) {
        const { error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1 });
        if (!error) {
          authCheckSuccess = true;
          break;
        }
        lastErrorMessage = error.message;
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
      if (authCheckSuccess) {
        pass(`Supabase Admin Auth client successfully authenticated`);
      } else {
        fail(`Supabase admin auth check failed: ${lastErrorMessage}`, 'Check that your SUPABASE_SERVICE_ROLE_KEY is valid.');
      }
    } catch (err) {
      fail(`Supabase client initialization error: ${err.message}`);
    }
  }

  console.log('\n--- 5. Google Gemini AI Verification ---');
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey || geminiKey.includes('placeholder') || geminiKey.length < 10) {
    warn('GEMINI_API_KEY appears to be a placeholder or missing', 'Set a valid GEMINI_API_KEY from Google AI Studio.');
  } else {
    pass(`GEMINI_API_KEY configured (length: ${geminiKey.length} chars)`);
  }

  console.log('\n--- 6. Security & Session Secrets ---');
  const jwtSecret = process.env.JWT_SECRET;
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

  if (!jwtSecret || jwtSecret === 'your_jwt_secret_key_here_change_in_production') {
    warn('JWT_SECRET is using default placeholder', 'Generate a cryptographically random secret in production.');
  } else {
    pass('JWT_SECRET configured');
  }

  if (!jwtRefreshSecret || jwtRefreshSecret === 'your_refresh_secret_key_here_change_in_production') {
    warn('JWT_REFRESH_SECRET is using default placeholder', 'Generate a cryptographically random secret in production.');
  } else {
    pass('JWT_REFRESH_SECRET configured');
  }

  console.log('\n==============================================================');
  console.log(`VERIFICATION SUMMARY: ${checksPassed} PASSED, ${checksFailed} FAILED, ${warnings} WARNING(S)`);
  console.log('==============================================================\n');

  if (checksFailed > 0) {
    console.error('❌ Production verification failed! Resolve the issues above before deploying.\n');
    process.exit(1);
  } else {
    console.log('✅ Environment and services are healthy and production-ready!\n');
    process.exit(0);
  }
}

runVerification().catch(err => {
  console.error('Unhandled verification error:', err);
  process.exit(1);
});

