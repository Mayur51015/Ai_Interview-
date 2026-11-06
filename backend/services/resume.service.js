const fs = require('fs');
const path = require('path');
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
 * Resume Service — Complete AI/ML Resume Intelligence & Job Description Matching
 * Integrates text extraction (PDF/DOCX), Gemini structured analysis, Supabase object storage,
 * and MongoDB persistence.
 */
class ResumeService {
  /**
   * Process a resume upload: extract text, run structured AI analysis, store file in Supabase Storage,
   * and persist in MongoDB.
   */
  async analyzeResume(userId, file, targetRole = 'Software Engineer') {
    if (!file) {
      throw ApiError.badRequest('No resume file uploaded.');
    }

    const ext = path.extname(file.originalname).toLowerCase();
    let extractedText;

    try {
      if (ext === '.pdf') {
        const buffer = file.buffer || fs.readFileSync(file.path);
        try {
          extractedText = await this._extractFromPdf(buffer);
        } catch (pdfErr) {
          extractedText = buffer.toString('utf-8');
        }
      } else if (ext === '.docx') {
        const buffer = file.buffer || fs.readFileSync(file.path);
        extractedText = await this._extractFromDocx(buffer);
      } else if (ext === '.txt') {
        const buffer = file.buffer || fs.readFileSync(file.path);
        extractedText = buffer.toString('utf-8');
      } else {
        throw ApiError.badRequest('Unsupported file format. Please upload a PDF, DOCX, or TXT file.');
      }
    } catch (error) {
      if (file.path) this._cleanupFile(file.path);
      if (error instanceof ApiError) throw error;
      throw ApiError.badRequest(`Failed to extract text from file: ${error.message}`);
    }

    if (!extractedText || extractedText.trim().length < 50) {
      if (file.path) this._cleanupFile(file.path);
      throw ApiError.badRequest('Could not extract sufficient readable text from the document.');
    }

    // 1. Upload to Supabase Storage private 'resumes' bucket
    let fileMetadata = null;
    try {
      fileMetadata = await storageService.upload({
        userId: String(userId),
        bucketName: 'resumes',
        file,
      });
    } catch (storageError) {
      logger.warn(`Could not store resume in Supabase Storage: ${storageError.message}`);
    }

    // 2. Run Structured Gemini Analysis
    const aiAnalysis = await resumeAnalyzer.analyzeResumeStructured({
      resumeText: extractedText,
      targetRole,
    });

    // 3. Persist in MongoDB ResumeAnalysis collection
    const resumeRecord = await ResumeAnalysis.findOneAndUpdate(
      { userId: String(userId) },
      {
        userId: String(userId),
        targetRole,
        fileName: file.originalname,
        fileId: fileMetadata?.fileId || null,
        fileUrl: fileMetadata?.url || null,
        fileSize: file.size,
        wordCount: extractedText.split(/\s+/).length,
        rawText: extractedText.substring(0, 15000),
        candidateInfo: aiAnalysis.candidateInfo,
        atsScore: aiAnalysis.atsScore,
        summary: aiAnalysis.summary,
        skills: aiAnalysis.skills,
        sections: aiAnalysis.sections,
        workExperienceHighlights: aiAnalysis.workExperienceHighlights,
        atsFeedback: aiAnalysis.atsFeedback,
      },
      { upsert: true, new: true }
    );

    // Clean up temporary disk file if exists
    if (file.path) this._cleanupFile(file.path);

    logger.info(`Resume analyzed and saved for user ${userId}: ATS score ${aiAnalysis.atsScore}`);
    return resumeRecord;
  }

  /**
   * Match a candidate's resume against a target Job Description
   */
  async matchJobDescription(userId, { resumeText, jobDescription, targetRole = 'Software Engineer' }) {
    let textToMatch = resumeText;

    if (!textToMatch) {
      const latest = await ResumeAnalysis.findOne({ userId: String(userId) }).sort({ createdAt: -1 });
      if (!latest || !latest.rawText) {
        throw ApiError.badRequest('No resume found on file. Please upload a resume first or provide resume text.');
      }
      textToMatch = latest.rawText;
    }

    const matchResult = await resumeAnalyzer.matchJobDescription({
      resumeText: textToMatch,
      jobDescription,
      targetRole,
    });

    // Persist last JD match result in MongoDB
    await ResumeAnalysis.findOneAndUpdate(
      { userId: String(userId) },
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

    if (!textToUse) {
      const latest = await ResumeAnalysis.findOne({ userId: String(userId) }).sort({ createdAt: -1 });
      if (!latest || !latest.rawText) {
        throw ApiError.badRequest('No resume found on file. Please upload a resume first or provide resume text.');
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
      { userId: String(userId) },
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
    const latest = await ResumeAnalysis.findOne({ userId: String(userId) }).sort({ createdAt: -1 });
    return latest;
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
    const data = await pdfParse(dataBuffer);
    return data.text;
  }

  async _extractFromDocx(dataBuffer) {
    const result = await mammoth.extractRawText({ buffer: dataBuffer });
    return result.value;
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
