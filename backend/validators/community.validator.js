const { body, param, query } = require('express-validator');
const { POST_TYPES } = require('../utils/constants');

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
    .trim()
    .notEmpty()
    .withMessage('Post content is required')
    .isLength({ min: 10, max: 5000 })
    .withMessage('Content must be between 10 and 5000 characters'),
  body('type')
    .optional()
    .isIn(Object.values(POST_TYPES))
    .withMessage(`Post type must be one of: ${Object.values(POST_TYPES).join(', ')}`),
  body('tags')
    .optional()
    .isArray({ max: 5 })
    .withMessage('Tags must be an array with max 5 items'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 30 }),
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
  param('id')
    .isMongoId()
    .withMessage('Invalid post ID'),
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
