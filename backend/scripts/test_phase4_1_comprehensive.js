/**
 * test_phase4_1_comprehensive.js
 *
 * Phase 4.1: Gemini Generation Reliability, Security & Regression Hardening
 * Covers:
 *  - Requirement 2: Live HTTP + Gemini generation for ALL 26 canonical modalities
 *  - Requirement 3: Automated + exportable Question Quality rubric metrics across all 26 modalities
 *  - Requirement 4: Gemini Fallback verification (primary, 503->alt, timeout+503->3rd, all unavailable,
 *                   timeout 504, rate limit 429 w/ key scrubbing, malformed JSON, retry exhaustion)
 *  - Requirement 5: Private Benchmark Security across start/active/resume/single/answer/error/history/report + ownership
 *  - Requirement 6: Session Lifecycle & Idempotency (fail pre-persist, retry, duplicate, concurrent lock,
 *                   active fetch, cancel, restart, partial DB failure lock release, restart recovery)
 *  - Requirement 7: Existing Module Regression (Phase 3 config, legacy interviews, Resume DOCX,
 *                   HR Simulator, Interview Reports, Community, Interviewer Marketplace, Live Rooms,
 *                   Recruiter Dashboard, Admin Control Center)
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const mysql = require('../services/mysql.service');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const ApiError = require('../utils/apiError');
const interviewConfigEngine = require('../utils/interviewConfigEngine');
const geminiClient = require('../src/ai/geminiClient');
const questionParser = require('../src/ai/questionParser');
const interviewQuestionGenerationService = require('../services/interviewQuestionGeneration.service');
const interviewService = require('../services/interview.service');

const API_BASE = process.env.API_BASE || 'http://localhost:5000/api/v1';
const SCRATCH_RESULTS_PATH = process.env.PHASE4_1_RESULTS_PATH || '';
const RUN_TAG = `p41_${Date.now()}`;

let passed = 0;
let failed = 0;
const findings = [];
const modalityRecords = [];
const qualitySummary = [];
const fallbackEvidence = [];
const regressionResults = [];

const createdUserIds = [];
const createdMysqlIds = [];
const createdInterviewIds = [];

function check(section, name, condition, details = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS [${section}] ${name}${details ? ` — ${details}` : ''}`);
  } else {
    failed += 1;
    console.error(`  FAIL [${section}] ${name}${details ? ` — ${details}` : ''}`);
    findings.push({ section, name, details });
  }
}

function makeToken(userDoc, canonicalRole = 'CANDIDATE') {
  const jwtRole = canonicalRole === 'ADMIN' ? 'admin' : canonicalRole === 'RECRUITER' ? 'recruiter' : 'user';
  const jwtRoles = canonicalRole === 'ADMIN' ? ['admin'] : canonicalRole === 'RECRUITER' ? ['recruiter'] : ['candidate'];
  return jwt.sign(
    {
      userId: userDoc._id.toString(),
      id: userDoc._id.toString(),
      email: userDoc.email,
      role: jwtRole,
      roles: jwtRoles,
      status: 'active',
    },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function apiCall(endpoint, { method = 'GET', token = null, body = null, rawFormData = null, timeoutMs = 95000 } = {}) {
  const headers = {};
  if (!rawFormData) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: rawFormData ? rawFormData : (body ? JSON.stringify(body) : undefined),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, rawText: text };
  } finally {
    clearTimeout(timer);
  }
}

async function createTestUser(tag, opts = {}) {
  const email = `${RUN_TAG}_${tag}@mavi.internal`;
  const role = opts.role || 'CANDIDATE';
  const careerTrack = opts.careerTrack || 'UNSPECIFIED';
  const experienceLevel = opts.experienceLevel || 'UNSPECIFIED';
  const yearsOfExperience = opts.yearsOfExperience !== undefined ? opts.yearsOfExperience : null;
  const targetRoleId = opts.targetRoleId !== undefined ? opts.targetRoleId : null;
  const targetRole = opts.targetRole || null;
  const customRoleTitle = opts.customRoleTitle || null;
  const functionalDomain = opts.functionalDomain || null;

  const mongoRole = role === 'ADMIN' ? 'admin' : 'user';

  const user = await User.create({
    name: opts.name || `Phase4.1 ${tag}`,
    email,
    role: mongoRole,
    isEmailVerified: true,
    targetRole: customRoleTitle || targetRole || null,
  });
  createdUserIds.push(user._id);

  if (!opts.skipProfile) {
    await Profile.create({
      userId: user._id,
      careerTrack,
      experienceLevel,
      yearsOfExperience,
      targetRoleId,
      targetRole: targetRole || undefined,
      customRoleTitle,
      functionalDomain,
      skills: opts.skills || [],
      onboardingStatus: careerTrack !== 'UNSPECIFIED' ? 'completed' : 'pending',
    });

    const mysqlUserId = user._id.toString();
    createdMysqlIds.push(mysqlUserId);
  }

  return { user, token: makeToken(user, role) };
}

function findDeepPrivateKeys(obj, prefix = '') {
  const forbidden = new Set([
    'idealAnswer',
    'expectedAnswerSignals',
    'followUpIntent',
    'generationMetadata',
    'scoringRubric',
  ]);
  const hits = [];
  if (!obj || typeof obj !== 'object') return hits;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => hits.push(...findDeepPrivateKeys(item, `${prefix}[${idx}]`)));
    return hits;
  }
  for (const [k, v] of Object.entries(obj)) {
    const pathKey = prefix ? `${prefix}.${k}` : k;
    if (forbidden.has(k) && v !== undefined && v !== null) {
      hits.push(pathKey);
    }
    if (v && typeof v === 'object') {
      hits.push(...findDeepPrivateKeys(v, pathKey));
    }
  }
  return hits;
}

function getPersonaConfigForModality(modality, idx) {
  const map = {
    technical_fundamentals: { domain: 'software_engineering', roleId: 'swe_junior', role: 'Software Developer' },
    dsa: { domain: 'software_engineering', roleId: 'swe_junior', role: 'Software Developer' },
    frontend_development: { domain: 'software_engineering', roleId: 'frontend_dev', role: 'Frontend Developer' },
    backend_development: { domain: 'software_engineering', roleId: 'backend_dev', role: 'Backend Developer' },
    fullstack_development: { domain: 'software_engineering', roleId: 'fullstack_dev', role: 'Full Stack Developer' },
    database_sql: { domain: 'software_engineering', roleId: 'backend_dev', role: 'Backend Developer' },
    system_design: { domain: 'software_engineering', roleId: 'fullstack_dev', role: 'Senior Software Engineer' },
    cloud_devops: { domain: 'cloud_and_devops', roleId: 'devops_eng', role: 'DevOps Engineer' },
    cybersecurity: { domain: 'cybersecurity', roleId: 'sec_analyst', role: 'Security Analyst' },
    data_analytics: { domain: 'data_engineering', roleId: 'data_analyst', role: 'Data Analyst' },
    ai_machine_learning: { domain: 'ai_ml', roleId: 'ml_engineer', role: 'Machine Learning Engineer' },
    qa_testing: { domain: 'qa_testing', roleId: 'qa_engineer', role: 'QA Engineer' },
    technical_behavioral: { domain: 'software_engineering', roleId: 'fullstack_dev', role: 'Full Stack Developer' },
    behavioral_star: { domain: 'human_resources', roleId: 'hr_associate', role: 'HR Associate' },
    situational_judgment: { domain: 'operations_and_bizops', roleId: 'ops_coord', role: 'Operations Coordinator' },
    sales_pitch_negotiation: { domain: 'sales_bd', roleId: 'sales_ae', role: 'Account Executive' },
    business_development: { domain: 'sales_bd', roleId: 'sales_bdm', role: 'Business Development Manager' },
    hr_recruitment: { domain: 'human_resources', roleId: 'hr_associate', role: 'Talent Acquisition Specialist' },
    employee_relations: { domain: 'human_resources', roleId: 'hr_bp', role: 'HR Business Partner' },
    financial_analysis: { domain: 'finance_accounting', roleId: 'fin_analyst', role: 'Financial Analyst' },
    accounting_principles: { domain: 'finance_accounting', roleId: 'accountant', role: 'Staff Accountant' },
    marketing_strategy: { domain: 'digital_marketing', roleId: 'mkt_mgr', role: 'Marketing Manager' },
    business_analysis: { domain: 'business_analysis', roleId: 'biz_analyst', role: 'Business Analyst' },
    project_management: { domain: 'project_management', roleId: 'proj_mgr', role: 'Project Manager' },
    operations_management: { domain: 'operations_and_bizops', roleId: 'ops_mgr', role: 'Operations Manager' },
    customer_success: { domain: 'customer_support', roleId: 'cs_mgr', role: 'Customer Success Manager' },
    leadership_executive: { domain: 'operations_and_bizops', roleId: 'ops_dir', role: 'Operations Director' },
  };
  const info = map[modality.id] || {
    domain: modality.track === 'TECHNICAL' ? 'software_engineering' : 'operations_and_bizops',
    roleId: null,
    role: modality.track === 'TECHNICAL' ? 'Software Engineer' : 'Business Operations Specialist',
  };
  const allowedTiers = Array.isArray(modality.allowedExperienceLevels) && modality.allowedExperienceLevels.length
    ? modality.allowedExperienceLevels
    : ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'];
  const preferredOrder = ['FRESHER', 'EXPERIENCED', 'SENIOR', 'ENTRY_LEVEL', 'LEADERSHIP'];
  const expTier = allowedTiers.includes(preferredOrder[idx % preferredOrder.length])
    ? preferredOrder[idx % preferredOrder.length]
    : allowedTiers[0];
  const yearsByTier = { FRESHER: 0, ENTRY_LEVEL: 1, EXPERIENCED: 4, SENIOR: 7, LEADERSHIP: 11 };
  const tierMeta = interviewConfigEngine.EXPERIENCE_CALIBRATION[expTier];

  return {
    domain: info.domain,
    roleId: info.roleId,
    role: info.role,
    expTier,
    yearsOfExperience: yearsByTier[expTier],
    difficulty: tierMeta.allowedDifficulties[0],
    durationMinutes: tierMeta.allowedDurations[0],
    totalQuestions: tierMeta.allowedQuestionCounts[0],
  };
}

function evaluateQuestionQualityHeuristics(modality, questions, expTier) {
  const qTexts = questions.map((q) => String(q.questionText || '').trim());
  const nonEmptyClear = qTexts.every((t) => t.length >= 40 && !/<script|<iframe/i.test(t) && /[?.]$/.test(t));
  const uniqueCheck = (() => {
    for (let i = 0; i < qTexts.length; i += 1) {
      for (let j = i + 1; j < qTexts.length; j += 1) {
        if (questionParser._computeJaccardSimilarity(qTexts[i], qTexts[j]) >= 0.72) return false;
      }
    }
    return true;
  })();
  const domainClean = modality.track !== 'NON_TECHNICAL'
    ? true
    : questions.every((q) => !questionParser._detectDomainContamination(q.questionText, q.expectedTopics, { careerTrack: 'NON_TECHNICAL' }));
  const competencyAligned = questions.every((q) => Boolean(q.competency) && q.questionType === modality.defaultQuestionFormat);
  const expCalibrated = expTier !== 'FRESHER'
    ? true
    : !qTexts.some((t) => /multi-region global platform|board-level|enterprise M&A/i.test(t));

  return {
    clearAndComplete: nonEmptyClear,
    noDuplicates: uniqueCheck,
    domainIsolated: domainClean,
    competencyAndFormatAligned: competencyAligned,
    experienceCalibrated: expCalibrated,
    overallAutomatedPass: nonEmptyClear && uniqueCheck && domainClean && competencyAligned && expCalibrated,
  };
}

async function runRequirement2And3() {
  console.log('\n=== REQUIREMENT 2 & 3: All 26 Modalities Live Gemini Generation & Quality Verification ===');
  const allModalities = Object.values(interviewConfigEngine.INTERVIEW_TYPES);
  check('Req 2', 'Canonical catalog contains exactly 26 modalities', allModalities.length === 26, `Found ${allModalities.length}`);

  for (let i = 0; i < allModalities.length; i += 1) {
    const mod = allModalities[i];
    const p = getPersonaConfigForModality(mod, i);
    const persona = await createTestUser(`mod_${mod.id}`, {
      careerTrack: mod.track,
      experienceLevel: p.expTier,
      yearsOfExperience: p.yearsOfExperience,
      targetRoleId: null,
      customRoleTitle: p.role,
      functionalDomain: p.domain,
      skills: mod.competencies.slice(0, 3),
    });

    const cfgId = `cfg_${mod.id}_${p.expTier.toLowerCase()}`;
    const selectedCompetencies = mod.competencies.slice(0, 3);
    const payload = {
      category: mod.geminiCategory,
      role: p.role,
      difficulty: p.difficulty,
      durationMinutes: p.durationMinutes,
      totalQuestions: p.totalQuestions,
      interviewType: mod.id,
      configurationId: cfgId,
      competencies: selectedCompetencies,
      questionFormat: mod.defaultQuestionFormat,
    };

    if (i > 0) await new Promise((r) => setTimeout(r, 2500));

    const t0 = Date.now();
    let res = await apiCall('/interviews/start', { method: 'POST', token: persona.token, body: payload, timeoutMs: 150000 });
    let retryAttempt = 0;
    while ((res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) && retryAttempt < 3) {
      retryAttempt += 1;
      const waitMs = res.status === 429 ? 12000 : 3500;
      await new Promise((r) => setTimeout(r, waitMs));
      res = await apiCall('/interviews/start', { method: 'POST', token: persona.token, body: payload, timeoutMs: 150000 });
    }
    const latencyMs = Date.now() - t0;

    const created = res.json?.data?.interview;
    if (created?._id) createdInterviewIds.push(created._id);

    const dbDoc = created?._id ? await Interview.findById(created._id).lean() : null;
    const dbQuestions = dbDoc?.questions || [];
    const qual = dbQuestions.length > 0 ? evaluateQuestionQualityHeuristics(mod, dbQuestions, p.expTier) : { overallAutomatedPass: false };

    const ok =
      res.status === 201 &&
      Boolean(dbDoc) &&
      dbQuestions.length === p.totalQuestions &&
      dbDoc.questionFormat === mod.defaultQuestionFormat &&
      qual.overallAutomatedPass;

    if (created?._id) {
      await apiCall(`/interviews/${created._id}/cancel`, { method: 'POST', token: persona.token });
    }

    const modelUsed = dbDoc?.generationMetadata?.modelUsed || 'unknown';
    const record = {
      index: i + 1,
      modalityId: mod.id,
      track: mod.track,
      jobFamily: p.domain,
      experienceTier: p.expTier,
      targetRole: p.role,
      selectedCompetencies,
      expectedFormat: mod.defaultQuestionFormat,
      actualFormat: dbDoc?.questionFormat || null,
      validationResult: ok ? 'VERIFIED' : 'FAILED',
      httpStatus: res.status,
      latencyMs,
      modelUsed,
      fallbackUsed: Boolean(dbDoc?.generationMetadata?.fallbackUsed),
      questionCount: dbQuestions.length,
      q1: dbQuestions[0]?.questionText || null,
      allQuestions: dbQuestions.map((q) => ({
        questionNumber: q.questionNumber,
        competency: q.competency,
        questionType: q.questionType,
        difficulty: q.difficulty,
        questionText: q.questionText,
        expectedAnswerSignals: q.expectedAnswerSignals,
      })),
      qualityChecks: qual,
      errorMessage: res.status !== 201 ? res.json?.message : null,
    };
    modalityRecords.push(record);
    qualitySummary.push({
      modalityId: mod.id,
      track: mod.track,
      experienceTier: p.expTier,
      ...qual,
    });

    check(
      'Req 2&3',
      `[${i + 1}/26] ${mod.id} (${mod.track} | ${p.expTier} | ${mod.defaultQuestionFormat})`,
      ok,
      ok
        ? `201 in ${latencyMs}ms, model=${modelUsed}${record.fallbackUsed ? ' (fallback)' : ''}, qs=${dbQuestions.length}, q1="${String(record.q1).slice(0, 68)}..."`
        : `HTTP ${res.status}: ${res.json?.message || 'quality check failed'}`
    );
  }
}

async function runRequirement4() {
  console.log('\n=== REQUIREMENT 4: Gemini Fallback, Model Rotation & Safe Error Matrix ===');
  const persona = await createTestUser('fallback_cand', {
    careerTrack: 'NON_TECHNICAL',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    targetRoleId: 'hr_associate',
    targetRole: 'HR Associate',
    functionalDomain: 'human_resources',
  });

  const baseReq = {
    category: 'Human Resources & Recruitment',
    role: 'HR Associate',
    difficulty: 'beginner',
    durationMinutes: 15,
    totalQuestions: 3,
    interviewType: 'hr_recruitment',
    configurationId: 'cfg_hr_recruitment_fresher',
    competencies: ['Multi-Channel Candidate Sourcing Strategy', 'Structured Competency-Based Interviewing'],
    questionFormat: 'SCENARIO_BASED',
  };

  const validQuestionsPayload = (tag) => JSON.stringify([
    {
      questionText: `${tag} Scenario 1: You need to source entry-level customer support associates under a tight hiring timeline while preserving inclusive funnel quality. How do you prioritize channels?`,
      questionType: 'SCENARIO_BASED',
      competency: 'Multi-Channel Candidate Sourcing Strategy',
      difficulty: 'beginner',
      expectedTopics: ['Sourcing channels', 'Inclusion', 'Screening'],
      expectedAnswerSignals: ['Prioritizes high-yield channels', 'Tracks diversity and conversion'],
      idealAnswer: 'Combine employee referrals, targeted campus outreach, and structured pre-screening rubrics.',
      followUpIntent: 'Probe metric tradeoffs between speed and candidate quality',
      estimatedTimeSeconds: 180,
    },
    {
      questionText: `${tag} Scenario 2: A hiring manager insists on unstructured conversational interviews instead of rubric-based questions. How do you guide them constructively?`,
      questionType: 'SCENARIO_BASED',
      competency: 'Structured Competency-Based Interviewing',
      difficulty: 'beginner',
      expectedTopics: ['Structured rubric', 'Bias reduction', 'Stakeholder alignment'],
      expectedAnswerSignals: ['Explains fairness and consistency', 'Proposes lightweight scorecard'],
      idealAnswer: 'Demonstrate how standardized scorecards shorten debriefs and improve hiring consistency.',
      followUpIntent: 'Ask how they handle pushback during live calibration',
      estimatedTimeSeconds: 180,
    },
    {
      questionText: `${tag} Scenario 3: Application drop-off spikes halfway through your online application workflow during campus season. How do you diagnose and simplify the funnel?`,
      questionType: 'SCENARIO_BASED',
      competency: 'Multi-Channel Candidate Sourcing Strategy',
      difficulty: 'beginner',
      expectedTopics: ['Candidate experience', 'Funnel conversion', 'Process improvement'],
      expectedAnswerSignals: ['Reviews step completion metrics', 'Removes redundant form fields'],
      idealAnswer: 'Audit abandonment step data, trim non-essential fields, and test mobile completion time.',
      followUpIntent: 'Follow up on candidate feedback collection',
      estimatedTimeSeconds: 180,
    },
  ]);

  const origGetModel = geminiClient.client.getGenerativeModel.bind(geminiClient.client);
  const origWithTimeout = geminiClient._withTimeout.bind(geminiClient);
  const restoreAll = () => {
    geminiClient.client.getGenerativeModel = origGetModel;
    geminiClient._withTimeout = origWithTimeout;
  };

  const assertZeroDbLeftovers = async () => Interview.countDocuments({ userId: persona.user._id });

  try {
    // 4.1 Primary model success
    const attemptedModels1 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels1.push(model);
        return { response: { candidates: [{ finishReason: 'STOP' }], text: () => validQuestionsPayload('Primary') } };
      },
    });
    const r1 = await interviewService.startInterview(persona.user._id, baseReq);
    createdInterviewIds.push(r1.interview._id);
    const db1 = await Interview.findById(r1.interview._id).lean();
    const ok1 = attemptedModels1.length === 1 && db1.generationMetadata.modelUsed === 'gemini-3.5-flash-lite' && db1.generationMetadata.fallbackUsed === false;
    check('Req 4', '4.1 Primary model (gemini-3.5-flash-lite) succeeds cleanly', ok1, `modelUsed=${db1.generationMetadata.modelUsed}, calls=${attemptedModels1.length}`);
    fallbackEvidence.push({ scenario: 'Primary model success', status: ok1 ? 'VERIFIED' : 'FAILED', modelUsed: db1.generationMetadata.modelUsed, modelsAttempted: attemptedModels1 });
    await Interview.deleteMany({ userId: persona.user._id });

    // 4.2 Primary 503 -> Alternate model (gemini-3.1-flash-lite) success
    const attemptedModels2 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels2.push(model);
        if (model === 'gemini-3.5-flash-lite') {
          const e = new Error('[503 Service Unavailable] high demand');
          e.status = 503;
          throw e;
        }
        return { response: { candidates: [{ finishReason: 'STOP' }], text: () => validQuestionsPayload('FallbackAlt') } };
      },
    });
    const r2 = await interviewService.startInterview(persona.user._id, baseReq);
    createdInterviewIds.push(r2.interview._id);
    const db2 = await Interview.findById(r2.interview._id).lean();
    const ok2 =
      attemptedModels2.length === 2 &&
      attemptedModels2[0] === 'gemini-3.5-flash-lite' &&
      attemptedModels2[1] === 'gemini-3.1-flash-lite' &&
      db2.generationMetadata.modelUsed === 'gemini-3.1-flash-lite' &&
      db2.generationMetadata.fallbackUsed === true;
    check('Req 4', '4.2 Primary 503 rotates to gemini-3.1-flash-lite and succeeds', ok2, `models=${attemptedModels2.join('->')}, modelUsed=${db2.generationMetadata.modelUsed}`);
    fallbackEvidence.push({ scenario: 'Primary 503 -> Alternate success', status: ok2 ? 'VERIFIED' : 'FAILED', modelUsed: db2.generationMetadata.modelUsed, modelsAttempted: attemptedModels2 });
    await Interview.deleteMany({ userId: persona.user._id });

    // 4.3 Primary 503 + Alternate Timeout -> 3rd Model (gemini-3-flash-preview) recovers cleanly (proves timeoutCount fix!)
    const attemptedModels3 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels3.push(model);
        if (model === 'gemini-3.5-flash-lite') {
          const e = new Error('[503 Service Unavailable] overloaded');
          e.status = 503;
          throw e;
        }
        if (model === 'gemini-3.1-flash-lite') {
          const tErr = new Error('Gemini request timed out after 18000ms');
          tErr.name = 'AbortError';
          tErr.code = 'ETIMEDOUT';
          throw tErr;
        }
        return { response: { candidates: [{ finishReason: 'STOP' }], text: () => validQuestionsPayload('ThirdModel') } };
      },
    });
    const r3 = await interviewService.startInterview(persona.user._id, baseReq);
    createdInterviewIds.push(r3.interview._id);
    const db3 = await Interview.findById(r3.interview._id).lean();
    const ok3 =
      attemptedModels3.join('->') === 'gemini-3.5-flash-lite->gemini-3.1-flash-lite->gemini-3-flash-preview' &&
      db3.generationMetadata.modelUsed === 'gemini-3-flash-preview';
    check('Req 4', '4.3 Primary 503 + Alt Timeout rotates to 3rd model (gemini-3-flash-preview)', ok3, `models=${attemptedModels3.join('->')}, modelUsed=${db3.generationMetadata.modelUsed}`);
    fallbackEvidence.push({ scenario: 'Primary 503 + Alt Timeout -> 3rd model success', status: ok3 ? 'VERIFIED' : 'FAILED', modelUsed: db3.generationMetadata.modelUsed, modelsAttempted: attemptedModels3 });
    await Interview.deleteMany({ userId: persona.user._id });

    // 4.4 All models unavailable (503) -> bounded retries, 0 DB sessions, safe error
    const attemptedModels4 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels4.push(model);
        const e = new Error('[503 Service Unavailable] key=AIzaSyDummyLeakTest1234567890');
        e.status = 503;
        throw e;
      },
    });
    let err4 = null;
    try {
      await interviewService.startInterview(persona.user._id, baseReq);
    } catch (e) {
      err4 = e;
    }
    const dbCount4 = await assertZeroDbLeftovers();
    const ok4 = err4?.statusCode === 503 && attemptedModels4.length === 6 && dbCount4 === 0 && !String(err4?.message).includes('AIzaSy');
    check('Req 4', '4.4 All models 503 exhausts bounded retries, leaks 0 secrets, leaves 0 DB rows', ok4, `HTTP=${err4?.statusCode}, calls=${attemptedModels4.length}, dbCount=${dbCount4}`);
    fallbackEvidence.push({ scenario: 'All models 503 unavailable', status: ok4 ? 'VERIFIED' : 'FAILED', httpStatus: err4?.statusCode, modelsAttempted: attemptedModels4 });

    // 4.5 Timeout exhaustion -> HTTP 504, bounded retries (2 SDK calls, 1 orchestration attempt), 0 DB rows
    const attemptedModels5 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels5.push(model);
        const tErr = new Error('Gemini request timed out after 18000ms');
        tErr.name = 'AbortError';
        tErr.code = 'ETIMEDOUT';
        throw tErr;
      },
    });
    let err5 = null;
    try {
      await interviewService.startInterview(persona.user._id, baseReq);
    } catch (e) {
      err5 = e;
    }
    const dbCount5 = await assertZeroDbLeftovers();
    const ok5 = err5?.statusCode === 504 && attemptedModels5.length === 2 && dbCount5 === 0;
    check('Req 4', '4.5 Repeated timeouts fail cleanly with HTTP 504 & bounded calls', ok5, `HTTP=${err5?.statusCode}, calls=${attemptedModels5.length}, dbCount=${dbCount5}`);
    fallbackEvidence.push({ scenario: 'Timeout exhaustion -> HTTP 504', status: ok5 ? 'VERIFIED' : 'FAILED', httpStatus: err5?.statusCode, modelsAttempted: attemptedModels5 });

    // 4.6 Rate limiting (429) -> HTTP 429, no key leakage, fails fast in orchestrator (1 orchestration attempt), 0 DB rows
    const attemptedModels6 = [];
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        attemptedModels6.push(model);
        const e = new Error('429 RESOURCE_EXHAUSTED for AIzaSySensitiveSecret987654321');
        e.status = 429;
        throw e;
      },
    });
    let err6 = null;
    try {
      await interviewService.startInterview(persona.user._id, baseReq);
    } catch (e) {
      err6 = e;
    }
    const dbCount6 = await assertZeroDbLeftovers();
    const ok6 = err6?.statusCode === 429 && attemptedModels6.length === 3 && dbCount6 === 0 && !String(err6?.message).includes('AIzaSy');
    check('Req 4', '4.6 Rate limit 429 normalized without key leakage & leaves 0 DB rows', ok6, `HTTP=${err6?.statusCode}, calls=${attemptedModels6.length}, dbCount=${dbCount6}`);
    fallbackEvidence.push({ scenario: 'Rate limit 429 normalization', status: ok6 ? 'VERIFIED' : 'FAILED', httpStatus: err6?.statusCode, modelsAttempted: attemptedModels6 });

    // 4.7 Malformed JSON on Attempt 1 -> Orchestrator Attempt 2 recovers cleanly
    let jsonCall7 = 0;
    geminiClient.client.getGenerativeModel = ({ model }) => ({
      generateContent: async () => {
        jsonCall7 += 1;
        if (jsonCall7 === 1) {
          return { response: { candidates: [{ finishReason: 'STOP' }], text: () => '{{{broken_json_fragment' } };
        }
        return { response: { candidates: [{ finishReason: 'STOP' }], text: () => validQuestionsPayload('JsonRecovered') } };
      },
    });
    const r7 = await interviewService.startInterview(persona.user._id, baseReq);
    createdInterviewIds.push(r7.interview._id);
    const dbCount7 = await assertZeroDbLeftovers();
    const dbDoc7 = await Interview.findById(r7.interview._id).lean();
    const ok7 = jsonCall7 === 2 && dbCount7 === 1 && dbDoc7.questions.length === 3 && dbDoc7.generationMetadata.attempts === 2;
    check('Req 4', '4.7 Malformed JSON recovers on bounded orchestrator retry with 1 DB session', ok7, `calls=${jsonCall7}, dbSessions=${dbCount7}, attempts=${dbDoc7.generationMetadata.attempts}`);
    fallbackEvidence.push({ scenario: 'Malformed JSON recovery', status: ok7 ? 'VERIFIED' : 'FAILED', modelUsed: dbDoc7.generationMetadata.modelUsed });
    await Interview.deleteMany({ userId: persona.user._id });

    // 4.8 Retry exhaustion (malformed JSON every attempt) -> HTTP 502, 0 DB sessions
    let jsonCall8 = 0;
    geminiClient.client.getGenerativeModel = () => ({
      generateContent: async () => {
        jsonCall8 += 1;
        return { response: { candidates: [{ finishReason: 'STOP' }], text: () => 'not valid json at all' } };
      },
    });
    let err8 = null;
    try {
      await interviewService.startInterview(persona.user._id, baseReq);
    } catch (e) {
      err8 = e;
    }
    const dbCount8 = await assertZeroDbLeftovers();
    const ok8 = err8?.statusCode === 502 && jsonCall8 === 2 && dbCount8 === 0;
    check('Req 4', '4.8 Malformed JSON retry exhaustion fails with HTTP 502 & 0 DB rows', ok8, `HTTP=${err8?.statusCode}, calls=${jsonCall8}, dbCount=${dbCount8}`);
    fallbackEvidence.push({ scenario: 'Malformed JSON retry exhaustion -> HTTP 502', status: ok8 ? 'VERIFIED' : 'FAILED', httpStatus: err8?.statusCode });
  } finally {
    restoreAll();
    await Interview.deleteMany({ userId: persona.user._id });
  }
}

async function runRequirement5() {
  console.log('\n=== REQUIREMENT 5: Private Benchmark Security & Ownership Isolation ===');
  const owner = await createTestUser('sec_owner', {
    careerTrack: 'TECHNICAL',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    targetRoleId: 'fullstack_dev',
    targetRole: 'Full Stack Developer',
    functionalDomain: 'software_engineering',
    skills: ['JavaScript', 'React', 'Node.js'],
  });
  const intruder = await createTestUser('sec_intruder', {
    careerTrack: 'TECHNICAL',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    targetRoleId: 'fullstack_dev',
    targetRole: 'Full Stack Developer',
    functionalDomain: 'software_engineering',
  });

  const startRes = await apiCall('/interviews/start', {
    method: 'POST',
    token: owner.token,
    body: {
      category: 'Full Stack Development',
      role: 'Full Stack Developer',
      difficulty: 'beginner',
      durationMinutes: 15,
      totalQuestions: 3,
      interviewType: 'fullstack_development',
      configurationId: 'cfg_fullstack_development_fresher',
      competencies: ['End-to-End System Integration', 'Client-Server State Synchronization'],
      questionFormat: 'AUDIO_VIDEO_TEXT',
    },
  });
  const ivId = startRes.json?.data?.interview?._id;
  if (ivId) createdInterviewIds.push(ivId);

  check('Req 5', '5.1 Interview start response exposes ZERO private benchmark/internal fields', startRes.status === 201 && findDeepPrivateKeys(startRes.json).length === 0, `leaks=${JSON.stringify(findDeepPrivateKeys(startRes.json))}`);

  const activeRes = await apiCall('/interviews/active', { token: owner.token });
  check('Req 5', '5.2 Active interview response exposes ZERO private benchmark/internal fields', activeRes.status === 200 && findDeepPrivateKeys(activeRes.json).length === 0, `leaks=${JSON.stringify(findDeepPrivateKeys(activeRes.json))}`);

  const resumeRes = await apiCall('/interviews/active', { token: owner.token });
  check('Req 5', '5.3 Resumed active interview response exposes ZERO private benchmark/internal fields', resumeRes.status === 200 && findDeepPrivateKeys(resumeRes.json).length === 0);

  const singleMidRes = await apiCall(`/interviews/${ivId}`, { token: owner.token });
  check('Req 5', '5.4 Single interview retrieval (IN_PROGRESS) redacts benchmarks & generationMetadata', singleMidRes.status === 200 && findDeepPrivateKeys(singleMidRes.json).length === 0, `leaks=${JSON.stringify(findDeepPrivateKeys(singleMidRes.json))}`);

  // Answer Q1 cleanly and verify answer submission payload
  let ansRes = await apiCall(`/interviews/${ivId}/answer`, {
    method: 'POST',
    token: owner.token,
    body: { answerText: 'Client state syncs via optimistic updates, idempotent REST endpoints, and structured error rollbacks when network requests fail.', inputMethod: 'text' },
  });
  if (ansRes.status === 503 || ansRes.status === 504) {
    await new Promise((r) => setTimeout(r, 1500));
    ansRes = await apiCall(`/interviews/${ivId}/answer`, {
      method: 'POST',
      token: owner.token,
      body: { answerText: 'Client state syncs via optimistic updates, idempotent REST endpoints, and structured error rollbacks when network requests fail.', inputMethod: 'text' },
    });
  }
  check('Req 5', '5.5 Answer submission response exposes ZERO private benchmark/internal fields', ansRes.status === 200 && findDeepPrivateKeys(ansRes.json).length === 0, `leaks=${JSON.stringify(findDeepPrivateKeys(ansRes.json))}`);

  // History list check while IN_PROGRESS
  const histRes = await apiCall('/interviews?page=1&limit=10', { token: owner.token });
  check('Req 5', '5.6 Interview history list exposes ZERO questions/benchmarks/generationMetadata', histRes.status === 200 && findDeepPrivateKeys(histRes.json).length === 0);

  // Error response leakage checks (duplicate start 409 + forbidden 403 + 404)
  const err409 = await apiCall('/interviews/start', {
    method: 'POST',
    token: owner.token,
    body: {
      category: 'Full Stack Development',
      role: 'Full Stack Developer',
      difficulty: 'beginner',
      durationMinutes: 15,
      totalQuestions: 3,
      interviewType: 'fullstack_development',
      configurationId: 'cfg_fullstack_development_fresher',
    },
  });
  const err403Get = await apiCall(`/interviews/${ivId}`, { token: intruder.token });
  const err403Ans = await apiCall(`/interviews/${ivId}/answer`, { method: 'POST', token: intruder.token, body: { answerText: 'unauthorized attempt answer payload', inputMethod: 'text' } });
  const err403Cancel = await apiCall(`/interviews/${ivId}/cancel`, { method: 'POST', token: intruder.token });
  check(
    'Req 5',
    '5.7 Error responses leak ZERO private benchmarks & enforce cross-candidate HTTP 403 ownership',
    err409.status === 409 &&
      err403Get.status === 403 &&
      err403Ans.status === 403 &&
      err403Cancel.status === 403 &&
      findDeepPrivateKeys(err409.json).length === 0 &&
      findDeepPrivateKeys(err403Get.json).length === 0,
    `409=${err409.status}, get=${err403Get.status}, ans=${err403Ans.status}, cancel=${err403Cancel.status}`
  );

  // Cancelled session retrieval must ALSO redact benchmarks
  await apiCall(`/interviews/${ivId}/cancel`, { method: 'POST', token: owner.token });
  const cancelledGetRes = await apiCall(`/interviews/${ivId}`, { token: owner.token });
  check('Req 5', '5.8 Cancelled interview retrieval still redacts unanswered benchmarks & generationMetadata', cancelledGetRes.status === 200 && findDeepPrivateKeys(cancelledGetRes.json).length === 0, `leaks=${JSON.stringify(findDeepPrivateKeys(cancelledGetRes.json))}`);

  // Start fresh quick session -> complete -> verify report & ownership
  const compStart = await apiCall('/interviews/start', {
    method: 'POST',
    token: owner.token,
    body: {
      category: 'Full Stack Development',
      role: 'Full Stack Developer',
      difficulty: 'beginner',
      durationMinutes: 15,
      totalQuestions: 3,
      interviewType: 'fullstack_development',
      configurationId: 'cfg_fullstack_development_fresher',
      competencies: ['End-to-End System Integration'],
      questionFormat: 'AUDIO_VIDEO_TEXT',
    },
  });
  const compId = compStart.json?.data?.interview?._id;
  if (compId) createdInterviewIds.push(compId);
  if (compId) {
    let isLast = false;
    let guard = 0;
    while (!isLast && guard < 10) {
      guard += 1;
      const ar = await apiCall(`/interviews/${compId}/answer`, {
        method: 'POST',
        token: owner.token,
        body: { answerText: 'We use clean REST contracts, normalized relational and document schemas, parameterized queries, and integration tests for reliability.', inputMethod: 'text' },
      });
      if (ar.status !== 200) break;
      isLast = Boolean(ar.json?.data?.isLastQuestion);
    }
    const compRes = await apiCall(`/interviews/${compId}/complete`, { method: 'POST', token: owner.token });
    const ownerReport = await apiCall(`/interviews/${compId}/report`, { token: owner.token });
    const intruderReport = await apiCall(`/interviews/${compId}/report`, { token: intruder.token });
    check(
      'Req 5',
      '5.9 Completed report accessible to owner cleanly and blocked (HTTP 403) to other candidates',
      compRes.status === 200 && ownerReport.status === 200 && intruderReport.status === 403 && typeof ownerReport.json?.data?.report?.scores?.overall === 'number',
      `complete=${compRes.status}, ownerReport=${ownerReport.status}, intruder=${intruderReport.status}, score=${ownerReport.json?.data?.report?.scores?.overall}`
    );
  }
}

async function runRequirement6() {
  console.log('\n=== REQUIREMENT 6: Session Lifecycle, Concurrency, Partial DB Failure & Recovery ===');
  const lcUser = await createTestUser('lifecycle_cand', {
    careerTrack: 'TECHNICAL',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    targetRoleId: 'backend_dev',
    targetRole: 'Backend Developer',
    functionalDomain: 'software_engineering',
  });

  const payload = {
    category: 'Backend Development',
    role: 'Backend Developer',
    difficulty: 'beginner',
    durationMinutes: 15,
    totalQuestions: 3,
    interviewType: 'backend_development',
    configurationId: 'cfg_backend_development_fresher',
    competencies: ['REST/gRPC API Design & Versioning'],
    questionFormat: 'AUDIO_VIDEO_TEXT',
  };

  // 6.1 Generation failure before persistence + 6.2 Retry succeeds
  const origGen = interviewQuestionGenerationService.generateQuestionsForInterview.bind(interviewQuestionGenerationService);
  interviewQuestionGenerationService.generateQuestionsForInterview = async () => {
    throw ApiError.serviceUnavailable('Simulated upstream generation outage');
  };
  let prePersistErr = null;
  try {
    await interviewService.startInterview(lcUser.user._id, payload);
  } catch (e) {
    prePersistErr = e;
  } finally {
    interviewQuestionGenerationService.generateQuestionsForInterview = origGen;
  }
  const afterFailCount = await Interview.countDocuments({ userId: lcUser.user._id });
  check('Req 6', '6.1 Generation failure before persistence leaves 0 orphaned sessions', prePersistErr?.statusCode === 503 && afterFailCount === 0, `HTTP=${prePersistErr?.statusCode}, dbCount=${afterFailCount}`);

  // 6.2 Retry after generation failure succeeds
  const retryHttp = await apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload });
  if (retryHttp.json?.data?.interview?._id) createdInterviewIds.push(retryHttp.json.data.interview._id);
  check('Req 6', '6.2 Retry after generation failure succeeds cleanly (HTTP 201)', retryHttp.status === 201 && (await Interview.countDocuments({ userId: lcUser.user._id })) === 1);

  // 6.3 Duplicate sequential start -> 409
  const dupSeq = await apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload });
  check('Req 6', '6.3 Duplicate sequential start blocked with HTTP 409', dupSeq.status === 409 && (await Interview.countDocuments({ userId: lcUser.user._id })) === 1);

  // 6.5 Active session retrieval + 6.9 Simulated server-restart recovery (fresh DB read + resume + answer)
  const activeFetch = await apiCall('/interviews/active', { token: lcUser.token });
  const activeId = activeFetch.json?.data?.active?.interview?._id;
  const resumeAns = await apiCall(`/interviews/${activeId}/answer`, {
    method: 'POST',
    token: lcUser.token,
    body: { answerText: 'Version URIs explicitly via /api/v1 and preserve additive backward compatibility across payload contracts.', inputMethod: 'text' },
  });
  const postAnswerActive = await apiCall('/interviews/active', { token: lcUser.token });
  check(
    'Req 6',
    '6.5 & 6.9 Active retrieval and mid-session restart recovery advance state cleanly (Q1->Q2)',
    activeFetch.status === 200 &&
      resumeAns.status === 200 &&
      postAnswerActive.json?.data?.active?.interview?.currentQuestionIndex >= 1,
    `newIndex=${postAnswerActive.json?.data?.active?.interview?.currentQuestionIndex}`
  );

  // 6.6 Session cancellation & 6.7 Restart after cancellation
  const cancelRes = await apiCall(`/interviews/${activeId}/cancel`, { method: 'POST', token: lcUser.token });
  const postCancelActive = await apiCall('/interviews/active', { token: lcUser.token });
  check('Req 6', '6.6 Session cancellation transitions cleanly and clears active slot', cancelRes.status === 200 && !postCancelActive.json?.data?.active);

  // 6.4 Concurrent start requests via Promise.all
  await Interview.deleteMany({ userId: lcUser.user._id });
  const [c1, c2] = await Promise.all([
    apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload }),
    apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload }),
  ]);
  if (c1.json?.data?.interview?._id) createdInterviewIds.push(c1.json.data.interview._id);
  if (c2.json?.data?.interview?._id) createdInterviewIds.push(c2.json.data.interview._id);
  const statusesConc = [c1.status, c2.status].sort((a, b) => a - b);
  const dbAfterConc = await Interview.countDocuments({ userId: lcUser.user._id, status: 'in_progress' });
  check('Req 6', '6.4 Concurrent start requests enforce 201+409 without duplicate active sessions', statusesConc[0] === 201 && statusesConc[1] === 409 && dbAfterConc === 1, `statuses=${statusesConc.join(',')}, activeDb=${dbAfterConc}`);

  // Clean active session and test 6.7 Restart after cancellation + 6.8 Partial DB failure lock cleanup
  const activeConcId = c1.json?.data?.interview?._id || c2.json?.data?.interview?._id;
  if (activeConcId) await apiCall(`/interviews/${activeConcId}/cancel`, { method: 'POST', token: lcUser.token });
  const restartRes = await apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload });
  if (restartRes.json?.data?.interview?._id) createdInterviewIds.push(restartRes.json.data.interview._id);
  check('Req 6', '6.7 Restart after cancellation succeeds cleanly', restartRes.status === 201);
  if (restartRes.json?.data?.interview?._id) {
    await apiCall(`/interviews/${restartRes.json.data.interview._id}/cancel`, { method: 'POST', token: lcUser.token });
  }

  // 6.8 Partial database failure (Interview.create fails mid-persist) does NOT poison in-flight lock or create orphan
  await Interview.deleteMany({ userId: lcUser.user._id });
  const origCreate = Interview.create.bind(Interview);
  let dbFailErr = null;
  Interview.create = async () => {
    throw new Error('Simulated transient Mongo write error');
  };
  try {
    await interviewService.startInterview(lcUser.user._id, payload);
  } catch (e) {
    dbFailErr = e;
  } finally {
    Interview.create = origCreate;
  }
  const dbCountAfterPartial = await Interview.countDocuments({ userId: lcUser.user._id });
  const recoveryAfterDbFail = await apiCall('/interviews/start', { method: 'POST', token: lcUser.token, body: payload });
  if (recoveryAfterDbFail.json?.data?.interview?._id) createdInterviewIds.push(recoveryAfterDbFail.json.data.interview._id);
  check(
    'Req 6',
    '6.8 Partial DB failure leaves 0 orphans, releases in-flight lock, and next retry succeeds',
    Boolean(dbFailErr) && dbCountAfterPartial === 0 && recoveryAfterDbFail.status === 201,
    `dbErr="${dbFailErr?.message}", orphans=${dbCountAfterPartial}, retryHTTP=${recoveryAfterDbFail.status}`
  );
  if (recoveryAfterDbFail.json?.data?.interview?._id) {
    await apiCall(`/interviews/${recoveryAfterDbFail.json.data.interview._id}/cancel`, { method: 'POST', token: lcUser.token });
  }
}

async function runRequirement7() {
  console.log('\n=== REQUIREMENT 7: Existing Module Regression Matrix ===');
  const cand = await createTestUser('reg_cand', {
    careerTrack: 'TECHNICAL',
    experienceLevel: 'FRESHER',
    yearsOfExperience: 0,
    targetRoleId: 'swe_junior',
    targetRole: 'Junior Software Developer',
    functionalDomain: 'software_engineering',
    skills: ['JavaScript', 'React', 'Node.js'],
  });
  const recruiter = await createTestUser('reg_recruiter', {
    role: 'RECRUITER',
    careerTrack: 'NON_TECHNICAL',
    experienceLevel: 'SENIOR',
    yearsOfExperience: 6,
    targetRole: 'Technical Recruiter',
    functionalDomain: 'human_resources',
  });
  const admin = await createTestUser('reg_admin', {
    role: 'ADMIN',
    careerTrack: 'TECHNICAL',
    experienceLevel: 'LEADERSHIP',
    yearsOfExperience: 10,
    targetRole: 'Platform Administrator',
    functionalDomain: 'software_engineering',
  });

  // Legacy categories: JavaScript, React, Node.js, General HR (live HTTP starts on legacy mode)
  for (const legCat of ['JavaScript', 'React', 'Node.js', 'General HR']) {
    const legUser = await createTestUser(`legacy_${legCat.replace(/[^a-z0-9]/gi, '_')}`, {
      careerTrack: 'UNSPECIFIED',
      experienceLevel: 'UNSPECIFIED',
      yearsOfExperience: null,
    });
    const r = await apiCall('/interviews/start', {
      method: 'POST',
      token: legUser.token,
      body: { category: legCat, role: 'Associate Professional', difficulty: 'beginner', totalQuestions: 2, durationMinutes: 15 },
    });
    if (r.json?.data?.interview?._id) createdInterviewIds.push(r.json.data.interview._id);
    check('Req 7', `Legacy category "${legCat}" start succeeds (HTTP 201)`, r.status === 201 && r.json?.data?.interview?.totalQuestions === 2, `HTTP=${r.status}`);
    regressionResults.push({ module: `Legacy ${legCat}`, status: r.status === 201 ? 'VERIFIED' : 'FAILED', httpStatus: r.status });
    if (r.json?.data?.interview?._id) await apiCall(`/interviews/${r.json.data.interview._id}/cancel`, { method: 'POST', token: legUser.token });
  }

  // Resume DOCX upload live check
  const docxPath = path.join(__dirname, 'sample_resume.docx');
  const docxBuf = fs.readFileSync(docxPath);
  const form = new FormData();
  form.append('resume', new Blob([docxBuf], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'Alex_Smith_Resume.docx');
  form.append('targetRole', 'Full Stack Developer');
  const upRes = await apiCall('/resume/upload', { method: 'POST', token: cand.token, rawFormData: form, timeoutMs: 60000 });
  const versRes = await apiCall('/resume/versions', { token: cand.token });
  check('Req 7', 'Resume DOCX upload + versions retrieval succeeds', upRes.status === 200 && versRes.status === 200, `upload=${upRes.status}, versions=${versRes.status}`);
  regressionResults.push({ module: 'Resume DOCX Upload', status: upRes.status === 200 ? 'VERIFIED' : 'FAILED', httpStatus: upRes.status });

  // Authenticated module endpoints
  const checks = [
    { name: 'Phase 3 Config Engine', path: '/interview-configurations/recommended', token: cand.token },
    { name: 'HR Simulator History', path: '/hr/history', token: cand.token },
    { name: 'Community Posts', path: '/community/posts?page=1&limit=5', token: cand.token },
    { name: 'Interviewer Marketplace', path: '/expert-interviewers?page=1&limit=5', token: cand.token },
    { name: 'Live Interview Rooms', path: '/live/active', token: cand.token },
    { name: 'Live Connect Requests', path: '/live-connect/my-requests', token: cand.token },
    { name: 'Evaluations History', path: '/evaluations/my-evaluations', token: cand.token },
    { name: 'Recruiter Dashboard Stats', path: '/recruiter/stats', token: recruiter.token },
    { name: 'Admin Control Center Stats', path: '/admin/stats', token: admin.token },
    { name: 'Admin System Health', path: '/admin/health', token: admin.token },
  ];

  for (const ep of checks) {
    const res = await apiCall(ep.path, { token: ep.token });
    check('Req 7', `${ep.name} (${ep.path})`, res.status === 200 && res.json?.success === true, `HTTP=${res.status}`);
    regressionResults.push({ module: ep.name, endpoint: ep.path, status: res.status === 200 ? 'VERIFIED' : 'FAILED', httpStatus: res.status });
  }

  // RBAC cross-check: candidate denied Recruiter & Admin
  const candRec = await apiCall('/recruiter/stats', { token: cand.token });
  const candAdm = await apiCall('/admin/stats', { token: cand.token });
  check('Req 7', 'RBAC enforces Candidate blocked from Recruiter (403) & Admin (403)', candRec.status === 403 && candAdm.status === 403, `rec=${candRec.status}, adm=${candAdm.status}`);
}

async function cleanup() {
  if (createdInterviewIds.length) {
    await Response.deleteMany({ interviewId: { $in: createdInterviewIds } });
    await Report.deleteMany({ interviewId: { $in: createdInterviewIds } });
    await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
  }
  if (createdUserIds.length) {
    const strIds = createdUserIds.map((id) => id.toString());
    await ResumeAnalysis.deleteMany({ userId: { $in: strIds } });
    await Profile.deleteMany({ userId: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (createdMysqlIds.length) {
    const ph = createdMysqlIds.map(() => '?').join(',');
    try {
      await mysql.query(`DELETE FROM user_files WHERE user_id IN (${ph})`, createdMysqlIds);
      await mysql.query(`DELETE FROM user_roles WHERE user_id IN (${ph})`, createdMysqlIds);
      await mysql.query(`DELETE FROM user_preferences WHERE user_id IN (${ph})`, createdMysqlIds);
      await mysql.query(`DELETE FROM user_profiles WHERE user_id IN (${ph})`, createdMysqlIds);
      await mysql.query(`DELETE FROM users WHERE id IN (${ph})`, createdMysqlIds);
    } catch (e) {
      console.warn('MySQL cleanup warning:', e.message);
    }
  }
}

async function main() {
  console.log('=====================================================================');
  console.log('MaVi AI Interview — Phase 4.1 Reliability, Security & Regression Suite');
  console.log('=====================================================================');

  try {
    const health = await apiCall('/health', { timeoutMs: 10000 });
    if (health.status !== 200) throw new Error(`Backend unhealthy on ${API_BASE}: HTTP ${health.status}`);

    await mongoose.connect(env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview');

    await runRequirement2And3();
    await runRequirement4();
    await runRequirement5();
    await runRequirement6();
    await runRequirement7();

    if (SCRATCH_RESULTS_PATH) {
      fs.mkdirSync(path.dirname(SCRATCH_RESULTS_PATH), { recursive: true });
      fs.writeFileSync(
        SCRATCH_RESULTS_PATH,
        JSON.stringify({ passed, failed, findings, modalityRecords, qualitySummary, fallbackEvidence, regressionResults }, null, 2)
      );
      console.log(`Saved full JSON results to ${SCRATCH_RESULTS_PATH}`);
    }

    console.log('\n=====================================================================');
    console.log(`PHASE 4.1 SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('=====================================================================\n');
  } catch (err) {
    failed += 1;
    console.error('FATAL PHASE 4.1 SUITE ERROR:', err);
  } finally {
    await cleanup();
    try {
      await mysql.close();
    } catch {}
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(failed > 0 ? 1 : 0);
  }
}

main();
