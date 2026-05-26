const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const resumeController = require('../controllers/resume.controller');
const { authenticate } = require('../middleware/auth');

/**
 * Multer configuration for resume uploads.
 * Accepts PDF and DOCX files, max 5MB.
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', 'uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `resume-${req.user._id}-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const allowedExtensions = ['.pdf', '.docx'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and DOCX files are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
});

/**
 * Resume Routes
 * All routes require authentication.
 *
 * Prefix: /api/v1/resume
 */

router.use(authenticate);

// Upload and analyze resume
router.post('/upload', upload.single('resume'), resumeController.uploadResume);

// Generate personalized questions from resume skills
router.post('/generate-questions', resumeController.generateQuestionSet);

// Skill gap analysis
router.post('/skill-gap', resumeController.getSkillGap);

module.exports = router;
