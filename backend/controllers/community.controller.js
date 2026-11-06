const communityService = require('../services/community.service');
const ApiResponse = require('../utils/apiResponse');

/**
 * Community Controller — handles community post & comment endpoints.
 */
class CommunityController {
  // ── Posts ───────────────────────────────────────────────

  async createPost(req, res, next) {
    try {
      const { title, content, type, tags } = req.body;
      const post = await communityService.createPost(req.user._id, {
        title,
        content,
        type,
        tags,
      });

      return ApiResponse.created(res, 'Post created successfully', { post });
    } catch (error) {
      next(error);
    }
  }

  async getPost(req, res, next) {
    try {
      const post = await communityService.getPostById(req.params.id);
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
      const result = await communityService.deletePost(req.user, req.params.id);
      return ApiResponse.success(res, 200, result.message);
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
