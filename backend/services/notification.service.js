const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

class NotificationService {
  /**
   * Create and deliver an in-app notification with real-time socket push.
   */
  async createNotification({ userId, type, title, message, link = null, metadata = null }) {
    if (!userId || !type || !title || !message) {
      throw ApiError.badRequest('userId, type, title, and message are required for notifications.');
    }

    const id = crypto.randomUUID();
    const metadataJson = metadata ? JSON.stringify(metadata) : null;

    await mysqlService.query(
      `INSERT INTO notifications (id, user_id, type, title, message, link, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, type, title, message, link, metadataJson]
    );

    const notification = {
      id,
      userId,
      type,
      title,
      message,
      link,
      metadata,
      isRead: false,
      readAt: null,
      createdAt: new Date(),
    };

    // Attempt real-time socket dispatch
    try {
      const { sendUserPush } = require('../sockets/liveSignal');
      if (typeof sendUserPush === 'function') {
        sendUserPush(userId, 'notification:new', notification);

        // Also emit specific domain events for convenience
        if (type === 'interview_offer') {
          sendUserPush(userId, 'interview:offered', notification);
        } else if (type === 'interview_accepted') {
          sendUserPush(userId, 'interview:accepted', notification);
        } else if (type === 'recruiter_verified') {
          sendUserPush(userId, 'recruiter:verified', notification);
        } else if (type === 'recruiter_rejected') {
          sendUserPush(userId, 'recruiter:rejected', notification);
        } else if (type === 'evaluation_ready') {
          sendUserPush(userId, 'evaluation:ready', notification);
        }
      }
    } catch (pushErr) {
      logger.warn(`Could not push real-time notification to user ${userId}: ${pushErr.message}`);
    }

    logger.info(`Notification created for user ${userId} [${type}]: "${title}"`);
    return notification;
  }

  /**
   * Get user notifications with unread badge count and pagination.
   */
  async getNotifications(userId, { unreadOnly = false, page = 1, limit = 20 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['user_id = ?'];
    const params = [userId];

    if (unreadOnly) {
      whereClauses.push('is_read = FALSE');
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    // Total count for current filter
    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) AS total FROM notifications ${whereSql}`,
      params
    );

    // Total unread count (always returned for badge display)
    const unreadRow = await mysqlService.queryOne(
      'SELECT COUNT(*) AS unreadCount FROM notifications WHERE user_id = ? AND is_read = FALSE',
      [userId]
    );

    const rows = await mysqlService.query(
      `SELECT id, user_id, type, title, message, link, metadata, is_read, read_at, created_at
       FROM notifications
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const notifications = rows.map((r) => {
      let parsedMetadata = null;
      if (r.metadata) {
        try {
          parsedMetadata = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
        } catch {
          parsedMetadata = r.metadata;
        }
      }
      return {
        id: r.id,
        userId: r.user_id,
        type: r.type,
        title: r.title,
        message: r.message,
        link: r.link,
        metadata: parsedMetadata,
        isRead: Boolean(r.is_read),
        readAt: r.read_at,
        createdAt: r.created_at,
      };
    });

    return {
      notifications,
      unreadCount: unreadRow?.unreadCount || 0,
      total: countRow?.total || 0,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil((countRow?.total || 0) / limitNum) || 1,
    };
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(userId, notificationId) {
    const notif = await mysqlService.queryOne(
      'SELECT id, is_read FROM notifications WHERE id = ? AND user_id = ?',
      [notificationId, userId]
    );

    if (!notif) {
      throw ApiError.notFound('Notification not found or access denied.');
    }

    if (!notif.is_read) {
      await mysqlService.query(
        'UPDATE notifications SET is_read = TRUE, read_at = CURRENT_TIMESTAMP WHERE id = ?',
        [notificationId]
      );

      try {
        const { sendUserPush } = require('../sockets/liveSignal');
        sendUserPush(userId, 'notification:read', { id: notificationId });
      } catch {
        // Ignore socket delivery error
      }
    }

    return { success: true, id: notificationId };
  }

  /**
   * Mark all unread notifications for a user as read.
   */
  async markAllAsRead(userId) {
    await mysqlService.query(
      'UPDATE notifications SET is_read = TRUE, read_at = CURRENT_TIMESTAMP WHERE user_id = ? AND is_read = FALSE',
      [userId]
    );

    try {
      const { sendUserPush } = require('../sockets/liveSignal');
      sendUserPush(userId, 'notification:all_read', {});
    } catch {
      // Ignore socket delivery error
    }

    return { success: true };
  }

  /**
   * Delete a notification.
   */
  async deleteNotification(userId, notificationId) {
    const result = await mysqlService.query(
      'DELETE FROM notifications WHERE id = ? AND user_id = ?',
      [notificationId, userId]
    );

    if (result.affectedRows === 0) {
      throw ApiError.notFound('Notification not found or access denied.');
    }

    return { success: true, id: notificationId };
  }
}

module.exports = new NotificationService();

