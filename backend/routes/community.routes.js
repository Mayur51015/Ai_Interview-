const express = require('express');
const router = express.Router();
const communityController = require('../controllers/community.controller');
const {
  createPostRules,
  updatePostRules,
  addCommentRules,
  postIdRules,
  commentIdRules,
  listPostsRules,
} = require('../validators/community.validator');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');

/**
 * Community Routes
 * Prefix: /api/v1/community
 *
 * Read routes are public, write routes require authentication & permissions.
 */

// ── Public Routes ────────────────────────────────────────

// List posts (feed) with pagination and filters
router.get(
  '/posts',
  listPostsRules,
  validate,
  communityController.listPosts
);

// Get a single post
router.get(
  '/posts/:id',
  postIdRules,
  validate,
  communityController.getPost
);

// Get comments for a post
router.get(
  '/posts/:id/comments',
  postIdRules,
  validate,
  communityController.getComments
);

// Get posts by a specific user
router.get(
  '/users/:userId/posts',
  communityController.getUserPosts
);

// ── Authenticated Routes ─────────────────────────────────

// Create a post
router.post(
  '/posts',
  authenticate,
  requirePermission('community.post'),
  createPostRules,
  validate,
  communityController.createPost
);

// Update a post
router.put(
  '/posts/:id',
  authenticate,
  requirePermission('community.post'),
  updatePostRules,
  validate,
  communityController.updatePost
);

// Delete a post (Author or Moderator)
router.delete(
  '/posts/:id',
  authenticate,
  postIdRules,
  validate,
  communityController.deletePost
);

// Toggle like on a post
router.post(
  '/posts/:id/like',
  authenticate,
  postIdRules,
  validate,
  communityController.toggleLike
);

// Add a comment
router.post(
  '/posts/:id/comments',
  authenticate,
  requirePermission('community.post'),
  addCommentRules,
  validate,
  communityController.addComment
);

// Delete a comment
router.delete(
  '/posts/:id/comments/:commentId',
  authenticate,
  commentIdRules,
  validate,
  communityController.deleteComment
);

// Toggle like on a comment
router.post(
  '/posts/:id/comments/:commentId/like',
  authenticate,
  commentIdRules,
  validate,
  communityController.toggleCommentLike
);

module.exports = router;
