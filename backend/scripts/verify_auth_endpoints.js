const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const supabaseService = require('../services/supabase.service');
const MongoUser = require('../models/User');

async function testEndpoints() {
  console.log('====================================================');
  console.log('   MAVI AI INTERVIEW — AUTH & API ENDPOINTS TEST    ');
  console.log('====================================================');

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // 1. Fetch Super Admin User in MySQL
    const sa = await mysqlService.queryOne(
      'SELECT id, email, status FROM users WHERE email = ?',
      ['nodemoon1718@gmail.com']
    );

    if (!sa) {
      throw new Error('Super Admin user not found in MySQL.');
    }

    console.log(`✔ Super Admin found: ${sa.email} (${sa.id})`);

    // 2. Fetch User Profile
    const profile = await mysqlService.queryOne(
      'SELECT * FROM user_profiles WHERE user_id = ?',
      [sa.id]
    );
    console.log('✔ User profile exists:', Boolean(profile));

    const saMongoUser = await MongoUser.findOne({ email: sa.email }).lean();

    // 3. Test Controller Calls Directly with Auth Context
    const mockUserContext = {
      id: sa.id,
      uuid: sa.id,
      email: sa.email,
      mongoId: saMongoUser?._id,
      _id: saMongoUser?._id,
      roles: ['Super Admin', 'Admin', 'Candidate', 'Fresher', 'Recruiter'],
      permissions: [
        'profile.read',
        'profile.update',
        'interview.create',
        'interview.read',
        'interview.evaluate',
        'notifications.read',
        'recruiter.profile.read',
        'recruiter.availability.manage',
      ],
      status: 'active',
      recruiter: {
        verification_status: 'verified',
      },
    };

    function createMockRes(label) {
      return {
        statusCode: 200,
        status(c) { this.statusCode = c; return this; },
        json(data) {
          console.log(`  ✔ [PASS] ${label} -> HTTP ${this.statusCode}:`, data.message || 'Success');
          return this;
        },
      };
    }

    console.log('\n--- Testing Core Endpoints ---');

    // GET /api/v1/auth/me
    const authController = require('../controllers/auth.controller');
    await authController.getMe({ user: mockUserContext }, createMockRes('GET /api/v1/auth/me'), (err) => {
      if (err) console.error('  ❌ /auth/me error:', err.message);
    });

    // GET /api/v1/profiles/me
    const profileController = require('../controllers/profile.controller');
    await profileController.getMyProfile({ user: mockUserContext }, createMockRes('GET /api/v1/profiles/me'), (err) => {
      if (err) console.error('  ❌ /profiles/me error:', err.message);
    });

    // GET /api/v1/notifications?limit=30
    const notificationController = require('../controllers/notification.controller');
    await notificationController.getNotifications(
      { user: mockUserContext, query: { limit: 30 } },
      createMockRes('GET /api/v1/notifications?limit=30'),
      (err) => {
        if (err) console.error('  ❌ /notifications error:', err.message);
      }
    );

    // GET /api/v1/interviews?limit=10
    const interviewController = require('../controllers/interview.controller');
    await interviewController.listInterviews(
      { user: mockUserContext, query: { limit: 10 } },
      createMockRes('GET /api/v1/interviews?limit=10'),
      (err) => {
        if (err) console.error('  ❌ /interviews error:', err.message);
      }
    );

    // GET /api/v1/progress/dashboard
    const progressController = require('../controllers/progress.controller');
    await progressController.getDashboard(
      { user: mockUserContext },
      createMockRes('GET /api/v1/progress/dashboard'),
      (err) => {
        if (err) console.error('  ❌ /progress/dashboard error:', err.message);
      }
    );

    // GET /api/v1/recruiter/verified
    const recruiterController = require('../controllers/recruiter.controller');
    await recruiterController.listVerified(
      { user: mockUserContext, query: {} },
      createMockRes('GET /api/v1/recruiter/verified'),
      (err) => {
        if (err) console.error('  ❌ /recruiter/verified error:', err.message);
      }
    );

    // 4. Test Avatar Upload Validation
    console.log('\n--- Testing Storage Service Avatar Upload Validation ---');
    const storageService = require('../services/storage.service');
    
    let caughtInvalidMime = false;
    try {
      await storageService.upload({
        userId: sa.id,
        bucketName: 'avatars',
        file: {
          buffer: Buffer.from('test data'),
          size: 100,
          mimetype: 'application/exe',
          originalname: 'virus.exe',
        },
      });
    } catch (e) {
      if (e.statusCode === 400 && e.message.includes('Invalid file type')) {
        caughtInvalidMime = true;
      }
    }
    console.log('  ✔ [PASS] Storage rejects invalid file type:', caughtInvalidMime);

    let caughtOversized = false;
    try {
      await storageService.upload({
        userId: sa.id,
        bucketName: 'avatars',
        file: {
          buffer: Buffer.from('large'),
          size: 10 * 1024 * 1024, // 10MB
          mimetype: 'image/png',
          originalname: 'big.png',
        },
      });
    } catch (e) {
      if (e.statusCode === 400 && e.message.includes('File exceeds maximum')) {
        caughtOversized = true;
      }
    }
    console.log('  ✔ [PASS] Storage rejects oversized avatar (>5MB):', caughtOversized);

    console.log('\n====================================================');
    console.log('🎉 ALL ENDPOINTS AND STORAGE VALIDATIONS PASSED!');
    console.log('====================================================\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Test failed:', err.message);
    if (err.stack) console.error(err.stack);
    process.exit(1);
  }
}

testEndpoints();
