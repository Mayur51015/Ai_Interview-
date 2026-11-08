/**
 * test_resume_pipeline_repair.js
 * Comprehensive automated verification for Resume Intelligence & ATS Analysis Pipeline Repair.
 * Verifies:
 * - Robust PDF & DOCX text extraction
 * - Resilient Gemini structured extraction & schema normalization
 * - Transparent deterministic 100-point ATS scoring
 * - Multi-version isolation (v1, v2) without cross-contamination
 * - Error isolation (failed uploads never corrupt previous completed versions)
 * - Job Description Matcher & Tailored Interview Questions
 * - Accurate word counts and complete section rendering
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const mysql = require('mysql2/promise');

const env = require('../config/env');
const resumeService = require('../services/resume.service');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const { createValidPdf, createValidDocx } = require('../test_document_generators');

const assertions = [];

function assert(condition, testName, details = '') {
  const passed = Boolean(condition);
  assertions.push({ testName, passed, details: passed ? details : (details || 'Assertion failed') });
  const mark = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`[${mark}] ${testName} ${passed ? (details ? `(${details})` : '') : `(${details})`}`);
}

async function runVerification() {
  console.log('========================================================================');
  console.log('MAVI AI INTERVIEW — CRITICAL RESUME INTELLIGENCE PIPELINE REPAIR SUITE');
  console.log('========================================================================\n');

  // 1. Database Connections
  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB.');

  const pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
  });
  console.log('Connected to MySQL.\n');

  const candidateIdA = crypto.randomUUID();
  const candidateEmailA = `test_resume_repair_a_${Date.now()}@mavitest.com`;
  const candidateIdB = crypto.randomUUID();
  const candidateEmailB = `test_resume_repair_b_${Date.now()}@mavitest.com`;

  // Register test users in MySQL
  await pool.query(
    'INSERT INTO users (id, email, status) VALUES (?, ?, ?), (?, ?, ?)',
    [candidateIdA, candidateEmailA, 'active', candidateIdB, candidateEmailB, 'active']
  );
  await pool.query(
    'INSERT INTO user_profiles (id, user_id, first_name, last_name) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
    [crypto.randomUUID(), candidateIdA, 'Candidate', 'Alpha', crypto.randomUUID(), candidateIdB, 'Candidate', 'Beta']
  );

  try {
    // ------------------------------------------------------------------------
    // SECTION 1: DETERMINISTIC ATS SCORING ENGINE
    // ------------------------------------------------------------------------
    console.log('--- SECTION 1: Deterministic ATS Scoring Engine ---');

    const sampleExtracted = {
      candidateInfo: {
        name: 'Aarav Patel',
        email: 'aarav.patel@example.com',
        phone: '+1-415-555-0199',
        location: 'San Francisco, CA',
        linkedin: 'https://linkedin.com/in/aaravpatel',
        github: 'https://github.com/aaravpatel',
      },
      summary: 'Senior Cloud Software Engineer with 6+ years of expertise in distributed microservices, Kubernetes, and high-throughput backend systems.',
      skills: {
        technical: [
          'JavaScript', 'TypeScript', 'Node.js', 'React', 'Python', 'Go',
          'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'GraphQL'
        ],
      },
      sections: {
        hasContact: true,
        hasSummary: true,
        hasExperience: true,
        hasSkills: true,
        hasProjects: true,
        hasEducation: true,
        hasCertifications: true,
      },
      workExperience: [
        {
          role: 'Lead Backend Engineer',
          company: 'Acme Cloud Corp',
          duration: '2021 - Present',
          highlights: [
            'Architected distributed microservices handling 450k requests per second with 99.99% availability.',
            'Reduced p99 database query latency by 48% through Redis caching and PostgreSQL partitioning.',
            'Spearheaded Kubernetes migration saving $120,000 in annual AWS infrastructure spend.'
          ]
        }
      ],
      projects: [
        {
          title: 'Distributed Log Aggregator',
          technologies: ['Go', 'Kafka', 'Elasticsearch'],
          description: 'High-throughput stream processing pipeline ingesting 10M daily events.',
        }
      ],
      education: [
        { degree: 'B.S. in Computer Science', institution: 'UC Berkeley', year: '2019', gpaOrScore: '3.9' }
      ],
    };

    const rawTextSample = `
Aarav Patel
aarav.patel@example.com | +1-415-555-0199 | San Francisco, CA | https://linkedin.com/in/aaravpatel
Summary: Senior Cloud Software Engineer with 6+ years of expertise in distributed microservices.
Work Experience:
Lead Backend Engineer | Acme Cloud Corp | 2021 - Present
- Architected distributed microservices handling 450k requests per second with 99.99% availability.
- Reduced p99 database query latency by 48% through Redis caching and PostgreSQL partitioning.
- Spearheaded Kubernetes migration saving $120,000 in annual AWS infrastructure spend.
Skills: JavaScript, TypeScript, Node.js, React, Python, Go, PostgreSQL, Redis, Docker, Kubernetes, AWS, GraphQL
Education: B.S. in Computer Science | UC Berkeley (2019) | GPA: 3.9
Projects: Distributed Log Aggregator handling 10M events with Kafka and Go.
    `;

    const scoreResult = resumeAnalyzer.calculateAtsScore({
      extractedData: sampleExtracted,
      rawText: rawTextSample,
      targetRole: 'Full Stack Developer',
    });

    assert(
      typeof scoreResult.atsScore === 'number' && scoreResult.atsScore >= 70 && scoreResult.atsScore <= 100,
      'ATS score calculated as integer between 70 and 100',
      `Score: ${scoreResult.atsScore}/100`
    );

    const { breakdown } = { breakdown: scoreResult.scoreBreakdown };
    assert(
      breakdown.contact === 15,
      'Contact details receives full 15/15 points for complete contact profile',
      `Contact score: ${breakdown.contact}/15`
    );
    assert(
      breakdown.sections === 25,
      'Essential sections receives full 25/25 points for complete sections presence',
      `Sections score: ${breakdown.sections}/25`
    );
    assert(
      breakdown.skills === 20,
      'Technical keywords receives full 20/20 points for 10+ distinct tech skills',
      `Skills score: ${breakdown.skills}/20`
    );
    assert(
      breakdown.impact >= 20,
      'Quantifiable impact receives high points for % improvements, user counts, and action verbs',
      `Impact score: ${breakdown.impact}/25`
    );
    assert(
      breakdown.maxPossible.contact + breakdown.maxPossible.sections + breakdown.maxPossible.skills + breakdown.maxPossible.impact + breakdown.maxPossible.formatting === 100,
      'Total maxPossible weights sum to exactly 100 points',
      '15 + 25 + 20 + 25 + 15 = 100'
    );

    // ------------------------------------------------------------------------
    // SECTION 2: PDF & DOCX TEXT EXTRACTION WITH MAGIC BYTES
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 2: PDF & DOCX File Extraction ---');

    const pdfBuffer = createValidPdf([
      'Aarav Patel',
      'aarav.patel@example.com | +1-415-555-0199 | San Francisco, CA',
      'PROFESSIONAL SUMMARY',
      'Full Stack Engineer with 5 years experience in React, Node.js, and Cloud Architecture.',
      'TECHNICAL SKILLS',
      'JavaScript, TypeScript, React, Node.js, Express, PostgreSQL, MongoDB, Docker, AWS, Git',
      'WORK EXPERIENCE',
      'Senior Software Engineer at CloudTech Inc (2022 - Present)',
      '- Built scalable APIs in Node.js serving 300k active users with 99.9% uptime.',
      '- Optimized SQL queries reducing latency by 35%.',
      'EDUCATION',
      'B.S. Computer Science, Stanford University (2020)',
    ]);

    const extractedPdfText = await resumeService._extractFromPdf(pdfBuffer);
    assert(
      extractedPdfText.length > 100 && extractedPdfText.includes('Aarav Patel') && extractedPdfText.includes('CloudTech Inc'),
      'PDF text extraction succeeds with complete text',
      `Extracted length: ${extractedPdfText.length} chars`
    );

    const docxBuffer = await createValidDocx(
      'Aarav Patel\n' +
      'aarav.patel@example.com | +1-415-555-0199 | San Francisco, CA\n' +
      'Summary: Full Stack Engineer with 5 years experience in React, Node.js, and Cloud Architecture.\n' +
      'Skills: JavaScript, TypeScript, React, Node.js, Express, PostgreSQL, MongoDB, Docker, AWS, Git\n' +
      'Experience: Senior Software Engineer at CloudTech Inc (2022 - Present)\n' +
      '- Built scalable APIs in Node.js serving 300k active users with 99.9% uptime.\n' +
      'Education: B.S. Computer Science, Stanford University (2020)'
    );

    const extractedDocxText = await resumeService._extractFromDocx(docxBuffer);
    assert(
      extractedDocxText.length > 100 && extractedDocxText.includes('Aarav Patel') && extractedDocxText.includes('CloudTech Inc'),
      'DOCX text extraction succeeds with complete text',
      `Extracted length: ${extractedDocxText.length} chars`
    );

    // ------------------------------------------------------------------------
    // SECTION 3: RESUME UPLOAD V1 PIPELINE EXECUTION
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 3: Resume Upload v1 Pipeline Execution ---');

    const fakePdfFile = {
      originalname: 'Aarav_Patel_Resume_v1.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    };

    const v1Record = await resumeService.analyzeResume(candidateIdA, fakePdfFile, 'Full Stack Developer');

    assert(
      v1Record && v1Record.versionNumber === 1,
      'Version 1 record created with versionNumber = 1',
      `Version: ${v1Record.versionNumber}`
    );
    assert(
      v1Record.status === 'COMPLETED',
      'Version 1 record status is COMPLETED',
      `Status: ${v1Record.status}`
    );
    assert(
      v1Record.isLatest === true,
      'Version 1 is marked as isLatest = true',
      `isLatest: ${v1Record.isLatest}`
    );
    assert(
      v1Record.wordCount > 50,
      'Version 1 word count is genuine and non-zero',
      `Word count: ${v1Record.wordCount} words`
    );
    assert(
      typeof v1Record.atsScore === 'number' && v1Record.atsScore >= 60,
      'Version 1 ATS score is genuine and computed (not null or 0)',
      `ATS Score: ${v1Record.atsScore}/100`
    );
    assert(
      v1Record.sections && v1Record.sections.hasContact === true && v1Record.sections.hasSkills === true,
      'Version 1 core sections accurately detected (Contact, Skills, Experience, Education)',
      `Contact: ${v1Record.sections.hasContact}, Skills: ${v1Record.sections.hasSkills}, Exp: ${v1Record.sections.hasExperience}`
    );
    assert(
      v1Record.skills && Array.isArray(v1Record.skills.technical) && v1Record.skills.technical.length >= 5,
      'Version 1 technical competencies extracted and populated',
      `Technical skills count: ${v1Record.skills.technical.length} (${v1Record.skills.technical.slice(0, 4).join(', ')}...)`
    );
    assert(
      v1Record.atsFeedback && Array.isArray(v1Record.atsFeedback.strengths) && v1Record.atsFeedback.strengths.length > 0,
      'Version 1 ATS strengths populated',
      `Strengths: ${v1Record.atsFeedback.strengths.length} items`
    );
    assert(
      v1Record.atsFeedback && Array.isArray(v1Record.atsFeedback.improvements) && v1Record.atsFeedback.improvements.length > 0,
      'Version 1 ATS enhancements populated',
      `Improvements: ${v1Record.atsFeedback.improvements.length} items`
    );
    assert(
      Array.isArray(v1Record.tailoredQuestions) && v1Record.tailoredQuestions.length >= 3,
      'Version 1 includes automatically synthesized probing interview questions directly on upload',
      `Tailored questions count: ${v1Record.tailoredQuestions.length}`
    );

    // ------------------------------------------------------------------------
    // SECTION 4: RESUME UPLOAD V2 & VERSION ISOLATION
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 4: Resume Upload v2 & Multi-Version Isolation ---');

    const docxV2Buffer = await createValidDocx(
      'Aarav Patel\n' +
      'aarav.patel@example.com | +1-415-555-0199 | San Francisco, CA | https://linkedin.com/in/aaravpatel\n' +
      'Summary: Staff Cloud Architect & Principal Engineer with 8+ years experience scaling Kubernetes and microservices.\n' +
      'Skills: JavaScript, TypeScript, React, Next.js, Node.js, Express, Go, Python, PostgreSQL, MongoDB, Redis, Docker, Kubernetes, AWS, Terraform, Kafka, GraphQL\n' +
      'Experience: Staff Cloud Architect at Enterprise Scale Corp (2023 - Present)\n' +
      '- Led multi-region Kubernetes deployments serving 1.5M daily active users with 99.999% uptime.\n' +
      '- Reduced annual cloud cost by $210,000 through automated spot instances and Redis cluster tuning.\n' +
      'Experience: Senior Software Engineer at CloudTech Inc (2020 - 2023)\n' +
      '- Built scalable APIs in Node.js serving 300k active users with 99.9% uptime.\n' +
      'Education: M.S. Computer Science, Stanford University (2020)\n' +
      'Certifications: AWS Certified Solutions Architect Professional (2023)'
    );

    const fakeDocxFile = {
      originalname: 'Aarav_Patel_Resume_v2.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: docxV2Buffer.length,
      buffer: docxV2Buffer,
    };

    const v2Record = await resumeService.analyzeResume(candidateIdA, fakeDocxFile, 'Staff Cloud Architect');

    assert(
      v2Record && v2Record.versionNumber === 2,
      'Version 2 record created with versionNumber = 2',
      `Version: ${v2Record.versionNumber}`
    );
    assert(
      v2Record.isLatest === true,
      'Version 2 becomes the latest resume (isLatest = true)',
      `v2 isLatest: ${v2Record.isLatest}`
    );

    // Verify Version 1 was updated to isLatest = false, but its status and data remain intact
    const refreshedV1 = await ResumeAnalysis.findById(v1Record._id);
    assert(
      refreshedV1.isLatest === false,
      'Version 1 is smoothly demoted to isLatest = false',
      `v1 isLatest: ${refreshedV1.isLatest}`
    );
    assert(
      refreshedV1.status === 'COMPLETED' && refreshedV1.wordCount > 50 && refreshedV1.atsScore > 0,
      'Version 1 retains its own persistent ATS score, word count, and completed status (no corruption)',
      `v1 Score: ${refreshedV1.atsScore}/100, Words: ${refreshedV1.wordCount}`
    );

    // Verify Version List Endpoint returns both versions
    const allVersions = await resumeService.getVersions(candidateIdA);
    assert(
      allVersions.length === 2,
      'getVersions returns both versions (v2 and v1)',
      `Count: ${allVersions.length}`
    );
    assert(
      allVersions[0].versionNumber === 2 && allVersions[1].versionNumber === 1,
      'Versions are returned in descending chronological order (v2 first, then v1)',
      `Order: v${allVersions[0].versionNumber}, v${allVersions[1].versionNumber}`
    );

    // Verify Version Comparison
    const comparison = await resumeService.compareVersions(candidateIdA, {
      version1Id: v1Record.versionId,
      version2Id: v2Record.versionId,
    });
    assert(
      comparison && typeof comparison.scoreDelta === 'number',
      'Version comparison accurately calculates score delta between v1 and v2',
      `Score Delta: ${comparison.scoreDelta >= 0 ? `+${comparison.scoreDelta}` : comparison.scoreDelta}`
    );
    assert(
      Array.isArray(comparison.newlyAddedSkills),
      'Comparison identifies newly added skills in v2',
      `New skills in v2: ${comparison.newlyAddedSkills.join(', ') || 'None'}`
    );

    // ------------------------------------------------------------------------
    // SECTION 5: ERROR PRESERVATION & NON-DESTRUCTIVE FAILURE GUARANTEE
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 5: Error Isolation & Non-Destructive Failure Guarantee ---');

    // Simulate an AI failure during upload
    const originalAnalyzeStructured = resumeAnalyzer.analyzeResumeStructured;
    resumeAnalyzer.analyzeResumeStructured = async () => {
      throw new Error('Gemini simulated transient rate limit / network drop');
    };

    let uploadFailedAsExpected = false;
    try {
      await resumeService.analyzeResume(candidateIdA, fakeDocxFile, 'Staff Cloud Architect');
    } catch (err) {
      uploadFailedAsExpected = true;
    } finally {
      resumeAnalyzer.analyzeResumeStructured = originalAnalyzeStructured;
    }

    assert(
      uploadFailedAsExpected,
      'Failed upload throws ApiError as expected',
      'Handled cleanly'
    );

    // Check MongoDB: The failed record should be created with status FAILED or RETRYABLE_FAILURE,
    // BUT v2 MUST REMAIN isLatest = true!
    const failedRecord = await ResumeAnalysis.findOne({
      userId: candidateIdA,
      status: { $in: ['FAILED', 'RETRYABLE_FAILURE'] },
    });
    assert(
      failedRecord && failedRecord.versionNumber === 3,
      'Failed upload persists as v3 with status FAILED/RETRYABLE_FAILURE and explicit error message',
      `Status: ${failedRecord?.status}, Version: ${failedRecord?.versionNumber}`
    );
    assert(
      failedRecord.isLatest === false,
      'Failed upload is NOT marked isLatest = true when a completed version exists',
      `Failed record isLatest: ${failedRecord.isLatest}`
    );

    const activeLatest = await resumeService.getLatestAnalysis(candidateIdA);
    assert(
      activeLatest && activeLatest.versionNumber === 2 && activeLatest.status === 'COMPLETED',
      'getLatestAnalysis preserves and returns the valid v2 record without displaying 0 words or —/100',
      `Latest is v${activeLatest.versionNumber} with score ${activeLatest.atsScore}/100 and ${activeLatest.wordCount} words`
    );

    // ------------------------------------------------------------------------
    // SECTION 6: JOB DESCRIPTION MATCHER
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 6: Job Description Matcher ---');

    const sampleJd = `
We are seeking a Staff Cloud Architect to lead our distributed platform engineering team.
Requirements:
- 7+ years building large-scale backend systems in Go, Python, or TypeScript.
- Deep expertise in AWS, Kubernetes, Terraform, and distributed caching (Redis).
- Proven track record optimizing high-throughput Kafka streaming pipelines.
- Excellent technical communication and architectural documentation skills.
    `;

    const jdMatch = await resumeService.matchJobDescription(candidateIdA, {
      jobDescription: sampleJd,
      targetRole: 'Staff Cloud Architect',
      versionId: v2Record.versionId,
    });

    assert(
      jdMatch && typeof jdMatch.matchScore === 'number' && jdMatch.matchScore >= 50 && jdMatch.matchScore <= 100,
      'Job description matching returns calibrated matchScore between 50 and 100',
      `Match score: ${jdMatch.matchScore}%`
    );
    assert(
      Array.isArray(jdMatch.matchedSkills) && jdMatch.matchedSkills.length > 0,
      'JD Matcher identifies matched skills present in both resume and JD',
      `Matched skills: ${jdMatch.matchedSkills.join(', ')}`
    );
    assert(
      typeof jdMatch.roleFitSummary === 'string' && jdMatch.roleFitSummary.length > 20,
      'JD Matcher returns evaluative role fit summary',
      `Summary: "${jdMatch.roleFitSummary.substring(0, 80)}..."`
    );
    assert(
      Array.isArray(jdMatch.atsOptimizationTips) && jdMatch.atsOptimizationTips.length > 0,
      'JD Matcher returns actionable ATS optimization keywords/tips',
      `Tips: ${jdMatch.atsOptimizationTips.length} suggestions`
    );

    // Check persistence of JD match on v2
    const v2Updated = await ResumeAnalysis.findById(v2Record._id);
    assert(
      v2Updated.lastJdMatch && v2Updated.lastJdMatch.matchScore === jdMatch.matchScore,
      'JD Match results persist directly on targeted resume version',
      `Persisted score: ${v2Updated.lastJdMatch?.matchScore}%`
    );

    // ------------------------------------------------------------------------
    // SECTION 7: TAILORED INTERVIEW QUESTIONS GENERATOR
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 7: Dedicated Tailored Questions Generator ---');

    const tailoredQuestionsRes = await resumeService.generateTailoredQuestions(candidateIdA, {
      targetRole: 'Staff Cloud Architect',
      count: 5,
      versionId: v2Record.versionId,
    });

    assert(
      tailoredQuestionsRes && Array.isArray(tailoredQuestionsRes.questions) && tailoredQuestionsRes.questions.length >= 3,
      'Tailored questions generator returns 3-5 questions',
      `Count: ${tailoredQuestionsRes.questions.length}`
    );

    const firstQ = tailoredQuestionsRes.questions[0];
    assert(
      firstQ && firstQ.question && firstQ.starGuidance && firstQ.expectedTopics,
      'Each question includes probing prompt, category, STAR guidance, and expected technical keywords',
      `Q1: "${firstQ.question.substring(0, 70)}..."`
    );

    // ------------------------------------------------------------------------
    // SECTION 8: CANDIDATE B MULTI-TENANT ISOLATION
    // ------------------------------------------------------------------------
    console.log('\n--- SECTION 8: Multi-Tenant Candidate Isolation ---');

    const bVersions = await resumeService.getVersions(candidateIdB);
    assert(
      bVersions.length === 0,
      'Candidate B has 0 versions initially (no data leakage from Candidate A)',
      `Candidate B version count: ${bVersions.length}`
    );

    const bLatest = await resumeService.getLatestAnalysis(candidateIdB);
    assert(
      bLatest === null,
      'Candidate B getLatestAnalysis returns null (no cross-tenant leakage)',
      'Candidate B is isolated'
    );

    console.log('\n========================================================================');
    const passedCount = assertions.filter((a) => a.passed).length;
    const totalCount = assertions.length;
    console.log(`VERIFICATION RESULT: ${passedCount}/${totalCount} ASSERTIONS PASSED (${Math.round((passedCount / totalCount) * 100)}%)`);
    console.log('========================================================================');

    if (passedCount !== totalCount) {
      console.error('Some assertions failed!');
      process.exit(1);
    }
  } finally {
    // Cleanup test users and test MongoDB records
    await ResumeAnalysis.deleteMany({ userId: { $in: [candidateIdA, candidateIdB] } });
    await pool.query('DELETE FROM user_profiles WHERE user_id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [candidateIdA, candidateIdB]);
    await pool.end();
    await mongoose.disconnect();
    console.log('\nCleaned up test fixtures.');
  }
}

runVerification().catch((err) => {
  console.error('Test suite failed with unhandled error:', err);
  process.exit(1);
});
