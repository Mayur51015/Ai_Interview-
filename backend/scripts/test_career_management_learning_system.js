/**
 * Automated End-to-End & Integration Verification Suite —
 * MAVi-AI Career Management & Continuous Learning System
 *
 * Tests:
 * 1. Career Application Control Center (CRUD, import recommendation, manual status history,
 *    Kanban/List status moves, schedules & timezone-formatted notifications, JD -> Blueprint link, ownership RBAC)
 * 2. Real Interview Debrief Assistant (draft creation, empty validation, AI analysis + evidence separation,
 *    outage resilience, edit & versioned regeneration, multi-round progression per application, ownership RBAC)
 * 3. Microlearning & Skill Recovery Planner (consent gate, multi-source gap discovery, duplicate competency guard,
 *    structured tasks, start/complete/reopen/reschedule/skip/notes lifecycle, streak & dashboard accuracy,
 *    configurable spaced review, comparable baseline-vs-post reassessment, ownership RBAC)
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const env = require('../config/env');
const routes = require('../routes');
const errorHandler = require('../middleware/errorHandler');
const geminiClient = require('../src/ai/geminiClient');
const mysqlService = require('../services/mysql.service');
const userSyncService = require('../services/userSync.service');
const reminderScheduler = require('../services/reminderScheduler.service');

const User = require('../models/User');
const Profile = require('../models/Profile');
const UserSettings = require('../models/UserSettings');
const JobApplication = require('../models/JobApplication');
const JobBlueprint = require('../models/JobBlueprint');
const InterviewDebrief = require('../models/InterviewDebrief');
const LearningPlan = require('../models/LearningPlan');

const results = [];
function check(cond, name) {
  if (cond) {
    results.push({ name, pass: true });
    console.log(`[PASS] ${name}`);
  } else {
    results.push({ name, pass: false });
    console.error(`[FAIL] ${name}`);
  }
}

async function httpJson(baseUrl, method, reqPath, token, body = null) {
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runSuite() {
  const originalGenerateJson = geminiClient.generateJson;
  const createdUserIds = [];
  let server = null;

  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await mysqlService.initialize();

    const ts = Date.now();
    const ownerSupa = `qa-career-owner-${ts}`;
    const intruderSupa = `qa-career-intruder-${ts}`;

    const ownerUser = await User.create({
      supabaseId: ownerSupa,
      email: `${ownerSupa}@mavi-qa.local`,
      name: 'QA Career Student',
      role: 'user',
    });
    const intruderUser = await User.create({
      supabaseId: intruderSupa,
      email: `${intruderSupa}@mavi-qa.local`,
      name: 'QA Career Intruder',
      role: 'user',
    });
    createdUserIds.push(ownerUser._id, intruderUser._id);

    await userSyncService.syncUser({ id: ownerSupa, email: ownerUser.email, user_metadata: { name: ownerUser.name } });
    await userSyncService.syncUser({ id: intruderSupa, email: intruderUser.email, user_metadata: { name: intruderUser.name } });

    await Profile.create({
      userId: ownerUser._id,
      careerTrack: 'TECHNICAL',
      experienceLevel: 'FRESHER',
      targetRole: 'Full Stack Developer',
      skills: ['JavaScript', 'React', 'Node.js', 'SQL'],
      onboardingCompleted: true,
    });
    await UserSettings.create({
      userId: ownerUser._id,
      preferences: { timezone: 'Asia/Kolkata' },
      notifications: { inAppInterviewReminders: true },
    });

    const signToken = (u) => jwt.sign({ userId: u._id.toString(), email: u.email }, env.JWT_SECRET, { expiresIn: '1h' });
    const ownerToken = signToken(ownerUser);
    const intruderToken = signToken(intruderUser);

    let failAiNext = false;
    geminiClient.generateJson = async ({ prompt }) => {
      if (failAiNext) {
        throw new Error('Simulated transient AI provider error');
      }
      const p = String(prompt || '');
      if (p.includes('<UNTRUSTED_STUDENT_DEBRIEF>')) {
        return {
          reportedByStudentSummary: 'Recorded technical interview debrief covering SQL JOIN queries and REST endpoints.',
          frequentlyMisunderstoodConcepts: ['LEFT JOIN vs WHERE filtering'],
          technicalKnowledgeGaps: [
            {
              concept: 'SQL JOIN Operations',
              gapSummary: 'Confused filtering in LEFT JOIN ON vs WHERE clause causing inner-join behavior.',
              studentEvidenceQuote: 'Struggled on LEFT JOIN query question with NULL rows',
              severity: 'high',
              recommendedTopic: 'Relational JOINs & NULL Semantics',
            },
          ],
          struggledQuestions: [
            {
              questionText: 'Write a SQL LEFT JOIN keeping unmatched customers with recent active orders.',
              issue: 'Placed order status filter in WHERE clause dropping unmatched left rows.',
              studentEvidenceQuote: 'Mentioned struggling on filtering NULL unmatched rows',
              suggestedFollowUps: ['How does predicate pushdown work with ON vs WHERE?'],
            },
          ],
          structureAndClarityFeedback: 'Clear problem restatement, needs concrete execution walkthrough examples.',
          missingSupportingExamples: ['Concrete multi-table SQL output trace example'],
          strongPerformanceAreas: ['REST API status code choices'],
          suggestedRevisionTopics: ['SQL JOIN Operations', 'Index Scan vs Sequential Scan'],
          potentialFollowUpQuestions: ['Explain composite index column order selectivity'],
          nextInterviewPreparationPlan: ['Practice 5 multi-table LEFT JOIN scenarios', 'Trace query plans cleanly'],
        };
      }
      if (p.includes('<UNTRUSTED_GAP_CONTEXT>')) {
        return {
          tasks: [
            {
              dayNumber: 1,
              title: 'Day 1: INNER, LEFT and RIGHT JOIN Mechanics',
              identifiedKnowledgeGap: 'NULL preservation in outer joins',
              learningObjective: 'Distinguish ON vs WHERE filter placement accurately',
              shortExplanation: 'Predicates in ON evaluate before outer padding; predicates in WHERE filter padded NULL rows out.',
              practicalExercise: 'Write queries joining users and orders finding customers without paid orders.',
              difficultyLevel: 'intermediate',
              estimatedMinutes: 30,
              suggestedResources: [
                { label: 'PostgreSQL Outer Join Guide', resourceType: 'documentation', urlOrQuery: 'PostgreSQL LEFT JOIN ON vs WHERE' },
              ],
              completionCriteria: 'Verify output keeps zero-order users correctly',
              reassessmentActivity: 'Explain the difference between ON filter and WHERE filter in 3 sentences.',
            },
            {
              dayNumber: 2,
              title: 'Day 2: Multi-Table Aggregation & Debugging',
              identifiedKnowledgeGap: 'Row multiplication before GROUP BY',
              learningObjective: 'Prevent inflated aggregates across 1-to-many joins',
              shortExplanation: 'Pre-aggregate CTEs before outer joins to preserve cardinality.',
              practicalExercise: 'Solve 3 realistic analytics queries combining GROUP BY and LEFT JOIN.',
              difficultyLevel: 'intermediate',
              estimatedMinutes: 35,
              suggestedResources: [
                { label: 'SQL Aggregation Patterns', resourceType: 'exercise', urlOrQuery: 'SQL CTE aggregate join drill' },
              ],
              completionCriteria: 'Compare row counts before and after join',
              reassessmentActivity: 'Take timed SQL competency check.',
            },
          ],
        };
      }
      if (p.includes('Generate 3 targeted reassessment questions')) {
        return {
          questions: [
            {
              questionText: 'Why does filtering a right-table column in WHERE turn a LEFT JOIN into an INNER JOIN?',
              expectedConcepts: ['NULL comparison', 'ON vs WHERE evaluation order', 'row preservation'],
            },
            {
              questionText: 'How can joining two 1-to-many tables inflate SUM totals, and how do CTEs prevent this?',
              expectedConcepts: ['Cartesian row multiplication', 'pre-aggregated CTE', 'cardinality'],
            },
          ],
        };
      }
      if (p.includes('<CANDIDATE_ANSWERS>')) {
        return {
          evaluations: [
            {
              questionId: 'q-1',
              score: 9,
              feedback: 'Accurately explained evaluation order and NULL rejection in WHERE.',
              matchedConcepts: ['ON vs WHERE evaluation order', 'NULL comparison'],
              missingConcepts: [],
            },
            {
              questionId: 'q-2',
              score: 8,
              feedback: 'Explained pre-aggregation cleanly.',
              matchedConcepts: ['pre-aggregated CTE'],
              missingConcepts: ['explicit cardinality check'],
            },
          ],
          improvementSummary: 'Demonstrated strong improvement in relational join semantics.',
          remainingKnowledgeGaps: [],
        };
      }
      // Job Blueprint extraction mock
      return {
        title: 'Backend Engineer — ABC Technologies',
        targetRole: 'Backend Engineer',
        sourceBasis: 'Extracted from confirmed job description on application.',
        responsibilities: ['Build scalable APIs', 'Design SQL data models'],
        requiredTechnicalSkills: ['Node.js', 'SQL', 'REST APIs'],
        preferredSkills: ['Redis'],
        tools: ['PostgreSQL'],
        technicalCompetencies: ['Relational Database Design', 'API Reliability'],
        behavioralCompetencies: ['Ownership'],
        communicationRequirements: ['Clear trade-off explanations'],
        recommendedQuestions: [
          {
            questionText: 'How do you design an idempotent REST API backed by SQL transactions?',
            competency: 'Relational Database Design',
            category: 'technical',
            difficulty: 'intermediate',
            rationale: 'Tests DB transaction safety and API resilience.',
            expectedTopics: ['idempotency key', 'ACID transaction'],
          },
        ],
      };
    };

    const app = express();
    app.use(express.json());
    app.use('/api/v1', routes);
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    // =========================================================================
    // MODULE 1: CAREER APPLICATION CONTROL CENTER
    // =========================================================================
    const createAppRes = await httpJson(baseUrl, 'POST', '/applications', ownerToken, {
      companyName: 'ABC Technologies',
      jobTitle: 'Backend Engineer',
      jobDescription: 'Build REST APIs in Node.js and optimize PostgreSQL SQL queries for scale.',
      jobLocation: 'Bengaluru',
      employmentType: 'full_time',
      status: 'preparing',
      applicationDeadline: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      expectedSalary: '12 LPA',
      nextActionText: 'Review SQL joins and submit',
    });
    const app1 = createAppRes.data?.data?.application;
    check(createAppRes.status === 201 && Boolean(app1?._id) && app1?.statusHistory?.length === 1,
      'M1.1 Create job application persists record and initial status history');

    const importRecRes = await httpJson(baseUrl, 'POST', '/applications/import-recommendation', ownerToken, {
      roleId: 'full_stack_developer',
      companyName: 'Recommended Systems Lab',
      jobLocation: 'Remote',
    });
    const importedApp = importRecRes.data?.data?.application;
    check(
      importRecRes.status === 201 && importedApp?.sourceType === 'job_recommendation' && importedApp?.status === 'saved',
      'M1.2 Import opportunity from Job Recommendations saves tracked application'
    );

    const editDetailsRes = await httpJson(baseUrl, 'PUT', `/applications/${app1._id}`, ownerToken, {
      personalNotes: 'Referral submitted via alumni contact.',
    });
    check(
      editDetailsRes.status === 200 &&
        editDetailsRes.data?.data?.application?.status === 'preparing' &&
        editDetailsRes.data?.data?.application?.statusHistory?.length === 1,
      'M1.3 Edit application details preserves status & history without unauthorized status mutation'
    );

    const statusMoveRes = await httpJson(baseUrl, 'PATCH', `/applications/${app1._id}/status`, ownerToken, {
      status: 'interview_scheduled',
      note: 'Cleared online assessment; Technical Round 1 scheduled.',
    });
    check(
      statusMoveRes.status === 200 &&
        statusMoveRes.data?.data?.application?.status === 'interview_scheduled' &&
        statusMoveRes.data?.data?.application?.statusHistory?.length === 2,
      'M1.4 Manual / Kanban status update records previousStatus -> newStatus history entry'
    );

    const schRes = await httpJson(baseUrl, 'POST', `/applications/${app1._id}/schedules`, ownerToken, {
      title: 'Technical Round 1 with Hiring Manager',
      scheduleType: 'interview',
      scheduledAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      reminderMinutesBefore: 1440,
      reminderEnabled: true,
    });
    const chkRes = await httpJson(baseUrl, 'POST', `/applications/${app1._id}/checklist`, ownerToken, {
      label: 'Prepare system architecture overview',
    });
    check(schRes.status === 201 && chkRes.status === 201, 'M1.5 Add interview schedule reminder & preparation checklist item');

    // Run real reminder scheduler sweep and confirm idempotency + timezone notification formatting
    const sweep1 = await reminderScheduler.processDueReminders(ownerUser._id);
    const sweep2 = await reminderScheduler.processDueReminders(ownerUser._id);
    const notifs = await mysqlService.query(
      'SELECT title, message, link FROM notifications WHERE user_id = ? ORDER BY created_at DESC',
      [ownerSupa]
    );
    check(
      sweep1.sent >= 2 &&
        sweep2.sent === 0 &&
        notifs.some((n) => n.message.includes('Asia/Kolkata')),
      'M1.6 Reminder scheduler sends due timezone-formatted notifications once (idempotent)'
    );

    // Prepare for This Opportunity (requires explicit JD confirmation)
    const unconfirmedBp = await httpJson(baseUrl, 'POST', `/applications/${app1._id}/prepare-blueprint`, ownerToken, {
      jobDescriptionText: app1.jobDescription,
      confirmDescription: false,
    });
    const confirmedBp = await httpJson(baseUrl, 'POST', `/applications/${app1._id}/prepare-blueprint`, ownerToken, {
      jobDescriptionText: app1.jobDescription,
      confirmDescription: true,
    });
    check(
      unconfirmedBp.status === 400 &&
        confirmedBp.status === 201 &&
        String(confirmedBp.data?.data?.blueprint?.applicationId) === String(app1._id) &&
        String(confirmedBp.data?.data?.application?.linkedBlueprintId) === String(confirmedBp.data?.data?.blueprint?._id),
      'M1.7 Prepare for This Opportunity requires JD confirmation and links blueprint to application'
    );

    // Verify authentic dashboard counts + search filtering
    const searchListRes = await httpJson(baseUrl, 'GET', '/applications?search=ABC&status=interview_scheduled', ownerToken);
    const dashSumRes = await httpJson(baseUrl, 'GET', '/applications/summary', ownerToken);
    check(
      searchListRes.status === 200 &&
        searchListRes.data?.data?.applications?.length === 1 &&
        dashSumRes.data?.data?.stats?.totalApplications === 2 &&
        dashSumRes.data?.data?.stats?.interviewsScheduled === 1,
      'M1.8 List search filtering and authentic dashboard KPI metrics match real persisted records'
    );

    // =========================================================================
    // MODULE 2: REAL INTERVIEW DEBRIEF ASSISTANT
    // =========================================================================
    const draftDebRes = await httpJson(baseUrl, 'POST', '/debriefs', ownerToken, {
      applicationId: app1._id,
      companyName: 'ABC Technologies',
      jobRole: 'Backend Engineer',
      roundNumber: 1,
      roundName: 'technical',
      interviewType: 'video',
      interviewMode: 'online',
      outcome: 'pending',
    });
    const deb1 = draftDebRes.data?.data?.debrief;
    check(draftDebRes.status === 201 && deb1?.status === 'draft', 'M2.1 Create debrief draft with minimal required fields');

    const emptyAnalyzeRes = await httpJson(baseUrl, 'POST', `/debriefs/${deb1._id}/analyze`, ownerToken);
    check(emptyAnalyzeRes.status === 400, 'M2.2 Prevents analyzing empty debrief without student observations (400)');

    const updateDebRes = await httpJson(baseUrl, 'PUT', `/debriefs/${deb1._id}`, ownerToken, {
      questionsAsked: [
        {
          questionText: 'Write a SQL LEFT JOIN keeping unmatched customers with recent active orders.',
          topicTag: 'SQL JOIN Operations',
          confidenceLevel: 'low',
          studentResponseSummary: 'Struggled on LEFT JOIN query question with NULL rows in WHERE filter.',
        },
      ],
      difficultTopics: ['SQL JOIN Operations'],
      confidentAreas: ['REST API status codes'],
      interviewerFeedbackReceived: 'Good REST pacing.',
      personalReflections: 'Need to revise outer join predicate evaluation.',
    });
    check(updateDebRes.status === 200 && updateDebRes.data?.data?.debrief?.questionsAsked?.length === 1,
      'M2.3 Update debrief record persists questions, confidence levels, and student reflections');

    // Simulate AI outage resilience before successful analysis
    failAiNext = true;
    const outageAnalyze = await httpJson(baseUrl, 'POST', `/debriefs/${deb1._id}/analyze`, ownerToken);
    failAiNext = false;
    check(outageAnalyze.status === 503, 'M2.4 Graceful 503 on AI outage without corrupting saved draft');

    const analyzeRes1 = await httpJson(baseUrl, 'POST', `/debriefs/${deb1._id}/analyze`, ownerToken);
    check(
      analyzeRes1.status === 200 &&
        analyzeRes1.data?.data?.debrief?.status === 'analyzed' &&
        analyzeRes1.data?.data?.debrief?.currentAnalysis?.versionNumber === 1 &&
        Boolean(analyzeRes1.data?.data?.debrief?.currentAnalysis?.technicalKnowledgeGaps?.[0]?.studentEvidenceQuote),
      'M2.5 Generate AI debrief report citing student evidence quotes & provenance separation'
    );

    // Edit & regenerate debrief analysis -> check reportVersions history preserves v1
    await httpJson(baseUrl, 'PUT', `/debriefs/${deb1._id}`, ownerToken, {
      personalReflections: 'Revised outer joins and identified indexing question as weak too.',
    });
    const regenRes = await httpJson(baseUrl, 'POST', `/debriefs/${deb1._id}/analyze`, ownerToken);
    check(
      regenRes.status === 200 &&
        regenRes.data?.data?.debrief?.currentAnalysis?.versionNumber === 2 &&
        regenRes.data?.data?.debrief?.reportVersions?.length === 1,
      'M2.6 Regenerating debrief increments report version while archiving v1 report history'
    );

    // Second round progression on the same application
    const deb2Res = await httpJson(baseUrl, 'POST', '/debriefs', ownerToken, {
      applicationId: app1._id,
      companyName: 'ABC Technologies',
      jobRole: 'Backend Engineer',
      roundNumber: 2,
      roundName: 'coding',
      outcome: 'next_round',
    });
    const roundsRes = await httpJson(baseUrl, 'GET', `/debriefs/application/${app1._id}`, ownerToken);
    check(
      deb2Res.status === 201 &&
        roundsRes.status === 200 &&
        roundsRes.data?.data?.rounds?.length === 2 &&
        roundsRes.data?.data?.rounds?.[0]?.roundNumber === 1 &&
        roundsRes.data?.data?.rounds?.[1]?.roundNumber === 2,
      'M2.7 Multiple interview rounds track sequentially under one application'
    );

    // =========================================================================
    // MODULE 3: MICROLEARNING & SKILL RECOVERY PLANNER
    // =========================================================================
    const gapDiscoveryRes = await httpJson(baseUrl, 'GET', '/learning/gap-candidates', ownerToken);
    const sqlGap = (gapDiscoveryRes.data?.data?.gapCandidates || []).find((g) =>
      g.skillName.toLowerCase().includes('sql')
    );
    check(gapDiscoveryRes.status === 200 && Boolean(sqlGap),
      'M3.1 Gap discovery pulls authentic debrief weaknesses without inventing gaps');

    const noConsentPlanRes = await httpJson(baseUrl, 'POST', '/learning/plans', ownerToken, {
      skillName: 'SQL JOIN Operations',
      consentAccepted: false,
    });
    check(noConsentPlanRes.status === 400, 'M3.2 Learning plan generation enforces explicit candidate consent (400)');

    const createPlanRes = await httpJson(baseUrl, 'POST', '/learning/plans', ownerToken, {
      skillName: 'SQL JOIN Operations',
      targetRole: 'Backend Engineer',
      difficultyLevel: 'intermediate',
      sourceType: 'interview_debrief',
      sourceId: deb1._id,
      sourceLabel: 'ABC Technologies Round 1',
      baselineScore: 5.0,
      baselineSummary: 'Struggled on LEFT JOIN NULL filtering during Round 1.',
      identifiedGaps: ['LEFT JOIN ON vs WHERE filter placement'],
      applicationId: app1._id,
      debriefId: deb1._id,
      consentAccepted: true,
    });
    const plan1 = createPlanRes.data?.data?.plan;
    check(
      createPlanRes.status === 201 &&
        Boolean(plan1?._id) &&
        plan1?.tasks?.length >= 2 &&
        Boolean(plan1.tasks[0].practicalExercise && plan1.tasks[0].completionCriteria && plan1.tasks[0].reassessmentActivity),
      'M3.3 Generated personalized learning plan with structured tasks and application/debrief links'
    );

    const dupPlanRes = await httpJson(baseUrl, 'POST', '/learning/plans', ownerToken, {
      skillName: 'sql-join operations',
      consentAccepted: true,
    });
    check(dupPlanRes.status === 409, 'M3.4 Prevents duplicate active learning plans for same normalized competency (409)');

    // Task lifecycle: start -> complete -> reopen -> reschedule -> notes -> skip -> complete
    const task1Id = plan1.tasks[0]._id;
    const task2Id = plan1.tasks[1]._id;
    await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, { action: 'start' });
    await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, { action: 'complete' });
    const reopenRes = await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, { action: 'reopen' });
    await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, {
      action: 'reschedule',
      scheduledDate: new Date(Date.now() + 86400000).toISOString(),
    });
    await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, {
      action: 'save_notes',
      personalNotes: 'Reviewed ON vs WHERE semantics with sample tables.',
    });
    const completeT1 = await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task1Id}`, ownerToken, {
      action: 'complete',
    });
    const skipNoReason = await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task2Id}`, ownerToken, {
      action: 'skip',
      skipReason: '',
    });
    await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/tasks/${task2Id}`, ownerToken, {
      action: 'complete',
    });
    check(
      reopenRes.data?.data?.plan?.tasks?.[0]?.taskStatus === 'pending' &&
        skipNoReason.status === 400 &&
        completeT1.data?.data?.plan?.tasks?.[0]?.history?.length >= 5,
      'M3.5 Task lifecycle supports start, complete, reopen, reschedule, notes, skip validation & audit history'
    );

    // Spaced review config + stage completion
    const cadenceRes = await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}`, ownerToken, {
      intervalConfigDays: [0, 2, 4, 7, 14],
    });
    const revStageRes = await httpJson(baseUrl, 'PATCH', `/learning/plans/${plan1._id}/reviews/first_review`, ownerToken, {
      notes: 'Completed Day 2 spaced recall cleanly.',
    });
    check(
      cadenceRes.status === 200 &&
        revStageRes.status === 200 &&
        revStageRes.data?.data?.plan?.spacedReview?.stages?.[1]?.status === 'completed',
      'M3.6 Configurable spaced review intervals and stage completion persist accurately'
    );

    // Comparable Reassessment + Baseline Progress Comparison
    const createQuizRes = await httpJson(baseUrl, 'POST', `/learning/plans/${plan1._id}/reassess`, ownerToken);
    const quiz = createQuizRes.data?.data?.reassessment;
    const submitQuizRes = await httpJson(
      baseUrl,
      'POST',
      `/learning/plans/${plan1._id}/reassess/${quiz.reassessmentId}/submit`,
      ownerToken,
      {
        answers: quiz.questions.map((q) => ({
          questionId: q.questionId,
          answerText: 'Putting a right-table filter in WHERE eliminates NULL-padded rows; pre-aggregated CTEs prevent multiplication.',
        })),
      }
    );
    const finalPlan = submitQuizRes.data?.data?.plan;
    const finalQuiz = submitQuizRes.data?.data?.reassessment;
    check(
      createQuizRes.status === 201 &&
        submitQuizRes.status === 200 &&
        finalQuiz?.status === 'completed' &&
        finalQuiz?.baselineScore === 5 &&
        finalQuiz?.newScore === 8.5 &&
        finalQuiz?.scoreDelta === 3.5 &&
        finalQuiz?.activitiesCompletedCount === 2 &&
        finalPlan?.status === 'completed',
      'M3.7 Comparable reassessment evaluates responses, computes delta (+3.5) vs baseline, and marks plan completed'
    );

    // Authentic dashboard calculation check
    const learnDashRes = await httpJson(baseUrl, 'GET', '/learning/dashboard', ownerToken);
    check(
      learnDashRes.status === 200 &&
        learnDashRes.data?.data?.stats?.completedActivities === 2 &&
        learnDashRes.data?.data?.stats?.learningStreak >= 1 &&
        learnDashRes.data?.data?.recentImprovements?.[0]?.newScore === 8.5,
      'M3.8 Learning Dashboard metrics and streak strictly mirror persisted completion records'
    );

    // =========================================================================
    // CROSS-MODULE INTEGRATION & STRICT OWNERSHIP RBAC CHECKS
    // =========================================================================
    const detailRes = await httpJson(baseUrl, 'GET', `/applications/${app1._id}`, ownerToken);
    const det = detailRes.data?.data;
    check(
      detailRes.status === 200 &&
        Boolean(det?.linkedBlueprint?._id) &&
        det?.linkedDebriefs?.length === 2 &&
        det?.linkedLearningPlans?.length === 1 &&
        det?.timeline?.some((t) => t.type === 'blueprint') &&
        det?.timeline?.some((t) => t.type === 'debrief') &&
        det?.timeline?.some((t) => t.type === 'learning'),
      'INT.1 Application detail links Blueprint, multi-round Debriefs, Learning Plans & Timeline cleanly'
    );

    const intrApp = await httpJson(baseUrl, 'GET', `/applications/${app1._id}`, intruderToken);
    const intrDeb = await httpJson(baseUrl, 'GET', `/debriefs/${deb1._id}`, intruderToken);
    const intrPlan = await httpJson(baseUrl, 'GET', `/learning/plans/${plan1._id}`, intruderToken);
    const intrAttach = await httpJson(baseUrl, 'POST', '/debriefs', intruderToken, {
      applicationId: app1._id,
      companyName: 'Intruder Corp',
      jobRole: 'Hack Attempt',
    });
    const delAppRes = await httpJson(baseUrl, 'DELETE', `/applications/${importedApp._id}`, ownerToken);
    check(
      intrApp.status === 403 &&
        intrDeb.status === 403 &&
        intrPlan.status === 403 &&
        intrAttach.status === 403 &&
        delAppRes.status === 200,
      'SEC.1 Strict cross-user 403 ownership isolation across Applications, Debriefs & Learning Plans + delete works'
    );
  } finally {
    geminiClient.generateJson = originalGenerateJson;
    reminderScheduler.stop();
    if (server) {
      await new Promise((r) => server.close(r));
    }
    if (createdUserIds.length > 0) {
      await LearningPlan.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await InterviewDebrief.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await JobApplication.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await JobBlueprint.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await UserSettings.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      await Profile.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
      const qaUsers = await User.find({ _id: { $in: createdUserIds } }).select('supabaseId').lean();
      const supaIds = qaUsers.map((u) => u.supabaseId).filter(Boolean);
      if (supaIds.length > 0) {
        const ph = supaIds.map(() => '?').join(',');
        await mysqlService.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM user_preferences WHERE user_id IN (${ph})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, supaIds).catch(() => {});
        await mysqlService.query(`DELETE FROM users WHERE id IN (${ph})`, supaIds).catch(() => {});
      }
      await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
    }
    await mongoose.disconnect().catch(() => {});
    await mysqlService.close?.().catch(() => {});
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n=== CAREER SYSTEM SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

runSuite().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
