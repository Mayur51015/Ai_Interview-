const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const resumeAnalyzer = require('../src/ai/resumeAnalyzer');
const {
  validateAndNormalizeExtraction,
  deduplicateSkills,
} = require('../utils/resumeExtractionValidator');
const storageService = require('./storage.service');
const env = require('../config/env');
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
  async analyzeResume(userId, file, targetRole = 'Software Engineer', options = {}) {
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
    let extractionError = null;
    try {
      if (ext === '.pdf') {
        extractedText = await this._extractFromPdf(buffer);
      } else if (ext === '.docx') {
        extractedText = await this._extractFromDocx(buffer);
      } else if (ext === '.txt') {
        extractedText = buffer.toString('utf-8');
      }
    } catch (extractErr) {
      extractionError = extractErr;
      logger.error(`Text extraction failed for ${file.originalname}: ${extractErr.message}`);
    }

    // Content Length & Readability Validation
    const cleanText = (extractedText || '').trim();
    const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;
    const extractionQuality = this._assessExtractionQuality(cleanText);

    // Fatal extraction failure: unreadable or empty document (< 20 chars or extraction thrown)
    if (extractionError || !cleanText || cleanText.length < 20) {
      if (file.path) this._cleanupFile(file.path);

      for (let attempt = 0; attempt < 5; attempt++) {
        const highestDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId }).sort({ versionNumber: -1 });
        const candidateVersion = (highestDoc?.versionNumber || 0) + 1;
        try {
          await ResumeAnalysis.updateMany(
            { userId: canonicalUserId, versionNumber: { $lt: candidateVersion } },
            { $set: { isLatestAttempt: false } }
          );

          await ResumeAnalysis.create({
            userId: canonicalUserId,
            versionNumber: candidateVersion,
            versionId: crypto.randomUUID(),
            isLatest: false,
            isLatestSuccessful: false,
            isLatestAttempt: true,
            status: 'FAILED',
            extractionQuality: 'UNREADABLE',
            isPartial: false,
            failureReason: extractionError ? `Extraction failed: ${extractionError.message}` : 'Document contains unselectable or empty text',
            errorMessage: extractionError ? extractionError.message : 'Unreadable document',
            targetRole,
            fileName: file.originalname,
            fileSize: file.size || buffer.length,
            wordCount: 0,
            rawText: '',
            atsScore: null,
          });
          break;
        } catch (err) {
          if (err.code === 11000 || (err.name === 'MongoServerError' && err.code === 11000)) continue;
          throw err;
        }
      }

      throw ApiError.badRequest('Could not extract readable text from the document. Please ensure your resume contains selectable text, not scanned images or empty pages.');
    }

    // 4. Atomically allocate new monotonic version number and register attempt
    let versionNumber;
    let initialDoc = null;
    const partialData = this._buildPartialAnalysisData(cleanText, [], targetRole);

    for (let attempt = 0; attempt < 5; attempt++) {
      const highestDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId }).sort({ versionNumber: -1 });
      const candidateVersion = (highestDoc?.versionNumber || 0) + 1;
      try {
        await ResumeAnalysis.updateMany(
          { userId: canonicalUserId, versionNumber: { $lt: candidateVersion } },
          { $set: { isLatestAttempt: false } }
        );

        initialDoc = await ResumeAnalysis.create({
          userId: canonicalUserId,
          versionNumber: candidateVersion,
          versionId: crypto.randomUUID(),
          isLatest: false,
          isLatestSuccessful: false,
          isLatestAttempt: true,
          status: 'ANALYZING',
          extractionQuality,
          isPartial: true,
          retryCount: 0,
          maxRetries: 3,
          targetRole,
          fileName: file.originalname,
          fileSize: file.size || buffer.length,
          wordCount,
          rawText: cleanText.substring(0, 15000),
          atsScore: partialData.atsScore,
          scoreBreakdown: partialData.scoreBreakdown,
          summary: partialData.summary,
          skills: partialData.skills,
          sections: partialData.sections,
          workExperience: partialData.workExperience,
          workExperienceHighlights: partialData.workExperienceHighlights,
          projects: partialData.projects,
          education: partialData.education,
          certifications: partialData.certifications,
          achievements: partialData.achievements,
          spokenLanguages: partialData.spokenLanguages || [],
          relevantDomains: partialData.relevantDomains || [],
          quantifiableMetrics: partialData.quantifiableMetrics,
          extractionMetadata: partialData.extractionMetadata,
          profileSync: {
            status: 'PENDING_REVIEW',
          },
          atsFeedback: partialData.atsFeedback,
          tailoredQuestions: partialData.tailoredQuestions,
          extractedSkillDetails: [],
        });
        versionNumber = candidateVersion;
        break;
      } catch (err) {
        if (err.code === 11000 || (err.name === 'MongoServerError' && err.code === 11000)) continue;
        throw err;
      }
    }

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

    // 6. Python ML Service Skill Extraction (Taxonomy & Canonical Normalization)
    let mlSkills = [];
    try {
      mlSkills = await this._extractSkillsViaMlService(cleanText);
    } catch (mlErr) {
      logger.warn(`Python ML Skill Extraction fallback: ${mlErr.message}`);
    }

    // 7. Run Structured Gemini Analysis & Deterministic ATS Scoring
    let aiAnalysis = null;
    let aiFailure = null;
    try {
      if (options.simulateAiError === '429') {
        const simErr = new Error('HTTP 429 Too Many Requests: Resource has been exhausted (e.g. check quota).');
        simErr.status = 429;
        simErr.statusCode = 429;
        throw simErr;
      }
      aiAnalysis = await resumeAnalyzer.analyzeResumeStructured({
        resumeText: cleanText,
        targetRole,
      });
    } catch (aiError) {
      aiFailure = aiError;
      logger.error(`Gemini analysis failed during upload for user ${canonicalUserId}: ${aiError.message}`);
    }

    // 8. Handle AI Analysis Failure (429, Timeout, Quota, Malformed JSON, Network)
    if (aiFailure || !aiAnalysis) {
      if (file.path) this._cleanupFile(file.path);

      const isRetryable = this._isRetryableError(aiFailure);
      const partialData = this._buildPartialAnalysisData(cleanText, mlSkills, targetRole);

      // Check if a newer attempt was registered concurrently
      const newerAttempt = await ResumeAnalysis.findOne({
        userId: canonicalUserId,
        versionNumber: { $gt: versionNumber },
      });
      const shouldBeLatestAttempt = !newerAttempt;

      if (shouldBeLatestAttempt) {
        await ResumeAnalysis.updateMany(
          { userId: canonicalUserId, versionNumber: { $lt: versionNumber } },
          { $set: { isLatestAttempt: false } }
        );
      }

      // CRITICAL: isLatestSuccessful MUST be false, isLatest MUST be false!
      // This preserves any previous completed version without corruption!
      const failedRecord = await ResumeAnalysis.findByIdAndUpdate(
        initialDoc._id,
        {
          $set: {
            isLatest: false,
            isLatestSuccessful: false,
            isLatestAttempt: shouldBeLatestAttempt,
            status: isRetryable ? 'RETRYABLE_FAILURE' : 'FAILED',
            extractionQuality,
            isPartial: true,
            retryCount: 0,
            maxRetries: 3,
            lastRetryAt: null,
            failureReason: aiFailure?.message || 'AI analysis could not complete',
            errorMessage: aiFailure?.message || 'AI analysis could not complete',
            fileId: fileMetadata?.fileId || null,
            fileUrl: fileMetadata?.url || null,
            candidateInfo: partialData.candidateInfo,
            atsScore: partialData.atsScore,
            scoreBreakdown: partialData.scoreBreakdown,
            summary: partialData.summary,
            skills: partialData.skills,
            sections: partialData.sections,
            workExperience: partialData.workExperience,
            workExperienceHighlights: partialData.workExperienceHighlights,
            projects: partialData.projects,
            education: partialData.education,
            certifications: partialData.certifications,
            achievements: partialData.achievements,
            spokenLanguages: partialData.spokenLanguages || [],
            relevantDomains: partialData.relevantDomains || [],
            quantifiableMetrics: partialData.quantifiableMetrics,
            extractionMetadata: partialData.extractionMetadata,
            profileSync: {
              status: 'PENDING_REVIEW',
            },
            atsFeedback: partialData.atsFeedback,
            tailoredQuestions: partialData.tailoredQuestions,
            extractedSkillDetails: mlSkills,
          },
        },
        { new: true }
      );

      logger.warn(
        `Resume version ${versionNumber} saved with status ${failedRecord.status} for user ${canonicalUserId}. Previous successful version preserved.`
      );

      if (aiFailure instanceof ApiError) {
        throw aiFailure;
      }
      throw ApiError.internal(`Resume processing failed: ${aiFailure ? aiFailure.message : 'Unknown AI error'}`);
    }

    // 9. AI Analysis Succeeded:
    // Reconcile Python ML skills AND run strict backend schema & PII exclusion guard
    // so mocked or raw outputs can never persist excluded PII fields.
    if (mlSkills && mlSkills.length > 0) {
      const mlSkillNames = mlSkills.map((s) => s.canonical_name || s.skill_id);
      const existingTech = Array.isArray(aiAnalysis.skills?.technical) ? aiAnalysis.skills.technical : [];
      aiAnalysis.skills = {
        ...(aiAnalysis.skills || {}),
        technical: deduplicateSkills([...existingTech, ...mlSkillNames], 75),
      };
    }

    const sanitizedAi = validateAndNormalizeExtraction(aiAnalysis, { rawText: cleanText });
    aiAnalysis = {
      ...aiAnalysis,
      ...sanitizedAi,
    };

    // Check if a newer version has already completed successfully
    const newerCompleted = await ResumeAnalysis.findOne({
      userId: canonicalUserId,
      versionNumber: { $gt: versionNumber },
      status: 'COMPLETED',
      isLatestSuccessful: true,
    });
    const shouldBeLatestSuccessful = !newerCompleted;

    // Check if a newer attempt has been registered
    const newerAttempt = await ResumeAnalysis.findOne({
      userId: canonicalUserId,
      versionNumber: { $gt: versionNumber },
    });
    const shouldBeLatestAttempt = !newerAttempt;

    // Demote only older versions if this is latest successful
    if (shouldBeLatestSuccessful) {
      await ResumeAnalysis.updateMany(
        { userId: canonicalUserId, versionNumber: { $lt: versionNumber } },
        { $set: { isLatest: false, isLatestSuccessful: false } }
      );
    }

    if (shouldBeLatestAttempt) {
      await ResumeAnalysis.updateMany(
        { userId: canonicalUserId, versionNumber: { $lt: versionNumber } },
        { $set: { isLatestAttempt: false } }
      );
    }

    // 10. Persist New Completed Version
    const resumeRecord = await ResumeAnalysis.findByIdAndUpdate(
      initialDoc._id,
      {
        $set: {
          isLatest: shouldBeLatestSuccessful,
          isLatestSuccessful: shouldBeLatestSuccessful,
          isLatestAttempt: shouldBeLatestAttempt,
          status: 'COMPLETED',
          extractionQuality,
          isPartial: false,
          failureReason: null,
          errorMessage: null,
          fileId: fileMetadata?.fileId || null,
          fileUrl: fileMetadata?.url || null,
          candidateInfo: aiAnalysis.candidateInfo || partialData.candidateInfo,
          atsScore: aiAnalysis.atsScore || partialData.atsScore,
          scoreBreakdown: aiAnalysis.scoreBreakdown || partialData.scoreBreakdown,
          summary: aiAnalysis.summary || partialData.summary,
          skills: aiAnalysis.skills || partialData.skills,
          sections: aiAnalysis.sections || partialData.sections,
          workExperience: aiAnalysis.workExperience || partialData.workExperience,
          workExperienceHighlights: aiAnalysis.workExperienceHighlights || partialData.workExperienceHighlights,
          projects: aiAnalysis.projects || partialData.projects,
          education: aiAnalysis.education || partialData.education,
          certifications: aiAnalysis.certifications || partialData.certifications,
          achievements: aiAnalysis.achievements || partialData.achievements,
          spokenLanguages: aiAnalysis.spokenLanguages || partialData.spokenLanguages || [],
          relevantDomains: aiAnalysis.relevantDomains || partialData.relevantDomains || [],
          quantifiableMetrics: aiAnalysis.quantifiableMetrics || partialData.quantifiableMetrics,
          extractionMetadata: aiAnalysis.extractionMetadata || partialData.extractionMetadata,
          profileSync: {
            status: 'PENDING_REVIEW',
          },
          atsFeedback: aiAnalysis.atsFeedback || partialData.atsFeedback,
          tailoredQuestions: Array.isArray(aiAnalysis.tailoredQuestions) ? aiAnalysis.tailoredQuestions : [],
          extractedSkillDetails: mlSkills,
        },
      },
      { new: true }
    );

    if (file.path) this._cleanupFile(file.path);

    logger.info(
      `Resume version ${versionNumber} analyzed and saved for user ${canonicalUserId}: ATS score ${aiAnalysis.atsScore}/100`
    );

    return resumeRecord;
  }

  /**
   * Match a candidate's resume against a target Job Description
   */
  async matchJobDescription(userId, { resumeText, jobDescription, targetRole = 'Software Engineer', versionId = null }) {
    let textToMatch = resumeText;
    const canonicalUserId = String(userId);
    let targetDoc = null;

    if (versionId) {
      targetDoc = await this.getVersionById(canonicalUserId, versionId).catch(() => null);
    }

    if (!targetDoc) {
      targetDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED', isLatest: true });
    }

    if (!targetDoc) {
      targetDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED' }).sort({ versionNumber: -1, createdAt: -1 });
    }

    if (!textToMatch) {
      if (!targetDoc || !targetDoc.rawText) {
        throw ApiError.badRequest('No analyzed resume found on file. Please upload a resume first or provide resume text.');
      }
      textToMatch = targetDoc.rawText;
    }

    const matchResult = await resumeAnalyzer.matchJobDescription({
      resumeText: textToMatch,
      jobDescription,
      targetRole,
    });

    // Persist last JD match result on targeted document
    if (targetDoc) {
      await ResumeAnalysis.findByIdAndUpdate(targetDoc._id, {
        $set: {
          lastJdMatch: {
            ...matchResult,
            targetRole,
            matchedAt: new Date(),
          },
        },
      });
    }

    return matchResult;
  }

  /**
   * Generate interview questions derived directly from the candidate's actual resume bullet points
   */
  async generateTailoredQuestions(userId, { resumeText, targetRole = 'Software Engineer', count = 5, versionId = null }) {
    let textToUse = resumeText;
    const canonicalUserId = String(userId);
    let targetDoc = null;

    if (versionId) {
      targetDoc = await this.getVersionById(canonicalUserId, versionId).catch(() => null);
    }

    if (!targetDoc) {
      targetDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED', isLatest: true });
    }

    if (!targetDoc) {
      targetDoc = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED' }).sort({ versionNumber: -1, createdAt: -1 });
    }

    if (!textToUse) {
      if (!targetDoc || !targetDoc.rawText) {
        throw ApiError.badRequest('No analyzed resume found on file. Please upload a resume first or provide resume text.');
      }
      textToUse = targetDoc.rawText;
    }

    const result = await resumeAnalyzer.generateTailoredQuestions({
      resumeText: textToUse,
      targetRole,
      count,
    });

    // Save generated questions on targeted document
    if (targetDoc) {
      await ResumeAnalysis.findByIdAndUpdate(targetDoc._id, {
        $set: {
          tailoredQuestions: result.questions,
        },
      });
    }

    return result;
  }

  /**
   * Get the latest resume analysis record for a user
   */
  async getLatestAnalysis(userId) {
    const canonicalUserId = String(userId);

    // 1. Prefer latest COMPLETED analysis that has isLatestSuccessful: true
    let latest = await ResumeAnalysis.findOne({
      userId: canonicalUserId,
      isLatestSuccessful: true,
    });

    // 2. Fallback to latest COMPLETED analysis (e.g. from earlier versions)
    if (!latest) {
      latest = await ResumeAnalysis.findOne({
        userId: canonicalUserId,
        status: 'COMPLETED',
      }).sort({ versionNumber: -1, createdAt: -1 });
    }

    // 3. Fallback to latest attempt if no completed version exists for this user
    if (!latest) {
      latest = await ResumeAnalysis.findOne({
        userId: canonicalUserId,
        isLatestAttempt: true,
      });
    }

    // 4. Fallback to most recent document
    if (!latest) {
      latest = await ResumeAnalysis.findOne({ userId: canonicalUserId }).sort({ versionNumber: -1, createdAt: -1 });
    }

    if (latest && (!latest.wordCount || latest.wordCount === 0) && latest.rawText) {
      latest.wordCount = latest.rawText.split(/\s+/).filter(Boolean).length;
    }

    return latest;
  }

  /**
   * Get the latest successful (COMPLETED) analysis for a candidate
   */
  async getLatestSuccessful(userId) {
    const canonicalUserId = String(userId);
    let doc = await ResumeAnalysis.findOne({ userId: canonicalUserId, isLatestSuccessful: true });
    if (!doc) {
      doc = await ResumeAnalysis.findOne({ userId: canonicalUserId, status: 'COMPLETED' })
        .sort({ versionNumber: -1, createdAt: -1 });
    }
    if (doc && (!doc.wordCount || doc.wordCount === 0) && doc.rawText) {
      doc.wordCount = doc.rawText.split(/\s+/).filter(Boolean).length;
    }
    return doc;
  }

  /**
   * Get the latest upload attempt (regardless of status) for a candidate
   */
  async getLatestAttempt(userId) {
    const canonicalUserId = String(userId);
    let doc = await ResumeAnalysis.findOne({ userId: canonicalUserId, isLatestAttempt: true });
    if (!doc) {
      doc = await ResumeAnalysis.findOne({ userId: canonicalUserId }).sort({ versionNumber: -1, createdAt: -1 });
    }
    if (doc && (!doc.wordCount || doc.wordCount === 0) && doc.rawText) {
      doc.wordCount = doc.rawText.split(/\s+/).filter(Boolean).length;
    }
    return doc;
  }

  /**
   * Get all resume versions for a candidate with full lifecycle attributes
   */
  async getVersions(userId) {
    const canonicalUserId = String(userId);
    const versions = await ResumeAnalysis.find({ userId: canonicalUserId })
      .select(
        'versionNumber versionId isLatest isLatestSuccessful isLatestAttempt status extractionQuality isPartial retryCount maxRetries failureReason errorMessage fileName fileSize wordCount rawText atsScore scoreBreakdown targetRole createdAt updatedAt'
      )
      .sort({ versionNumber: -1, createdAt: -1 })
      .lean();

    return versions.map((v) => ({
      ...v,
      wordCount: v.wordCount || (v.rawText ? v.rawText.split(/\s+/).filter(Boolean).length : 0),
    }));
  }

  /**
   * Get a specific resume version by ID, UUID, or versionNumber with strict candidate ownership
   */
  async getVersionById(userId, versionIdentifier) {
    const canonicalUserId = String(userId);

    const userConditions = [{ userId: canonicalUserId }];
    if (mongoose.Types.ObjectId.isValid(canonicalUserId)) {
      userConditions.push({ userId: new mongoose.Types.ObjectId(canonicalUserId) });
    }

    const idConditions = [];
    if (mongoose.Types.ObjectId.isValid(versionIdentifier)) {
      idConditions.push({ _id: versionIdentifier });
    }
    if (typeof versionIdentifier === 'string') {
      idConditions.push({ versionId: versionIdentifier });
      const trimmed = versionIdentifier.trim();
      if (/^\d+$/.test(trimmed)) {
        idConditions.push({ versionNumber: parseInt(trimmed, 10) });
      }
    } else if (typeof versionIdentifier === 'number') {
      idConditions.push({ versionNumber: versionIdentifier });
    }

    if (idConditions.length === 0) {
      throw ApiError.badRequest('Invalid version identifier specified');
    }

    const doc = await ResumeAnalysis.findOne({
      $and: [
        { $or: userConditions },
        { $or: idConditions },
      ],
    });

    if (!doc) {
      // Check if document exists under another candidate to enforce cross-user access denial
      const otherUserDoc = await ResumeAnalysis.findOne({ $or: idConditions });
      if (otherUserDoc && String(otherUserDoc.userId) !== canonicalUserId) {
        throw ApiError.forbidden('Access denied. You cannot access another candidate’s resume version.');
      }
      throw ApiError.notFound('Resume version not found');
    }

    if ((!doc.wordCount || doc.wordCount === 0) && doc.rawText) {
      doc.wordCount = doc.rawText.split(/\s+/).filter(Boolean).length;
    }

    return doc;
  }

  /**
   * Retry AI analysis for a failed or retryable resume version
   * Enforces:
   * 1. Candidate ownership.
   * 2. Eligible failure states (only RETRYABLE_FAILURE or FAILED).
   * 3. Maximum retry limit enforcement (default: 3).
   * 4. Cooldown window (10 seconds between attempts).
   * 5. Atomic state locking via findOneAndUpdate to prevent duplicate concurrent retries.
   * 6. Concurrency check: older retries never overwrite newer completed versions.
   */
  async retryAnalysis(userId, versionIdentifier) {
    if (!userId) {
      throw ApiError.unauthorized('Authentication required to retry resume analysis.');
    }
    const canonicalUserId = String(userId);
    const targetDoc = await this.getVersionById(canonicalUserId, versionIdentifier);

    if (String(targetDoc.userId) !== canonicalUserId) {
      throw ApiError.forbidden('Access denied. You can only retry your own resume versions.');
    }

    // 1. State eligibility: ONLY RETRYABLE_FAILURE or FAILED can be retried
    if (targetDoc.status === 'COMPLETED') {
      throw ApiError.badRequest('This resume version has already been successfully analyzed.');
    }
    if (targetDoc.status === 'ANALYZING' || targetDoc.status === 'EXTRACTING') {
      throw ApiError.conflict('An analysis or retry is already in progress for this resume version. Please wait.');
    }
    if (!['RETRYABLE_FAILURE', 'FAILED'].includes(targetDoc.status)) {
      throw ApiError.badRequest(`Resume version with status '${targetDoc.status}' is not eligible for retry.`);
    }

    // 2. Maximum retry limit enforcement
    const maxRetries = targetDoc.maxRetries || 3;
    if ((targetDoc.retryCount || 0) >= maxRetries) {
      throw ApiError.badRequest(
        `Maximum retry limit reached (${targetDoc.retryCount}/${maxRetries}) for this resume version. Please upload a new resume document.`
      );
    }

    // 3. Cooldown enforcement (10-second window)
    const COOLDOWN_MS = 10000;
    if (targetDoc.lastRetryAt) {
      const elapsedMs = Date.now() - new Date(targetDoc.lastRetryAt).getTime();
      if (elapsedMs < COOLDOWN_MS) {
        const remainingSec = Math.ceil((COOLDOWN_MS - elapsedMs) / 1000);
        throw ApiError.tooManyRequests(
          `Retry cooldown active. Please wait ${remainingSec} second${remainingSec > 1 ? 's' : ''} before attempting another retry.`
        );
      }
    }

    const textToAnalyze = targetDoc.rawText ? targetDoc.rawText.trim() : '';
    if (!textToAnalyze || textToAnalyze.length < 20) {
      throw ApiError.badRequest('This resume version has unreadable or missing text and cannot be re-analyzed.');
    }

    // 4. Atomic lock: Only transition to ANALYZING if currently RETRYABLE_FAILURE or FAILED
    const lockedDoc = await ResumeAnalysis.findOneAndUpdate(
      {
        _id: targetDoc._id,
        userId: canonicalUserId,
        status: { $in: ['RETRYABLE_FAILURE', 'FAILED'] },
      },
      {
        $set: {
          status: 'ANALYZING',
          lastRetryAt: new Date(),
        },
        $inc: { retryCount: 1 },
      },
      { new: true }
    );

    if (!lockedDoc) {
      throw ApiError.conflict('A concurrent retry or analysis is already underway for this resume version.');
    }

    // Re-extract skills via Python ML service if not previously extracted
    let mlSkills = Array.isArray(lockedDoc.extractedSkillDetails) && lockedDoc.extractedSkillDetails.length > 0
      ? lockedDoc.extractedSkillDetails
      : [];
    if (mlSkills.length === 0) {
      try {
        mlSkills = await this._extractSkillsViaMlService(textToAnalyze);
      } catch (e) {
        logger.warn(`Retry ML skill extraction: ${e.message}`);
      }
    }

    try {
      let aiAnalysis = await resumeAnalyzer.analyzeResumeStructured({
        resumeText: textToAnalyze,
        targetRole: lockedDoc.targetRole || 'Software Engineer',
      });

      if (mlSkills && mlSkills.length > 0) {
        const mlSkillNames = mlSkills.map((s) => s.canonical_name || s.skill_id);
        const existingTech = Array.isArray(aiAnalysis.skills?.technical) ? aiAnalysis.skills.technical : [];
        aiAnalysis.skills = {
          ...(aiAnalysis.skills || {}),
          technical: deduplicateSkills([...existingTech, ...mlSkillNames], 75),
        };
      }

      const sanitizedRetryAi = validateAndNormalizeExtraction(aiAnalysis, { rawText: textToAnalyze });
      aiAnalysis = { ...aiAnalysis, ...sanitizedRetryAi };

      // Check if a newer version has already completed successfully
      const newerCompleted = await ResumeAnalysis.findOne({
        userId: canonicalUserId,
        versionNumber: { $gt: lockedDoc.versionNumber },
        status: 'COMPLETED',
        isLatestSuccessful: true,
      });
      const shouldBeLatestSuccessful = !newerCompleted;

      // Check if a newer attempt exists
      const newerAttempt = await ResumeAnalysis.findOne({
        userId: canonicalUserId,
        versionNumber: { $gt: lockedDoc.versionNumber },
      });
      const shouldBeLatestAttempt = !newerAttempt;

      if (shouldBeLatestSuccessful) {
        await ResumeAnalysis.updateMany(
          { userId: canonicalUserId, versionNumber: { $lt: lockedDoc.versionNumber } },
          { $set: { isLatest: false, isLatestSuccessful: false } }
        );
      }

      if (shouldBeLatestAttempt) {
        await ResumeAnalysis.updateMany(
          { userId: canonicalUserId, versionNumber: { $lt: lockedDoc.versionNumber } },
          { $set: { isLatestAttempt: false } }
        );
      }

      // Promote this version
      lockedDoc.status = 'COMPLETED';
      lockedDoc.isLatest = shouldBeLatestSuccessful;
      lockedDoc.isLatestSuccessful = shouldBeLatestSuccessful;
      lockedDoc.isLatestAttempt = shouldBeLatestAttempt;
      lockedDoc.isPartial = false;
      lockedDoc.failureReason = null;
      lockedDoc.errorMessage = null;
      lockedDoc.candidateInfo = aiAnalysis.candidateInfo;
      lockedDoc.atsScore = aiAnalysis.atsScore;
      lockedDoc.scoreBreakdown = aiAnalysis.scoreBreakdown;
      lockedDoc.summary = aiAnalysis.summary;
      lockedDoc.skills = aiAnalysis.skills;
      lockedDoc.sections = aiAnalysis.sections;
      lockedDoc.workExperience = aiAnalysis.workExperience;
      lockedDoc.workExperienceHighlights = aiAnalysis.workExperienceHighlights;
      lockedDoc.projects = aiAnalysis.projects;
      lockedDoc.education = aiAnalysis.education;
      lockedDoc.certifications = aiAnalysis.certifications;
      lockedDoc.achievements = aiAnalysis.achievements;
      lockedDoc.spokenLanguages = aiAnalysis.spokenLanguages || [];
      lockedDoc.relevantDomains = aiAnalysis.relevantDomains || [];
      lockedDoc.quantifiableMetrics = aiAnalysis.quantifiableMetrics;
      lockedDoc.extractionMetadata = aiAnalysis.extractionMetadata;
      lockedDoc.profileSync = lockedDoc.profileSync || { status: 'PENDING_REVIEW' };
      lockedDoc.atsFeedback = aiAnalysis.atsFeedback;
      lockedDoc.tailoredQuestions = Array.isArray(aiAnalysis.tailoredQuestions) ? aiAnalysis.tailoredQuestions : [];
      lockedDoc.extractedSkillDetails = mlSkills;

      await lockedDoc.save();
      logger.info(
        `Resume version ${lockedDoc.versionNumber} successfully retried and completed for user ${canonicalUserId}`
      );
      return lockedDoc;
    } catch (retryError) {
      logger.error(`Retry failed for resume version ${lockedDoc.versionNumber}: ${retryError.message}`);
      const isRetryable = this._isRetryableError(retryError);
      lockedDoc.status = isRetryable ? 'RETRYABLE_FAILURE' : 'FAILED';
      lockedDoc.failureReason = retryError.message;
      lockedDoc.errorMessage = retryError.message;
      await lockedDoc.save();
      throw ApiError.internal(`Resume retry failed: ${retryError.message}`);
    }
  }

  /**
   * Recovers any in-flight analyses that were interrupted by a server restart or process crash
   * @param {number} olderThanMs - Optional age threshold in ms. If > 0, only jobs older than this are recovered.
   */
  async recoverStaleInFlightAnalyses(olderThanMs = 0) {
    try {
      const query = { status: { $in: ['EXTRACTING', 'ANALYZING'] } };
      if (olderThanMs > 0) {
        query.updatedAt = { $lt: new Date(Date.now() - olderThanMs) };
      }
      const result = await ResumeAnalysis.updateMany(
        query,
        {
          $set: {
            status: 'RETRYABLE_FAILURE',
            failureReason: 'Analysis interrupted by server restart or process termination. Ready for retry.',
            errorMessage: 'Analysis interrupted by server restart',
            isPartial: true,
          },
        }
      );
      if (result.modifiedCount > 0) {
        logger.info(`Recovered ${result.modifiedCount} stale in-flight resume analyses to RETRYABLE_FAILURE.`);
      }
      return result.modifiedCount;
    } catch (err) {
      logger.warn(`Could not recover stale in-flight resume analyses: ${err.message}`);
      return 0;
    }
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

  // ─── Private Extraction Quality & ML Integration Helpers ─────────

  _assessExtractionQuality(cleanText) {
    if (!cleanText || typeof cleanText !== 'string' || cleanText.trim().length === 0) {
      return 'UNREADABLE';
    }
    const words = cleanText.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    if (wordCount < 50) {
      return 'POOR';
    }

    const sectionKeywords = [
      /\b(experience|work history|employment|employment history)\b/i,
      /\b(education|academics|qualifications|university|college|degree)\b/i,
      /\b(skills|technical skills|competencies|technologies)\b/i,
      /\b(projects|personal projects|portfolio|academic projects)\b/i,
      /\b(certifications|certificates|licenses)\b/i,
      /\b(summary|profile|about me|objective)\b/i,
      /\b(contact|email|phone|linkedin|github)\b/i,
    ];

    const matchedSections = sectionKeywords.filter((regex) => regex.test(cleanText)).length;

    if (wordCount >= 150 && matchedSections >= 3) {
      return 'HIGH';
    }
    if (wordCount >= 50 && matchedSections >= 1) {
      return 'MEDIUM';
    }
    return 'POOR';
  }

  async _extractSkillsViaMlService(cleanText) {
    if (!cleanText || cleanText.length < 20) return [];
    try {
      const url = `${env.ML_SERVICE_URL}/internal/v1/skills/extract`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Service-Key': env.INTERNAL_SERVICE_KEY,
        },
        body: JSON.stringify({
          text: cleanText.substring(0, 15000),
          source_type: 'resume',
          source_reference: 'upload',
        }),
      });

      if (!response.ok) {
        logger.warn(`ML Service skill extraction returned HTTP ${response.status}`);
        return [];
      }

      const data = await response.json();
      return Array.isArray(data?.skills) ? data.skills : [];
    } catch (err) {
      logger.warn(`ML Service skill extraction call failed: ${err.message}`);
      return [];
    }
  }

  _isRetryableError(error) {
    if (!error) return false;
    const status = error.status || error.code || error.statusCode;
    if (status === 429 || status === 503 || status === 504 || (typeof status === 'number' && status >= 500 && status < 600)) {
      return true;
    }
    const msg = String(error.message || '').toLowerCase();
    const retryableKeywords = [
      '429',
      'resource_exhausted',
      'quota',
      'rate limit',
      'too many requests',
      'timeout',
      'etimedout',
      'esockettimedout',
      'econnreset',
      'fetch failed',
      'network',
      'service unavailable',
      'temporarily unavailable',
      'malformed',
      'json',
      'unexpected token',
      'empty response',
      'retryable',
    ];
    return retryableKeywords.some((keyword) => msg.includes(keyword));
  }

  _buildPartialAnalysisData(cleanText, mlSkills = [], targetRole = 'Software Engineer') {
    // 1. Non-PII links and boolean format checks (NEVER extract full name, email, phone, or location)
    const hasEmailPattern = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/i.test(cleanText);
    const hasPhonePattern = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/.test(cleanText);
    const linkedinMatch = cleanText.match(/(https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+)/i);
    const githubMatch = cleanText.match(/(https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+)/i);

    const candidateInfo = {
      linkedin: linkedinMatch ? linkedinMatch[1] : '',
      github: githubMatch ? githubMatch[1] : '',
      portfolio: '',
    };

    // 2. Section presence
    const hasContact = Boolean(hasEmailPattern || hasPhonePattern || linkedinMatch);
    const hasExperience = /\b(experience|employment|work history)\b/i.test(cleanText);
    const hasSkills = /\b(skills|technical skills|competencies)\b/i.test(cleanText) || mlSkills.length > 0;
    const hasEducation = /\b(education|bachelor|master|degree|university|college|b\.tech|m\.tech|b\.s\.|m\.s\.)\b/i.test(
      cleanText
    );
    const hasProjects = /\b(projects|portfolio)\b/i.test(cleanText);
    const hasSummary = /\b(summary|objective|profile|about)\b/i.test(cleanText);

    const sections = {
      hasContact,
      hasSummary,
      hasExperience,
      hasSkills,
      hasProjects,
      hasEducation,
      hasCertifications: /\b(certifications|certified|certificates)\b/i.test(cleanText),
    };

    // 3. Technical & domain competencies from ML taxonomy + fallback keywords
    const rawDetectedSkills = mlSkills.map((s) => s.canonical_name || s.skill_id);
    const fallbackPool = [
      'JavaScript',
      'TypeScript',
      'React',
      'Node.js',
      'Python',
      'Java',
      'C++',
      'SQL',
      'MongoDB',
      'PostgreSQL',
      'Docker',
      'AWS',
      'Git',
      'HTML',
      'CSS',
      'Redux',
      'Express',
      'Tailwind CSS',
      'Salesforce CRM',
      'HubSpot',
      'Financial Modeling',
      'Project Management',
      'Tableau',
      'Power BI',
      'Microsoft Excel',
      'SEO',
      'Talent Acquisition',
    ];
    fallbackPool.forEach((skillLabel) => {
      const escaped = skillLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(cleanText)) {
        rawDetectedSkills.push(skillLabel);
      }
    });
    const detectedSkills = deduplicateSkills(rawDetectedSkills, 50);

    const skills = {
      languages: [],
      frameworks: [],
      databases: [],
      cloudAndDevops: [],
      tools: [],
      soft: [],
      technical: detectedSkills,
    };

    // 4. Calculate ATS score using deterministic scoring engine (non-PII presence)
    const scoreResult = resumeAnalyzer.calculateAtsScore({
      extractedData: {
        candidateInfo,
        sections,
        skills,
        workExperience: hasExperience
          ? [{ title: 'Experience Section Present', company: 'Pending Full Parse', duration: '', highlights: [] }]
          : [],
        projects: hasProjects
          ? [{ title: 'Projects Section Present', technologies: [], description: 'Pending full AI parse', highlights: [] }]
          : [],
        education: hasEducation ? [{ degree: 'Education Section Present', institution: 'Pending Full Parse', year: '' }] : [],
      },
      rawText: cleanText,
      targetRole,
    });

    return {
      candidateInfo,
      sections,
      skills,
      atsScore: scoreResult.atsScore,
      scoreBreakdown: scoreResult.scoreBreakdown,
      summary: `Selectable resume text parsed cleanly (${detectedSkills.length} competencies matched). AI narrative synthesis pending retry.`,
      workExperience: [],
      workExperienceHighlights: [],
      projects: [],
      education: [],
      certifications: [],
      achievements: [],
      spokenLanguages: [],
      relevantDomains: [],
      extractionMetadata: {
        schemaVersion: '2.0',
        excludedFieldsEnforced: { name: true, email: true, phone: true, location: true },
        excludedFieldsStrippedCount: 0,
        uncertainFields: [
          {
            path: 'fullExtraction',
            field: 'Partial Fallback Mode',
            value: 'AI structuring unavailable',
            reason: 'Only selectable text and core skills were parsed; retry analysis before syncing work experience or education.',
          },
        ],
        extractedAt: new Date(),
      },
      quantifiableMetrics: scoreResult.quantifiableMetricsDetected || [],
      atsFeedback: {
        strengths: ['Selectable text successfully extracted', `${detectedSkills.length} competencies identified`],
        improvements: [
          'Complete AI analysis retry to generate full structural narrative and tailored interview questions.',
        ],
        missingEssentialSections: [],
      },
      tailoredQuestions: [],
    };
  }
}

module.exports = new ResumeService();
