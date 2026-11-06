const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { registerRules, loginRules, refreshTokenRules } = require('../validators/auth.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

/**
 * Auth Routes — /api/v1/auth
 *
 * POST   /register  — Create new account
 * POST   /login     — Authenticate & get tokens
 * POST   /refresh   — Refresh access token
 * POST   /logout    — Invalidate refresh token (requires auth)
 * GET    /me        — Get current user (requires auth)
 */

// Public routes (rate limited to prevent brute force)
router.post('/register', authLimiter, registerRules, validate, authController.register);
router.post('/login', authLimiter, loginRules, validate, authController.login);
router.post('/refresh', authLimiter, refreshTokenRules, validate, authController.refresh);

// Protected routes
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);

module.exports = router;
