/**
 * migrate_resume_analysis_records.js
 * Safe migration & data backfill for existing ResumeAnalysis records in MongoDB.
 *
 * Ensures:
 * 1. Exactly one isLatestSuccessful: true per candidate (highest versionNumber with COMPLETED status).
 * 2. Exactly one isLatestAttempt: true per candidate (highest versionNumber overall).
 * 3. All other records explicitly set to isLatestSuccessful: false, isLatestAttempt: false, isLatest: false.
 * 4. Backfills default values for extractionQuality, isPartial, retryCount, maxRetries.
 * 5. Idempotent and safe to run multiple times.
 */

const mongoose = require('mongoose');
const env = require('../config/env');
const ResumeAnalysis = require('../models/ResumeAnalysis');

async function migrateResumeRecords() {
  console.log('========================================================================');
  console.log('STARTING RESUME ANALYSIS DATA MIGRATION & RECONCILIATION');
  console.log('========================================================================\n');

  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB.\n');

  const distinctUsers = await ResumeAnalysis.distinct('userId');
  console.log(`Found ${distinctUsers.length} unique candidates in ResumeAnalysis collection.`);

  let totalUpdated = 0;
  let candidatesReconciled = 0;

  for (const userId of distinctUsers) {
    if (!userId) continue;

    // Fetch all versions for this candidate sorted by versionNumber descending
    const docs = await ResumeAnalysis.find({ userId }).sort({ versionNumber: -1, createdAt: -1 });
    if (docs.length === 0) continue;

    candidatesReconciled++;

    // 1. Determine latest attempt (highest versionNumber)
    const latestAttemptDoc = docs[0];

    // 2. Determine latest successful analysis (highest versionNumber with status COMPLETED or non-null atsScore)
    const latestSuccessfulDoc = docs.find(
      (d) => d.status === 'COMPLETED' || (d.atsScore !== null && d.status !== 'FAILED' && d.status !== 'RETRYABLE_FAILURE')
    );

    for (const doc of docs) {
      let modified = false;

      // Reconcile isLatestAttempt
      const isAttempt = doc._id.equals(latestAttemptDoc._id);
      if (doc.isLatestAttempt !== isAttempt) {
        doc.isLatestAttempt = isAttempt;
        modified = true;
      }

      // Reconcile isLatestSuccessful
      const isSuccess = latestSuccessfulDoc ? doc._id.equals(latestSuccessfulDoc._id) : false;
      if (doc.isLatestSuccessful !== isSuccess) {
        doc.isLatestSuccessful = isSuccess;
        modified = true;
      }

      // Reconcile isLatest (must mirror isLatestSuccessful)
      if (doc.isLatest !== isSuccess) {
        doc.isLatest = isSuccess;
        modified = true;
      }

      // Backfill extractionQuality if missing
      if (!doc.extractionQuality) {
        const words = doc.wordCount || (doc.rawText ? doc.rawText.split(/\s+/).filter(Boolean).length : 0);
        if (words >= 150) doc.extractionQuality = 'HIGH';
        else if (words >= 50) doc.extractionQuality = 'MEDIUM';
        else if (words > 0) doc.extractionQuality = 'POOR';
        else doc.extractionQuality = 'UNREADABLE';
        modified = true;
      }

      // Backfill isPartial
      if (doc.isPartial === undefined) {
        if (doc.status === 'COMPLETED') {
          doc.isPartial = false;
        } else if (doc.rawText && doc.rawText.length > 50) {
          doc.isPartial = true;
        } else {
          doc.isPartial = false;
        }
        modified = true;
      }

      // Backfill retry metadata
      if (doc.retryCount === undefined) {
        doc.retryCount = 0;
        modified = true;
      }
      if (doc.maxRetries === undefined) {
        doc.maxRetries = 3;
        modified = true;
      }

      if (modified) {
        await doc.save();
        totalUpdated++;
      }
    }
  }

  console.log(`Migration complete! Reconciled ${candidatesReconciled} candidates, updated ${totalUpdated} documents.\n`);

  // Verification step
  console.log('Verifying invariants across all candidates...');
  let invariantViolations = 0;

  for (const userId of distinctUsers) {
    if (!userId) continue;
    const docs = await ResumeAnalysis.find({ userId });
    const successCount = docs.filter((d) => d.isLatestSuccessful === true).length;
    const attemptCount = docs.filter((d) => d.isLatestAttempt === true).length;

    if (successCount > 1) {
      console.error(`INVARIANT VIOLATION: User ${userId} has ${successCount} documents with isLatestSuccessful = true`);
      invariantViolations++;
    }
    if (attemptCount !== 1) {
      console.error(`INVARIANT VIOLATION: User ${userId} has ${attemptCount} documents with isLatestAttempt = true`);
      invariantViolations++;
    }
  }

  if (invariantViolations === 0) {
    console.log('SUCCESS: All candidates strictly satisfy:');
    console.log(' - Exactly 1 isLatestAttempt per candidate');
    console.log(' - At most 1 isLatestSuccessful per candidate');
  } else {
    console.error(`FAILED: ${invariantViolations} invariant violations detected.`);
  }

  await mongoose.disconnect();
  console.log('\nDisconnected from MongoDB.');
}

if (require.main === module) {
  migrateResumeRecords().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = migrateResumeRecords;
