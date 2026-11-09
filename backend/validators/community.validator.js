const { body, param, query } = require('express-validator');
const { POST_TYPES, INTERVIEW_CATEGORIES } = require('../utils/constants');

/**
 * Community validation rules for posts and comments.
 */

const createPostRules = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Post title is required')
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('content')
    .custom((val, { req }) => {
      const content = val !== undefined ? val : (req.body.body || req.body.text);
      if (content === undefined || content === null || (typeof content === 'string' && !content.trim())) {
        throw new Error('Post content is required');
      }
      if (typeof content !== 'string') {
        throw new Error('Content must be a string');
      }
      const trimmed = content.trim();
      if (trimmed.length < 10) {
        throw new Error('Content must be at least 10 characters');
      }
      if (trimmed.length > 5000) {
        throw new Error('Content cannot exceed 5000 characters');
      }
      req.body.content = trimmed;
      return true;
    }),
  body('type')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isIn(Object.values(POST_TYPES))
    .withMessage(`Post type must be one of: ${Object.values(POST_TYPES).join(', ')}`),
  body('category')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .custom((val) => {
      if (!val) return true;
      const normalizedCategories = (INTERVIEW_CATEGORIES || []).map((c) => c.toLowerCase());
      if (!normalizedCategories.includes(val.toLowerCase())) {
        throw new Error(
          `Unsupported category: "${val}". Supported categories: ${(INTERVIEW_CATEGORIES || []).join(', ')}`
        );
      }
      return true;
    }),
  body('tags')
    .optional({ nullable: true })
    .customSanitizer((val) => {
      if (typeof val === 'string') {
        return val.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
      }
      if (Array.isArray(val)) {
        return val.map((t) => (typeof t === 'string' ? t.trim().replace(/^#/, '') : '')).filter(Boolean);
      }
      return val;
    })
    .isArray({ max: 5 })
    .withMessage('Tags must be an array with max 5 items'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 30 })
    .withMessage('Each tag must be between 1 and 30 characters'),
];

const updatePostRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid post ID'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('content')
    .optional()
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage('Content must be between 10 and 5000 characters'),
  body('tags')
    .optional()
    .isArray({ max: 5 }),
];

const addCommentRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid post ID'),
  body('content')
    .trim()
    .notEmpty()
    .withMessage('Comment content is required')
    .isLength({ min: 1, max: 2000 })
    .withMessage('Comment must be between 1 and 2000 characters'),
];

const postIdRules = [
  param().custom((_, { req }) => {
    const id = req.params.postId || req.params.id;
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      throw new Error('Invalid post ID');
    }
    return true;
  }),
];

const commentIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid post ID'),
  param('commentId')
    .isMongoId()
    .withMessage('Invalid comment ID'),
];

const listPostsRules = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .toInt(),
  query('type')
    .optional()
    .isIn(Object.values(POST_TYPES)),
  query('tag')
    .optional()
    .trim(),
];

module.exports = {
  createPostRules,
  updatePostRules,
  addCommentRules,
  postIdRules,
  commentIdRules,
  listPostsRules,
};
