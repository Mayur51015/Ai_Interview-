const express = require('express');
const router = express.Router();
const multer = require('multer');
const fileController = require('../controllers/file.controller');
const { authenticate, requirePermission } = require('../middleware/auth');
const ApiError = require('../utils/apiError');

// Multer memory storage (keeps buffer in memory for direct upload to Supabase)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max limit (specific bucket limits checked in service)
  },
});

// Safe Multer error wrapper to prevent connection drops/resets
const handleFileUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(ApiError.payloadTooLarge('File size exceeds maximum allowed upload limit'));
        }
        return next(ApiError.badRequest(`File upload error: ${err.message}`));
      }
      return next(ApiError.badRequest(err.message || 'File upload failed'));
    }
    next();
  });
};

router.use(authenticate);

// Upload file to a specific bucket (avatars, resumes, interview-recordings, community-media)
router.post('/upload', handleFileUpload, fileController.upload);
router.post('/upload/:bucket', handleFileUpload, fileController.upload);

// Get temporary signed URL or public URL
router.get('/:fileId/access', fileController.getAccessUrl);

// Delete file
router.delete('/:fileId', fileController.deleteFile);

// List user files
router.get('/mine', fileController.listMyFiles);

module.exports = router;
