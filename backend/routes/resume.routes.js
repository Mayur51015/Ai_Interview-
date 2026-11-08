const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const resumeController = require('../controllers/resume.controller');
const { authenticate, requirePermission } = require('../middleware/auth');
const { aiLimiter, resumeLimiter } = require('../middleware/rateLimiter');

/**
 * Multer configuration for resume uploads using Memory Storage.
 * Accepts PDF and DOCX files, max 10MB.
 */
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedExtensions = ['.pdf', '.docx', '.txt'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, DOCX, and TXT files are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

/**
 * Resume Routes — /api/v1/resume
 */

router.use(authenticate);

// 1. Upload and analyze resume with Gemini AI
router.post(
  '/upload',
  requirePermission('resume.upload'),
  resumeLimiter,
  upload.single('resume'),
  resumeController.uploadResume
);

// 2. Job Description matching
router.post(
  '/match-jd',
  requirePermission('resume.upload'),
  aiLimiter,
  resumeController.matchJobDescription
);

// 3. Tailored questions generator derived from resume claims
router.post(
  '/tailored-questions',
  requirePermission('interview.create'),
  aiLimiter,
  resumeController.generateTailoredQuestions
);
router.post(
  '/questions',
  requirePermission('interview.create'),
  aiLimiter,
  resumeController.generateTailoredQuestions
);

// 4. Retrieve latest stored resume analysis
router.get(
  '/latest',
  resumeController.getLatestAnalysis
);

// 4b. Version Management: list all versions, fetch specific version, compare versions
router.get(
  '/versions',
  resumeController.getVersions
);
router.get(
  '/versions/:versionId',
  resumeController.getVersionById
);
router.post(
  '/versions/:versionId/retry',
  requirePermission('resume.upload'),
  aiLimiter,
  resumeController.retryAnalysis
);
router.post(
  '/compare',
  aiLimiter,
  resumeController.compareVersions
);

// 5. Skill gap analysis
router.post(
  '/gap-analysis',
  requirePermission('resume.upload'),
  resumeController.getSkillGap
);
router.post(
  '/skill-gap',
  requirePermission('resume.upload'),
  resumeController.getSkillGap
);

module.exports = router;
