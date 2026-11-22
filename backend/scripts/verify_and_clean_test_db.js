const mongoose = require('mongoose');
const mysql = require('../services/mysql.service');
require('dotenv').config({ path: './.env' });

async function verifyCleanliness() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/mavi-interview');
  const User = require('../models/User');
  const Profile = require('../models/Profile');
  const Interview = require('../models/Interview');
  const Response = require('../models/Response');
  const Report = require('../models/Report');
  const InterviewSessionLock = require('../models/InterviewSessionLock');

  const testMongoUsers = await User.find({ email: /p5_|p4_|p3_|test_/i });
  console.log('MongoDB Test Users remaining:', testMongoUsers.length);

  const ids = testMongoUsers.map(u => u._id);
  const testLocks = await InterviewSessionLock.find({ userId: { $in: ids } });
  const testInterviews = await Interview.find({ userId: { $in: ids } });
  console.log('MongoDB Test Locks remaining:', testLocks.length);
  console.log('MongoDB Test Interviews remaining:', testInterviews.length);

  const mysqlUsers = await mysql.query("SELECT id, email FROM users WHERE email LIKE '%p5_%' OR email LIKE '%p4_%' OR email LIKE '%test_%'");
  console.log('MySQL Test Users remaining:', Array.isArray(mysqlUsers) ? mysqlUsers.length : 0);

  if (testMongoUsers.length > 0) {
    const interviewIds = testInterviews.map(i => i._id);
    await Response.deleteMany({ interviewId: { $in: interviewIds } });
    await Report.deleteMany({ interviewId: { $in: interviewIds } });
    await Profile.deleteMany({ userId: { $in: ids } });
    await Interview.deleteMany({ userId: { $in: ids } });
    await InterviewSessionLock.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    console.log('Cleaned up Mongo test records');
  }

  if (Array.isArray(mysqlUsers) && mysqlUsers.length > 0) {
    await mysql.query("DELETE FROM users WHERE email LIKE '%p5_%' OR email LIKE '%p4_%' OR email LIKE '%test_%'");
    console.log('Cleaned up MySQL test records');
  }

  const remainingLocks = await InterviewSessionLock.countDocuments();
  console.log('Total remaining active session locks:', remainingLocks);

  await mongoose.disconnect();
  await mysql.close();
  console.log('Cleanliness check complete.');
}

verifyCleanliness().catch(err => {
  console.error(err);
  process.exit(1);
});
