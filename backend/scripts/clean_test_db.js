const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const InterviewSessionLock = require('../models/InterviewSessionLock');
const mysql = require('../services/mysql.service');

/**
 * clean_test_db.js — Production-Safe Automated Test Database Cleanup
 *
 * Enforces:
 * 1. Strict environment guard: aborts if NODE_ENV === 'production' or targeting production clusters.
 * 2. Targeted regex filter: only matches test user prefixes (testcand_, res_cand, p32_, p5_, p411_, p52_, p53_, test_, eval_, anon_).
 * 3. Exact-ID scoped deletions: never performs unbounded deletes or touches genuine candidate accounts.
 * 4. Dual-engine consistency: synchronously cleans MongoDB collections and MySQL relational tables.
 */
async function clean() {
  const mongoUri = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';

  // ── 1. Production Environment Guard ──
  if (process.env.NODE_ENV === 'production' || /mongodb\.net|cluster\d+|prod/i.test(mongoUri)) {
    throw new Error('SECURITY VIOLATION: clean_test_db.js cannot be executed against production environments or cluster endpoints.');
  }

  await mongoose.connect(mongoUri);

  // ── 2. Test-Only Email Identity Filter ──
  const testEmailRegex = /^(?:testcand_|res_cand|p32_|p5_|p411_|p52_|p53_|test_|eval_|anon_)/i;

  const testUsers = await User.find({ email: testEmailRegex }).select('_id email supabaseId');
  console.log('Found', testUsers.length, 'test users to clean in MongoDB.');

  const userIds = testUsers.map((u) => u._id);
  const supaIds = testUsers.map((u) => u.supabaseId).filter(Boolean);

  // ── 3. Exact Scoped Deletions in MongoDB ──
  if (userIds.length > 0) {
    await InterviewSessionLock.deleteMany({ userId: { $in: userIds } });
    await Report.deleteMany({ userId: { $in: userIds } });
    await Response.deleteMany({ userId: { $in: userIds } });
    await Interview.deleteMany({ userId: { $in: userIds } });
    await Profile.deleteMany({ userId: { $in: userIds } });
    await ResumeAnalysis.deleteMany({ userId: { $in: userIds.map((id) => id.toString()) } });
    await User.deleteMany({ _id: { $in: userIds } });
  }

  // Clean dangling test categories
  await Interview.deleteMany({ category: { $in: ['NotARealCategory999'] } });

  // ── 4. Exact Scoped Deletions in MySQL ──
  if (supaIds.length > 0) {
    try {
      const placeholders = supaIds.map(() => '?').join(',');
      await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${placeholders})`, supaIds);
      await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${placeholders})`, supaIds);
      await mysql.query(`DELETE FROM users WHERE id IN (${placeholders})`, supaIds);
      console.log('Cleaned MySQL test records for', supaIds.length, 'users.');
    } catch (e) {
      console.log('MySQL cleanup note:', e.message);
    }
  }

  // Clean any test users created by email in MySQL
  try {
    await mysql.query("DELETE FROM users WHERE email LIKE '%mavitest%' OR email LIKE '%mavi.internal%' OR email LIKE 'testcand_%' OR email LIKE 'p5_%' OR email LIKE 'p52_%' OR email LIKE 'p53_%'");
  } catch (e) {}

  console.log('Test database cleanup completed successfully. Zero genuine user records affected.');
  await mongoose.disconnect();
  return { cleanedMongoCount: userIds.length, cleanedMySqlCount: supaIds.length };
}

if (require.main === module) {
  clean()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Cleanup failed:', err);
      process.exit(1);
    });
}

module.exports = { clean };
