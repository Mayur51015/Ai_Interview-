const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const ResumeAnalysis = require('../models/ResumeAnalysis.js');
const resumeService = require('../services/resume.service.js');

const runVerification = async () => {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — ATS SCORE DISPLAY & DATA BINDING VERIFICATION');
  console.log('========================================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview');
  const userId = 'e7e52cc8-d4e9-4842-9902-4245c6575e1b';

  let passed = 0;
  let total = 0;

  const assert = (condition, msg) => {
    total++;
    if (condition) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
    }
  };

  // 1. Verify MongoDB Storage of ATS scores
  console.log('--- TEST 1: MongoDB Storage of ATS Scores ---');
  const allDocs = await ResumeAnalysis.find({ userId }).sort({ versionNumber: -1 });
  assert(allDocs.length >= 7, `Found ${allDocs.length} versions for target user in MongoDB (expected >= 7)`);

  const v7Doc = allDocs.find((d) => d.versionNumber === 7);
  assert(v7Doc && v7Doc.atsScore === 97, `v7 ATS score stored as integer: ${v7Doc?.atsScore}/100`);

  const v6Doc = allDocs.find((d) => d.versionNumber === 6);
  assert(v6Doc && v6Doc.atsScore === 91, `v6 ATS score stored as integer: ${v6Doc?.atsScore}/100`);

  const v5Doc = allDocs.find((d) => d.versionNumber === 5);
  assert(v5Doc && v5Doc.atsScore === 98, `v5 ATS score stored as integer: ${v5Doc?.atsScore}/100`);

  // 2. Verify resumeService.getLatestAnalysis returns correct score
  console.log('\n--- TEST 2: Service API - getLatestAnalysis ---');
  const latest = await resumeService.getLatestAnalysis(userId);
  assert(latest !== null, 'getLatestAnalysis returns a valid document');
  assert(latest.atsScore === 97, `getLatestAnalysis atsScore matches MongoDB v7: ${latest.atsScore}/100`);
  assert(latest.versionNumber === 7, `getLatestAnalysis versionNumber is 7 (got: ${latest.versionNumber})`);

  // 3. Verify resumeService.getVersions returns correct scores for pills
  console.log('\n--- TEST 3: Service API - getVersions ---');
  const versionsList = await resumeService.getVersions(userId);
  assert(versionsList.length >= 7, `getVersions returns array of ${versionsList.length} items`);

  const v7Summary = versionsList.find((v) => v.versionNumber === 7);
  assert(v7Summary && v7Summary.atsScore === 97, `v7 summary has atsScore: ${v7Summary?.atsScore}`);
  const v6Summary = versionsList.find((v) => v.versionNumber === 6);
  assert(v6Summary && v6Summary.atsScore === 91, `v6 summary has atsScore: ${v6Summary?.atsScore}`);
  const v5Summary = versionsList.find((v) => v.versionNumber === 5);
  assert(v5Summary && v5Summary.atsScore === 98, `v5 summary has atsScore: ${v5Summary?.atsScore}`);

  // 4. Verify resumeService.getVersionById supports versionId UUID, ObjectId, and versionNumber
  console.log('\n--- TEST 4: Service API - getVersionById ---');
  const byUuid = await resumeService.getVersionById(userId, v7Doc.versionId);
  assert(byUuid && byUuid.atsScore === 97, `getVersionById(UUID) resolves v7 atsScore: ${byUuid?.atsScore}`);

  const byObjectId = await resumeService.getVersionById(userId, v6Doc._id.toString());
  assert(byObjectId && byObjectId.atsScore === 91, `getVersionById(ObjectId) resolves v6 atsScore: ${byObjectId?.atsScore}`);

  const byNum = await resumeService.getVersionById(userId, '5');
  assert(byNum && byNum.atsScore === 98, `getVersionById('5') resolves v5 atsScore: ${byNum?.atsScore}`);

  // 5. Simulate Frontend Data Binding Logic for initial load, version switching, and refresh
  console.log('\n--- TEST 5: Frontend Data Binding Simulation (ResumePage.jsx) ---');

  const simulateFrontendBinding = (analysis, versions, selectedVersionId) => {
    const selectedVersion = versions.find(
      (v) =>
        (v.versionId && v.versionId === selectedVersionId) ||
        (v._id && v._id === selectedVersionId) ||
        (v.versionNumber && v.versionNumber === analysis?.versionNumber)
    );

    const rawScore =
      analysis?.atsScore !== null && analysis?.atsScore !== undefined
        ? analysis.atsScore
        : selectedVersion?.atsScore !== null && selectedVersion?.atsScore !== undefined
          ? selectedVersion.atsScore
          : null;

    const atsScore =
      rawScore !== null && rawScore !== undefined && !isNaN(Number(rawScore))
        ? Number(rawScore)
        : null;

    const displayedScore = atsScore !== null && atsScore !== undefined ? `${atsScore}/100` : '—/100';
    return { selectedVersion, atsScore, displayedScore };
  };

  // Case A: Initial mount with latest (v7)
  const initialMount = simulateFrontendBinding(latest, versionsList, latest.versionId);
  assert(initialMount.atsScore === 97, `Initial mount score is ${initialMount.atsScore} (displayed: ${initialMount.displayedScore})`);
  assert(initialMount.displayedScore === '97/100', 'Initial mount does NOT display —/100');

  // Case B: User clicks v6
  const switchV6 = simulateFrontendBinding(byObjectId, versionsList, v6Doc.versionId);
  assert(switchV6.atsScore === 91, `Switching to v6 score is ${switchV6.atsScore} (displayed: ${switchV6.displayedScore})`);
  assert(switchV6.displayedScore === '91/100', 'v6 selection displays 91/100');

  // Case C: User clicks v5
  const switchV5 = simulateFrontendBinding(byNum, versionsList, v5Doc.versionId);
  assert(switchV5.atsScore === 98, `Switching to v5 score is ${switchV5.atsScore} (displayed: ${switchV5.displayedScore})`);
  assert(switchV5.displayedScore === '98/100', 'v5 selection displays 98/100');

  // Case D: Optimistic click before getVersion network resolves
  const optimisticClick = simulateFrontendBinding(null, versionsList, v6Doc.versionId);
  assert(optimisticClick.atsScore === 91, `Optimistic switch to v6 without analysis resolved: ${optimisticClick.displayedScore}`);

  // Case E: Refresh page with slow latestRes
  const refreshFallback = simulateFrontendBinding(null, versionsList, versionsList[0].versionId);
  assert(refreshFallback.atsScore === 97, `Refresh page fallback to versions[0] resolves score: ${refreshFallback.displayedScore}`);

  console.log('\n========================================================================');
  console.log(`VERIFICATION COMPLETE: ${passed}/${total} assertions passed (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================');

  await mongoose.disconnect();
};

runVerification().catch((err) => {
  console.error('Verification failed with error:', err);
  process.exit(1);
});
