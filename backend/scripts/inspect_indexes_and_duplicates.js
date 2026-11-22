const mongoose = require('mongoose');
const env = require('../config/env');

async function check() {
  await mongoose.connect(env.MONGODB_URI);
  const db = mongoose.connection.db;

  const respIndexes = await db.collection('responses').indexes();
  const repIndexes = await db.collection('reports').indexes();
  const ivIndexes = await db.collection('interviews').indexes();

  console.log('=== RESPONSES INDEXES ===');
  console.log(JSON.stringify(respIndexes, null, 2));

  console.log('\n=== REPORTS INDEXES ===');
  console.log(JSON.stringify(repIndexes, null, 2));

  console.log('\n=== INTERVIEWS INDEXES ===');
  console.log(JSON.stringify(ivIndexes, null, 2));

  const dupResponses = await db.collection('responses').aggregate([
    {
      $group: {
        _id: { interviewId: '$interviewId', questionNumber: '$questionNumber' },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]).toArray();

  console.log('\n=== DUPLICATE RESPONSES (interviewId + questionNumber) ===');
  console.log(dupResponses);

  const dupReports = await db.collection('reports').aggregate([
    {
      $group: {
        _id: '$interviewId',
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]).toArray();

  console.log('\n=== DUPLICATE REPORTS (interviewId) ===');
  console.log(dupReports);

  const totalResponses = await db.collection('responses').countDocuments();
  const totalReports = await db.collection('reports').countDocuments();
  const totalInterviews = await db.collection('interviews').countDocuments();

  console.log(`\nTotals: ${totalInterviews} interviews, ${totalResponses} responses, ${totalReports} reports`);

  await mongoose.disconnect();
}

check().catch((err) => {
  console.error(err);
  process.exit(1);
});
