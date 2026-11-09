const Post = require('../models/Post');
const Comment = require('../models/Comment');
const User = require('../models/User');
const mongoose = require('mongoose');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { PAGINATION } = require('../utils/constants');

/**
 * Community Service — business logic for posts, comments, and likes.
 *
 * Note: Post model uses `author` (not userId) and `isVisible` for moderation.
 *       Comment model uses `author` (not userId) and `isVisible` for moderation.
 */
class CommunityService {
  // ─── Posts ─────────────────────────────────────────────

  /**
   * Create a new community post.
   */
  async createPost(userId, { title, content, type = 'discussion', tags = [], category } = {}) {
    if (!userId) {
      throw ApiError.unauthorized('Valid user identity is required to create a post');
    }

    // Clean, sanitize, deduplicate tags
    let cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).replace(/^#/, '').toLowerCase().trim()).filter(Boolean)
      : [];

    // If category is provided, optionally tag it if space permits
    if (category && typeof category === 'string' && category.trim()) {
      const catTag = category.trim().toLowerCase();
      if (!cleanTags.includes(catTag) && cleanTags.length < 5) {
        cleanTags.push(catTag);
      }
    }

    cleanTags = Array.from(new Set(cleanTags)).slice(0, 5);

    const post = await Post.create({
      author: userId,
      title: typeof title === 'string' ? title.trim() : '',
      content: typeof content === 'string' ? content.trim() : '',
      type: type || 'discussion',
      tags: cleanTags,
    });

    logger.info(`Post created: ${post._id} by user ${userId}`);
    return post;
  }

  /**
   * Alias for getPost to satisfy callers expecting getPostById.
   */
  async getPostById(postId) {
    return this.getPost(postId);
  }

  /**
   * Get a single post by ID with author info.
   */
  async getPost(postId) {
    const post = await Post.findById(postId)
      .populate('author', 'name')
      .lean();

    if (!post) {
      throw ApiError.notFound('Post not found');
    }

    // Get comment count
    const commentCount = await Comment.countDocuments({ postId, isVisible: true });

    return {
      ...post,
      commentCount,
      likeCount: post.likes ? post.likes.length : 0,
    };
  }

  /**
   * List posts with pagination, type filter, and tag filter.
   */
  async listPosts({ page = 1, limit = 10, type, tag } = {}) {
    const clampedLimit = Math.min(limit, PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * clampedLimit;

    const filter = { isVisible: true };
    if (type) filter.type = type;
    if (tag) filter.tags = tag.toLowerCase();

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .populate('author', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    // Batch get comment counts
    const postIds = posts.map((p) => p._id);
    const commentCounts = await Comment.aggregate([
      { $match: { postId: { $in: postIds }, isVisible: true } },
      { $group: { _id: '$postId', count: { $sum: 1 } } },
    ]);
    const countMap = {};
    commentCounts.forEach((c) => (countMap[c._id.toString()] = c.count));

    const enrichedPosts = posts.map((p) => ({
      ...p,
      commentCount: countMap[p._id.toString()] || 0,
      likeCount: p.likes ? p.likes.length : 0,
    }));

    return {
      posts: enrichedPosts,
      pagination: {
        page,
        limit: clampedLimit,
        total,
        totalPages: Math.ceil(total / clampedLimit),
      },
    };
  }

  /**
   * Update a post (only by the author).
   */
  async updatePost(userContext, postId, updates) {
    const post = await Post.findById(postId);
    if (!post) throw ApiError.notFound('Post not found');
    const uId = userContext._id || userContext.mongoId || userContext.id || userContext;
    const isAuthor = post.author.toString() === uId.toString();
    const isMod = userContext.permissions && userContext.permissions.includes('community.moderate');
    if (!isAuthor && !isMod) throw ApiError.forbidden('You can only edit your own posts');

    const allowedFields = ['title', 'content', 'tags'];
    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        post[key] = key === 'tags' ? updates[key].map((t) => t.toLowerCase().trim()) : updates[key];
      }
    }

    await post.save();
    logger.info(`Post updated: ${postId}`);
    return post;
  }

  /**
   * Delete a post (soft delete via isVisible, only by author or authorized staff).
   */
  async deletePost(userContext, postId) {
    if (!postId || !mongoose.isValidObjectId(postId)) {
      throw ApiError.badRequest('Invalid post ID');
    }

    const post = await Post.findById(postId);
    if (!post || post.isVisible === false) {
      throw ApiError.notFound('Post not found or has already been deleted');
    }

    // Resolve caller identity strictly from authenticated userContext
    let callerMongoId = userContext?._id || userContext?.mongoId;
    if (!callerMongoId && userContext?.id) {
      const userDoc = await User.findOne({ supabaseId: userContext.id });
      if (userDoc) callerMongoId = userDoc._id;
    }
    if (!callerMongoId && userContext?.email) {
      const userDoc = await User.findOne({ email: userContext.email.toLowerCase().trim() });
      if (userDoc) callerMongoId = userDoc._id;
    }

    if (!callerMongoId) {
      throw ApiError.unauthorized('Authenticated user context could not be verified');
    }

    const isAuthor = post.author.toString() === callerMongoId.toString();

    const role = String(userContext.role || '').toUpperCase();
    const roles = Array.isArray(userContext.roles) ? userContext.roles.map((r) => String(r).toUpperCase()) : [];
    const isStaff =
      role === 'ADMIN' ||
      role === 'SUPER ADMIN' ||
      role === 'MODERATOR' ||
      roles.includes('ADMIN') ||
      roles.includes('SUPER ADMIN') ||
      roles.includes('MODERATOR') ||
      (userContext.permissions && userContext.permissions.includes('community.moderate'));

    if (!isAuthor && !isStaff) {
      throw ApiError.forbidden('You do not have permission to delete this post. Only the post author or a moderator can delete it.');
    }

    // Soft delete post
    post.isVisible = false;
    await post.save();

    // Soft delete associated comments to maintain referential integrity
    await Comment.updateMany({ postId: post._id }, { $set: { isVisible: false } });

    logger.info(`Post deleted (soft-delete): ${postId} by user ${callerMongoId}`);
    return {
      success: true,
      message: 'Post deleted successfully',
      postId: post._id.toString(),
    };
  }

  // ─── Likes ─────────────────────────────────────────────

  /**
   * Toggle like on a post.
   */
  async toggleLike(userId, postId) {
    const post = await Post.findById(postId);

    if (!post) {
      throw ApiError.notFound('Post not found');
    }

    const userIdStr = userId.toString();
    const likeIndex = post.likes.findIndex((id) => id.toString() === userIdStr);
    let liked;

    if (likeIndex === -1) {
      post.likes.push(userId);
      liked = true;
    } else {
      post.likes.splice(likeIndex, 1);
      liked = false;
    }

    post.likeCount = post.likes.length;
    await post.save();

    return {
      liked,
      likeCount: post.likes.length,
    };
  }

  // ─── Comments ──────────────────────────────────────────

  /**
   * Add a comment to a post.
   */
  async addComment(userId, postId, content) {
    const post = await Post.findById(postId);

    if (!post) {
      throw ApiError.notFound('Post not found');
    }

    const comment = await Comment.create({
      postId,
      author: userId,
      content,
    });

    // Update post comment count
    post.commentCount = await Comment.countDocuments({ postId, isVisible: true });
    await post.save();

    logger.info(`Comment added: ${comment._id} on post ${postId}`);
    return comment;
  }

  /**
   * Get comments for a post with pagination.
   */
  async getComments(postId, { page = 1, limit = 20 } = {}) {
    const clampedLimit = Math.min(limit, PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * clampedLimit;

    const [comments, total] = await Promise.all([
      Comment.find({ postId, isVisible: true })
        .populate('author', 'name')
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(clampedLimit)
        .lean(),
      Comment.countDocuments({ postId, isVisible: true }),
    ]);

    const enrichedComments = comments.map((c) => ({
      ...c,
      likeCount: c.likes ? c.likes.length : 0,
    }));

    return {
      comments: enrichedComments,
      pagination: {
        page,
        limit: clampedLimit,
        total,
        totalPages: Math.ceil(total / clampedLimit),
      },
    };
  }

  /**
   * Delete a comment (soft delete, only by the comment author).
   */
  async deleteComment(userId, postId, commentId) {
    const comment = await Comment.findOne({ _id: commentId, postId });

    if (!comment) {
      throw ApiError.notFound('Comment not found');
    }

    const uId = userId._id || userId.mongoId || userId.id || userId;
    const isAuthor = comment.author.toString() === uId.toString();
    const isMod = userId.permissions && userId.permissions.includes('community.moderate');
    if (!isAuthor && !isMod) throw ApiError.forbidden('You do not have permission to delete this comment');

    comment.isVisible = false;
    await comment.save();

    // Update post comment count
    const post = await Post.findById(postId);
    if (post) {
      post.commentCount = await Comment.countDocuments({ postId, isVisible: true });
      await post.save();
    }

    return { message: 'Comment deleted successfully' };
  }

  /**
   * Toggle like on a comment.
   */
  async toggleCommentLike(userId, postId, commentId) {
    const comment = await Comment.findOne({ _id: commentId, postId });

    if (!comment) {
      throw ApiError.notFound('Comment not found');
    }

    const userIdStr = userId.toString();
    const likeIndex = comment.likes.findIndex((id) => id.toString() === userIdStr);
    let liked;

    if (likeIndex === -1) {
      comment.likes.push(userId);
      liked = true;
    } else {
      comment.likes.splice(likeIndex, 1);
      liked = false;
    }

    comment.likeCount = comment.likes.length;
    await comment.save();

    return {
      liked,
      likeCount: comment.likes.length,
    };
  }

  // ─── User Posts ────────────────────────────────────────

  /**
   * Get all posts by a specific user.
   */
  async getUserPosts(userId, { page = 1, limit = 10 } = {}) {
    const clampedLimit = Math.min(limit, PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * clampedLimit;

    const filter = { author: userId, isVisible: true };

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    return {
      posts,
      pagination: {
        page,
        limit: clampedLimit,
        total,
        totalPages: Math.ceil(total / clampedLimit),
      },
    };
  }
}

module.exports = new CommunityService();
