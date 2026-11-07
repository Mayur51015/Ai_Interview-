const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const storageService = require('./storage.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Resume Service — AI/ML Resume Intelligence, Version Management & Job Description Matching
 * Integrates text extraction (PDF/DOCX), magic-byte file validation, Gemini structured analysis,
 * versioned persistence in MongoDB, and private cloud storage in Supabase.
 */
class ResumeService {
  /**
   * Process a resume upload: validate integrity, extract text, run structured AI analysis,
   * create a new versioned record, store file in Supabase Storage, and persist in MongoDB.
   */
  async analyzeResume(userId, file, targetRole = 'Software Engineer') {
    if (!file) {
      throw ApiError.badRequest('No resume file uploaded.');
    }

    if (!userId) {
      throw ApiError.unauthorized('Candidate authentication context is required.');
    }

    const canonicalUserId = String(userId);
    const ext = path.extname(file.originalname).toLowerCase();
    const buffer = file.buffer || (file.path && fs.existsSync(file.path) ? fs.readFileSync(file.path) : null);

    if (!buffer || buffer.length === 0) {
      if (file.path) this._cleanupFile(file.path);
      throw ApiError.badRequest('Uploaded resume file is empty.');
    }

    // 1. File Format & Extension Validation
    if (!['.pdf', '.docx', '.txt'].includes(ext)) {
      if (file.path) this._cleanupFile(file.path);
      throw ApiError.badRequest('Unsupported file format. Please upload a PDF, DOCX, or TXT file.');
    }

    // File Size Validation (10MB maximum)
    if (file.size > 10 * 1024 * 1024 || buffer.length > 10 * 1024 * 1024) {
      if (file.path) this._cleanupFile(file.path);
      throw ApiError.badRequest('File size exceeds the 10MB limit.');
    }

    // 2. Magic Bytes & File Integrity Validation
    if (ext === '.pdf') {
      const header = buffer.subarray(0, 5).toString('ascii');
      if (!header.startsWith('%PDF-')) {
        if (file.path) this._cleanupFile(file.path);
        throw ApiError.badRequest('Corrupted or invalid PDF file header. The file content does not match a valid PDF document.');
      }
    } else if (ext === '.docx') {
      // DOCX is a zip archive with magic bytes PK\x03\x04
      const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4B && buffer[2] === 0x03 && buffer[3] === 0x04;
      if (!isZip) {
        if (file.path) this._cleanupFile(file.path);
        throw ApiError.badRequest('Corrupted or invalid DOCX document. The file does not conform to standard Office Open XML specifications.');
      }
    }

    // 3. Robust Text Extraction
    let extractedText = '';
    try {
      if (ext === '.pdf') {
        extractedText = await this._extractFromPdf(buffer);
      } else if (ext === '.docx') {
        extractedText = await this._extractFromDocx(buffer);
      } else if (ext === '.txt') {
        extractedText = buffer.toString('utf-8');
      }
    } catch (extractError) {
      if (file.path) this._cleanupFile(file.path);
      logger.error(`Text extraction failed for ${file.originalname}: ${extractError.message}`);
      throw ApiError.badRequest(`Failed to extract text from document: ${extractError.message}`);
    }

    // Content Length & Readability Validation
    const cleanText = (extractedText || '').trim();
    if (!cleanText || cleanText.length < 50) {
      if (file.path) this._cleanupFile(file.path);
      throw ApiError.badRequest('Could not extract readable text from the document. Please ensure your resume contains selectable text, not scanned images or empty pages.');
    }

    // 4. Determine New Version Number
    const existingCount = await ResumeAnalysis.countDocuments({ userId: canonicalUserId });
    const versionNumber = existingCount + 1;
    const versionId = crypto.randomUUID();

    // 5. Upload to Supabase Storage private 'resumes' bucket
    let fileMetadata = null;
    try {
      fileMetadata = await storageService.upload({
        userId: canonicalUserId,
        bucketName: 'resumes',
        file: {
          ...file,
          buffer,
        },
      });
    } catch (storageError) {
      logger.warn(`Could not store resume in Supabase Storage: ${storageError.message}`);
    }

    // Mark previous versions for this candidate as isLatest: false
    await ResumeAnalysis.updateMany(
      { userId: canonicalUserId },
      { $set: { isLatest: false } }
    );

    // 6. Run Structured Gemini Analysis & Deterministic ATS Scoring
    let aiAnalysis = null;
    try {
      aiAnalysis = await resumeAnalyzer.analyzeResumeStructured({
        resumeText: cleanText,
        targetRole,
      });
    } catch (aiError) {
      logger.error(`Gemini analysis failed during upload for user ${canonicalUserId}: ${aiError.message}`);

      // Persist failed version record so candidate sees explicit FAILED status instead of false 0/100
      const failedRecord = await ResumeAnalysis.create({
        userId: canonicalUserId,
        versionNumber,
        versionId,
        isLatest: true,
        status: 'FAILED',
        errorMessage: aiError.message,
        targetRole,
        fileName: file.originalname,
        fileId: fileMetadata?.fileId || null,
        fileUrl: fileMetadata?.url || null,
        fileSize: file.size || buffer.length,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
        rawText: cleanText.substring(0, 15000),
        atsScore: null,
      });

      if (file.path) this._cleanupFile(file.path);
      throw ApiError.internal(`Resume processing failed: ${aiError.message}`);
    }

    // 7. Persist New Version in MongoDB ResumeAnalysis collection
    const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
    const resumeRecord = await ResumeAnalysis.create({
      userId: canonicalUserId,
      versionNumber,
      versionId,
      isLatest: true,
      status: 'COMPLETED',
      errorMessage: null,
      targetRole,
      fileName: file.originalname,
      fileId: fileMetadata?.fileId || null,
      fileUrl: fileMetadata?.url || null,
      fileSize: file.size || buffer.length,
      wordCount,
      rawText: cleanText.substring(0, 15000),
      candidateInfo: aiAnalysis.candidateInfo,
      atsScore: aiAnalysis.atsScore,
      scoreBreakdown: aiAnalysis.scoreBreakdown,
      summary: aiAnalysis.summary,
      skills: aiAnalysis.skills,
      sections: aiAnalysis.sections,
      workExperience: aiAnalysis.workExperience,
      workExperienceHighlights: aiAnalysis.workExperienceHighlights,
      projects: aiAnalysis.projects,
      education: aiAnalysis.education,
      certifications: aiAnalysis.certifications,
      achievements: aiAnalysis.achievements,
      quantifiableMetrics: aiAnalysis.quantifiableMetrics,
      atsFeedback: aiAnalysis.atsFeedback,
    });

    if (file.path) this._cleanupFile(file.path);

    logger.info(
      `Resume version ${versionNumber} analyzed and saved for user ${canonicalUserId}: ATS score ${aiAnalysis.atsScore}/100`
    );

    return resumeRecord;
  }

  /**
   * Match a candidate's resume against a target Job Description
   */
  async matchJobDescription(userId, { resumeText, jobDescription, targetRole = 'Software Engineer' }) {
    let textToMatch = resumeText;
    const canonicalUserId = String(userId);

    if (!textToMatch) {
      const latest = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED' }).sort({ versionNumber: -1, createdAt: -1 });
      if (!latest || !latest.rawText) {
        throw ApiError.badRequest('No analyzed resume found on file. Please upload a resume first or provide resume text.');
      }
      textToMatch = latest.rawText;
    }

    const matchResult = await resumeAnalyzer.matchJobDescription({
      resumeText: textToMatch,
      jobDescription,
      targetRole,
    });

    // Persist last JD match result in MongoDB on latest resume
    await ResumeAnalysis.findOneAndUpdate(
      { userId: canonicalUserId, isLatest: true },
      {
        $set: {
          lastJdMatch: {
            ...matchResult,
            targetRole,
            matchedAt: new Date(),
          },
        },
      }
    );

    return matchResult;
  }

  /**
   * Generate interview questions derived directly from the candidate's actual resume bullet points
   */
  async generateTailoredQuestions(userId, { resumeText, targetRole = 'Software Engineer', count = 5 }) {
    let textToUse = resumeText;
    const canonicalUserId = String(userId);

    if (!textToUse) {
      const latest = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED' }).sort({ versionNumber: -1, createdAt: -1 });
      if (!latest || !latest.rawText) {
        throw ApiError.badRequest('No analyzed resume found on file. Please upload a resume first or provide resume text.');
      }
      textToUse = latest.rawText;
    }

    const result = await resumeAnalyzer.generateTailoredQuestions({
      resumeText: textToUse,
      targetRole,
      count,
    });

    // Save generated questions to MongoDB
    await ResumeAnalysis.findOneAndUpdate(
      { userId: canonicalUserId, isLatest: true },
      {
        $set: {
          tailoredQuestions: result.questions,
        },
      }
    );

    return result;
  }

  /**
   * Get the latest resume analysis record for a user
   */
  async getLatestAnalysis(userId) {
    const canonicalUserId = String(userId);
    // Find latest version; if isLatest flag exists use it, otherwise sort by versionNumber/createdAt
    let latest = await ResumeAnalysis.findOne({ userId: canonicalUserId, isLatest: true });
    if (!latest) {
      latest = await ResumeAnalysis.findOne({ userId: canonicalUserId }).sort({ versionNumber: -1, createdAt: -1 });
    }
    return latest;
  }

  /**
   * Get all resume versions for a candidate
   */
  async getVersions(userId) {
    const canonicalUserId = String(userId);
    const versions = await ResumeAnalysis.find({ userId: canonicalUserId })
      .select('versionNumber versionId isLatest status fileName fileSize wordCount atsScore scoreBreakdown targetRole createdAt')
      .sort({ versionNumber: -1, createdAt: -1 })
      .lean();
    return versions;
  }

  /**
   * Get a specific resume version by ID or versionNumber
   */
  async getVersionById(userId, versionIdentifier) {
    const canonicalUserId = String(userId);
    let query = { userId: canonicalUserId };

    if (mongoose.Types.ObjectId.isValid(versionIdentifier)) {
      query._id = versionIdentifier;
    } else if (typeof versionIdentifier === 'string' && versionIdentifier.length === 36) {
      query.versionId = versionIdentifier;
    } else if (!isNaN(parseInt(versionIdentifier, 10))) {
      query.versionNumber = parseInt(versionIdentifier, 10);
    } else {
      query.versionId = versionIdentifier;
    }

    const doc = await ResumeAnalysis.findOne(query);
    if (!doc) {
      throw ApiError.notFound('Resume version not found');
    }

    return doc;
  }

  /**
   * Compare two resume versions for a candidate (e.g. latest vs previous)
   */
  async compareVersions(userId, { version1Id, version2Id }) {
    const canonicalUserId = String(userId);

    const [v1, v2] = await Promise.all([
      this.getVersionById(canonicalUserId, version1Id),
      this.getVersionById(canonicalUserId, version2Id),
    ]);

    if (!v1 || !v2) {
      throw ApiError.notFound('One or both specified resume versions were not found.');
    }

    const scoreDelta = (v2.atsScore || 0) - (v1.atsScore || 0);

    const v1Skills = new Set(v1.skills?.technical || []);
    const v2Skills = new Set(v2.skills?.technical || []);
    const newlyAddedSkills = Array.from(v2Skills).filter((s) => !v1Skills.has(s));
    const removedSkills = Array.from(v1Skills).filter((s) => !v2Skills.has(s));

    const wordCountDelta = (v2.wordCount || 0) - (v1.wordCount || 0);

    const sectionComparison = {
      hasContact: { v1: v1.sections?.hasContact, v2: v2.sections?.hasContact },
      hasSummary: { v1: v1.sections?.hasSummary, v2: v2.sections?.hasSummary },
      hasExperience: { v1: v1.sections?.hasExperience, v2: v2.sections?.hasExperience },
      hasSkills: { v1: v1.sections?.hasSkills, v2: v2.sections?.hasSkills },
      hasProjects: { v1: v1.sections?.hasProjects, v2: v2.sections?.hasProjects },
      hasEducation: { v1: v1.sections?.hasEducation, v2: v2.sections?.hasEducation },
      hasCertifications: { v1: v1.sections?.hasCertifications, v2: v2.sections?.hasCertifications },
    };

    return {
      version1: {
        id: v1._id,
        versionNumber: v1.versionNumber,
        fileName: v1.fileName,
        atsScore: v1.atsScore,
        createdAt: v1.createdAt,
      },
      version2: {
        id: v2._id,
        versionNumber: v2.versionNumber,
        fileName: v2.fileName,
        atsScore: v2.atsScore,
        createdAt: v2.createdAt,
      },
      scoreDelta,
      wordCountDelta,
      newlyAddedSkills,
      removedSkills,
      sectionComparison,
    };
  }

  /**
   * Performance skill gap analysis vs interview metrics
   */
  async getSkillGap(userId, resumeSkills = [], mongoId = null) {
    let metrics = null;
    try {
      const lookupId = mongoId || (mongoose.Types.ObjectId.isValid(userId) ? userId : null);
      if (lookupId) {
        metrics = await PerformanceMetrics.findOne({ userId: lookupId });
      }
    } catch (metricErr) {
      logger.warn(`Could not lookup performance metrics for user: ${metricErr.message}`);
    }

    const strongCategories = [];
    const weakCategories = [];

    if (metrics && metrics.categoryPerformance && metrics.categoryPerformance.length > 0) {
      for (const cat of metrics.categoryPerformance) {
        if (cat.averageScore >= 7) {
          strongCategories.push(cat.category);
        } else if (cat.averageScore < 5 && cat.totalAttempts > 0) {
          weakCategories.push(cat.category);
        }
      }
    }

    const skillsLower = (resumeSkills || []).map((s) => (typeof s === 'string' ? s.toLowerCase() : ''));
    const recommendations = [];

    if (!skillsLower.some((s) => ['data structures', 'algorithms'].includes(s))) {
      recommendations.push('Consider adding Data Structures & Algorithms to strengthen technical fundamentals.');
    }
    if (!skillsLower.some((s) => ['system design', 'microservices', 'api design'].includes(s))) {
      recommendations.push('Highlight System Design or API Architecture experience for senior-level roles.');
    }
    if (!skillsLower.some((s) => ['docker', 'kubernetes', 'ci/cd', 'aws', 'gcp'].includes(s))) {
      recommendations.push('Include DevOps or Cloud platform experience (Docker, AWS, CI/CD).');
    }
    if (!skillsLower.some((s) => ['jest', 'mocha', 'cypress', 'unit testing'].includes(s))) {
      recommendations.push('Mention testing frameworks and methodologies (TDD, Jest, Cypress).');
    }

    return {
      totalSkillsIdentified: resumeSkills.length,
      skillsAnalyzed: resumeSkills,
      strengths: strongCategories.length > 0 ? strongCategories : ['Fundamentals'],
      gaps: weakCategories.length > 0 ? weakCategories : ['Practice more system design and algorithmic challenges'],
      recommendations,
      hasPerformanceData: !!metrics && metrics.totalInterviews > 0,
    };
  }

  // ─── Private File Extraction Helpers ─────────────────

  async _extractFromPdf(dataBuffer) {
    try {
      const uint8 = new Uint8Array(dataBuffer);
      const data = await pdfParse(uint8);
      return data.text || '';
    } catch (err) {
      throw new Error(`PDF parsing failed: ${err.message}`);
    }
  }

  async _extractFromDocx(dataBuffer) {
    try {
      const result = await mammoth.extractRawText({ buffer: dataBuffer });
      return result.value || '';
    } catch (err) {
      throw new Error(`DOCX parsing failed: ${err.message}`);
    }
  }

  _cleanupFile(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      logger.warn(`Failed to cleanup file: ${filePath}`);
    }
  }
}

module.exports = new ResumeService();
