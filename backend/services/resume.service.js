const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const aiService = require('./ai.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Resume Service — handles resume upload, text extraction,
 * skill parsing, and gap analysis vs interview performance.
 */
class ResumeService {
  constructor() {
    // Curated list of technical skills for extraction
    this.techSkills = new Set([
      // Languages
      'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'ruby',
      'php', 'swift', 'kotlin', 'scala', 'r', 'matlab', 'perl', 'dart', 'lua',
      // Frontend
      'react', 'reactjs', 'react.js', 'angular', 'vue', 'vuejs', 'vue.js', 'svelte',
      'next.js', 'nextjs', 'nuxt.js', 'gatsby', 'html', 'html5', 'css', 'css3',
      'sass', 'scss', 'less', 'tailwind', 'tailwindcss', 'bootstrap', 'material ui',
      'styled-components', 'webpack', 'vite', 'babel', 'redux', 'zustand', 'mobx',
      // Backend
      'node.js', 'nodejs', 'express', 'expressjs', 'fastify', 'nest.js', 'nestjs',
      'django', 'flask', 'fastapi', 'spring', 'spring boot', 'rails', 'laravel',
      'asp.net', '.net', 'graphql', 'rest', 'restful', 'grpc', 'websocket',
      // Database
      'mongodb', 'mongoose', 'postgresql', 'mysql', 'sqlite', 'redis', 'elasticsearch',
      'cassandra', 'dynamodb', 'firebase', 'firestore', 'supabase', 'prisma', 'sequelize',
      'sql', 'nosql',
      // DevOps & Cloud
      'docker', 'kubernetes', 'k8s', 'aws', 'azure', 'gcp', 'google cloud', 'heroku',
      'vercel', 'netlify', 'nginx', 'apache', 'jenkins', 'ci/cd', 'github actions',
      'terraform', 'ansible', 'linux', 'bash', 'shell scripting',
      // Tools
      'git', 'github', 'gitlab', 'bitbucket', 'jira', 'confluence', 'figma',
      'postman', 'swagger', 'npm', 'yarn', 'pnpm',
      // AI/ML
      'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'keras',
      'scikit-learn', 'pandas', 'numpy', 'opencv', 'nlp', 'computer vision',
      // Testing
      'jest', 'mocha', 'chai', 'cypress', 'selenium', 'playwright', 'testing library',
      'junit', 'pytest', 'unit testing', 'integration testing', 'tdd',
      // Concepts
      'data structures', 'algorithms', 'system design', 'design patterns',
      'microservices', 'api design', 'agile', 'scrum', 'oop', 'functional programming',
    ]);
  }

  /**
   * Process a resume upload: extract text, parse skills, store analysis.
   *
   * @param {string} userId
   * @param {object} file - Multer file object
   * @returns {object} Resume analysis result
   */
  async analyzeResume(userId, file) {
    if (!file) {
      throw ApiError.badRequest('No file uploaded');
    }

    const ext = path.extname(file.originalname).toLowerCase();
    let extractedText;

    try {
      if (ext === '.pdf') {
        extractedText = await this._extractFromPdf(file.path);
      } else if (ext === '.docx') {
        extractedText = await this._extractFromDocx(file.path);
      } else {
        throw ApiError.badRequest('Unsupported file format. Please upload a PDF or DOCX file.');
      }
    } catch (error) {
      // Clean up uploaded file on extraction failure
      this._cleanupFile(file.path);
      if (error instanceof ApiError) throw error;
      throw ApiError.badRequest('Failed to extract text from the uploaded file.');
    }

    if (!extractedText || extractedText.trim().length < 50) {
      this._cleanupFile(file.path);
      throw ApiError.badRequest('Could not extract sufficient text from the resume. Please upload a readable PDF or DOCX.');
    }

    // Extract skills
    const extractedSkills = this._extractSkills(extractedText);

    // Extract sections
    const sections = this._extractSections(extractedText);

    // Build analysis result
    const analysis = {
      userId,
      fileName: file.originalname,
      fileSize: file.size,
      extractedText: extractedText.substring(0, 5000), // Limit stored text
      wordCount: extractedText.split(/\s+/).length,
      skills: {
        technical: extractedSkills.technical,
        count: extractedSkills.technical.length,
      },
      sections: {
        hasEducation: sections.hasEducation,
        hasExperience: sections.hasExperience,
        hasProjects: sections.hasProjects,
        hasSkills: sections.hasSkills,
        hasContact: sections.hasContact,
      },
      analysisDate: new Date(),
    };

    // Clean up uploaded file after analysis
    this._cleanupFile(file.path);

    logger.info(`Resume analyzed for user ${userId}: ${extractedSkills.technical.length} skills found`);

    return analysis;
  }

  /**
   * Get skill gap analysis comparing resume skills with interview performance.
   *
   * @param {string} userId
   * @param {string[]} resumeSkills - Skills extracted from resume
   * @returns {object} Gap analysis result
   */
  async getSkillGapAnalysis(userId, resumeSkills = []) {
    const metrics = await PerformanceMetrics.findOne({ userId });

    if (!metrics) {
      return {
        resumeSkills,
        interviewedCategories: [],
        gaps: [],
        recommendations: ['Start practicing interviews to identify skill gaps'],
      };
    }

    // Categories the user has been interviewed on
    const interviewedCategories = metrics.categoryPerformance.map((c) => ({
      category: c.category,
      averageScore: Math.round(c.averageScore * 10) / 10,
      totalAttempts: c.totalAttempts,
    }));

    // Find gaps: categories with low scores or not on resume
    const weakCategories = metrics.categoryPerformance
      .filter((c) => c.averageScore < 6)
      .map((c) => c.category);

    // Skills on resume but not yet tested
    const resumeSkillsLower = resumeSkills.map((s) => s.toLowerCase());
    const testedCategories = metrics.categoryPerformance.map((c) => c.category.toLowerCase());
    const untestedSkills = resumeSkills.filter(
      (s) => !testedCategories.some((tc) => tc.includes(s.toLowerCase()) || s.toLowerCase().includes(tc))
    );

    const recommendations = [];
    if (weakCategories.length > 0) {
      recommendations.push(`Improve your skills in: ${weakCategories.join(', ')}`);
    }
    if (untestedSkills.length > 0) {
      recommendations.push(`Practice interviews for: ${untestedSkills.slice(0, 5).join(', ')}`);
    }
    if (metrics.strengths.length > 0) {
      recommendations.push(`Your strengths (${metrics.strengths.join(', ')}) are well-represented`);
    }

    return {
      resumeSkills,
      interviewedCategories,
      gaps: weakCategories,
      untestedSkills: untestedSkills.slice(0, 10),
      strengths: metrics.strengths,
      weaknesses: metrics.weaknesses,
      recommendations: recommendations.length > 0 ? recommendations : ['Keep practicing to build a stronger profile!'],
    };
  }

  async generateQuestionSet(userId, { skills = [], targetRole = 'Fresher', difficulty = 'beginner', totalQuestions = 5 }) {
    const category = skills.length > 0 ? skills.slice(0, 3).join(', ') : 'General Software Engineering';
    const questions = await aiService.generateInterviewQuestions({
      category,
      role: targetRole,
      difficulty,
      count: totalQuestions,
    });

    return {
      generatedFor: targetRole,
      category,
      difficulty,
      questions,
      totalQuestions: questions.length,
    };
  }

  // ─── Private Helpers ──────────────────────────────────

  async _extractFromPdf(filePath) {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text;
  }

  async _extractFromDocx(filePath) {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value;
  }

  _extractSkills(text) {
    const lowerText = text.toLowerCase();
    const found = new Set();

    for (const skill of this.techSkills) {
      // Use word boundary matching for single-word skills
      const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (regex.test(lowerText)) {
        // Normalize the skill name (capitalize first letter of each word)
        const normalized = skill
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        found.add(normalized);
      }
    }

    return {
      technical: Array.from(found).sort(),
    };
  }

  _extractSections(text) {
    const lowerText = text.toLowerCase();
    return {
      hasEducation: /\b(education|academic|degree|university|college|bachelor|master)\b/i.test(text),
      hasExperience: /\b(experience|work history|employment|internship|intern)\b/i.test(text),
      hasProjects: /\b(projects?|portfolio|built|developed|created)\b/i.test(text),
      hasSkills: /\b(skills?|technologies|tech stack|proficient|competencies)\b/i.test(text),
      hasContact: /\b(email|phone|linkedin|github|contact)\b/i.test(text),
    };
  }

  _cleanupFile(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      logger.warn(`Failed to cleanup file: ${filePath}`);
    }
  }
}

module.exports = new ResumeService();
