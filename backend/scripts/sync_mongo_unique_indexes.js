const mongoose = require('mongoose');
const env = require('../config/env');

async function syncIndexes() {
  console.log('Connecting to MongoDB:', env.MONGODB_URI);
  await mongoose.connect(env.MONGODB_URI);
  const db = mongoose.connection.db;

  // 1. Inspect & Harden Responses collection index
  console.log('\n--- Checking responses collection indexes ---');
  const respCollection = db.collection('responses');
  const existingRespIndexes = await respCollection.indexes();
  const qNumIndex = existingRespIndexes.find((idx) => idx.name === 'interviewId_1_questionNumber_1');

  if (qNumIndex && !qNumIndex.unique) {
    console.log('Found non-unique interviewId_1_questionNumber_1 index. Dropping old index...');
    await respCollection.dropIndex('interviewId_1_questionNumber_1');
    console.log('Dropped old non-unique index.');
  }

  // Check for any duplicate records before creating unique index
  const dupResponses = await respCollection.aggregate([
    {
      $group: {
        _id: { interviewId: '$interviewId', questionNumber: '$questionNumber' },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]).toArray();

  if (dupResponses.length > 0) {
    console.error('CRITICAL: Duplicate responses exist. Cannot create unique index without resolution:', dupResponses);
    process.exit(1);
  }

  console.log('Creating unique compound index on responses ({ interviewId: 1, questionNumber: 1 })...');
  await respCollection.createIndex(
    { interviewId: 1, questionNumber: 1 },
    { unique: true, background: true, name: 'interviewId_1_questionNumber_1' }
  );
  console.log('Successfully created unique compound index on responses.');

  // 2. Inspect & Harden Reports collection index
  console.log('\n--- Checking reports collection indexes ---');
  const repCollection = db.collection('reports');
  const existingRepIndexes = await repCollection.indexes();
  const repInterviewIndex = existingRepIndexes.find((idx) => idx.name === 'interviewId_1');

  if (!repInterviewIndex || !repInterviewIndex.unique) {
    if (repInterviewIndex) {
      await repCollection.dropIndex('interviewId_1');
    }
    await repCollection.createIndex(
      { interviewId: 1 },
      { unique: true, background: true, name: 'interviewId_1' }
    );
    console.log('Created unique index on reports ({ interviewId: 1 }).');
  } else {
    console.log('Unique index on reports ({ interviewId: 1 }) is already active and verified.');
  }

  // 3. Ensure InterviewOperationLock indexes
  console.log('\n--- Checking interviewoperationlocks collection indexes ---');
  const lockCollection = db.collection('interviewoperationlocks');
  await lockCollection.createIndex(
    { lockKey: 1 },
    { unique: true, background: true, name: 'lockKey_1' }
  );
  await lockCollection.createIndex(
    { leaseExpiresAt: 1 },
    { expireAfterSeconds: 0, background: true, name: 'leaseExpiresAt_1_ttl' }
  );
  await lockCollection.createIndex(
    { lockedAt: 1 },
    { expireAfterSeconds: 60, background: true, name: 'lockedAt_1_ttl' }
  );
  console.log('Successfully created unique and TTL indexes on interviewoperationlocks.');

  // Verify all indexes
  const finalRespIndexes = await respCollection.indexes();
  const finalRepIndexes = await repCollection.indexes();
  const finalLockIndexes = await lockCollection.indexes();

  console.log('\n=== FINAL VERIFIED INDEXES ===');
  console.log('RESPONSES:', finalRespIndexes.map((i) => ({ name: i.name, unique: Boolean(i.unique) })));
  console.log('REPORTS:', finalRepIndexes.map((i) => ({ name: i.name, unique: Boolean(i.unique) })));
  console.log('OPERATION LOCKS:', finalLockIndexes.map((i) => ({ name: i.name, unique: Boolean(i.unique), expireAfterSeconds: i.expireAfterSeconds })));

  await mongoose.disconnect();
  console.log('\nIndex synchronization complete.');
}

syncIndexes().catch((err) => {
  console.error('Index sync failed:', err);
  process.exit(1);
});
