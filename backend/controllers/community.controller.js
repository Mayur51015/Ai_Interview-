const communityService = require('../services/community.service');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');
const User = require('../models/User');

/**
 * Community Controller — handles community post & comment endpoints.
 */
class CommunityController {
  // ── Posts ───────────────────────────────────────────────

  async createPost(req, res, next) {
    try {
      const { title, type, tags, category } = req.body;
      const rawContent = req.body.content || req.body.body || req.body.text;
      const content = typeof rawContent === 'string' ? rawContent.trim() : '';

      // Determine authenticated identity strictly server-side (prevent impersonation)
      let authorId = req.user?._id || req.user?.mongoId;
      if (!authorId && req.user?.id) {
        const userDoc = await User.findOne({ supabaseId: req.user.id });
        if (userDoc) authorId = userDoc._id;
      }

      if (!authorId) {
        throw ApiError.unauthorized('Authenticated candidate account not found');
      }

      const post = await communityService.createPost(authorId, {
        title,
        content,
        type,
        tags,
        category,
      });

      return ApiResponse.created(res, 'Post created successfully', { post });
    } catch (error) {
      next(error);
    }
  }

  async getPost(req, res, next) {
    try {
      const post = await communityService.getPost(req.params.id);
      return ApiResponse.success(res, 200, 'Post retrieved', { post });
    } catch (error) {
      next(error);
    }
  }

  async listPosts(req, res, next) {
    try {
      const { page, limit, type, tag, sort } = req.query;
      const result = await communityService.listPosts({
        page: parseInt(page, 10) || 1,
        limit: parseInt(limit, 10) || 10,
        type,
        tag,
        sort,
      });

      return ApiResponse.success(res, 200, 'Posts retrieved', result.posts, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async updatePost(req, res, next) {
    try {
      const { title, content, tags } = req.body;
      const post = await communityService.updatePost(req.user, req.params.id, {
        title,
        content,
        tags,
      });

      return ApiResponse.success(res, 200, 'Post updated successfully', { post });
    } catch (error) {
      next(error);
    }
  }

  async deletePost(req, res, next) {
    try {
      const postId = req.params.postId || req.params.id;
      const result = await communityService.deletePost(req.user, postId);
      return ApiResponse.success(res, 200, result.message, result);
    } catch (error) {
      next(error);
    }
  }

  // ── Likes ──────────────────────────────────────────────

  async toggleLike(req, res, next) {
    try {
      const result = await communityService.toggleLike(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, result.liked ? 'Post liked' : 'Post unliked', result);
    } catch (error) {
      next(error);
    }
  }

  // ── Comments ───────────────────────────────────────────

  async addComment(req, res, next) {
    try {
      const comment = await communityService.addComment(req.user._id, req.params.id, req.body.content);
      return ApiResponse.created(res, 'Comment added', { comment });
    } catch (error) {
      next(error);
    }
  }

  async getComments(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await communityService.getComments(req.params.id, {
        page: parseInt(page, 10) || 1,
        limit: parseInt(limit, 10) || 20,
      });
      return ApiResponse.success(res, 200, 'Comments retrieved', result.comments, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async deleteComment(req, res, next) {
    try {
      const result = await communityService.deleteComment(req.user, req.params.id, req.params.commentId);
      return ApiResponse.success(res, 200, result.message);
    } catch (error) {
      next(error);
    }
  }

  async toggleCommentLike(req, res, next) {
    try {
      const result = await communityService.toggleCommentLike(req.user._id, req.params.id, req.params.commentId);
      return ApiResponse.success(res, 200, result.liked ? 'Comment liked' : 'Comment unliked', result);
    } catch (error) {
      next(error);
    }
  }

  // ── User Posts ─────────────────────────────────────────

  async getUserPosts(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await communityService.getUserPosts(req.params.userId, {
        page: parseInt(page, 10) || 1,
        limit: parseInt(limit, 10) || 10,
      });

      return ApiResponse.success(res, 200, 'User posts retrieved', result.posts, result.pagination);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CommunityController();
