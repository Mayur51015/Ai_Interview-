const notificationService = require('../services/notification.service');
const ApiResponse = require('../utils/apiResponse');

class NotificationController {
  async getNotifications(req, res, next) {
    try {
      const { unreadOnly, page, limit } = req.query;
      const result = await notificationService.getNotifications(req.user.id, {
        unreadOnly: unreadOnly === 'true' || unreadOnly === true,
        page,
        limit,
      });
      return ApiResponse.success(res, 200, 'Notifications retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async markAsRead(req, res, next) {
    try {
      const { id } = req.params;
      const result = await notificationService.markAsRead(req.user.id, id);
      return ApiResponse.success(res, 200, 'Notification marked as read', result);
    } catch (error) {
      next(error);
    }
  }

  async markAllAsRead(req, res, next) {
    try {
      const result = await notificationService.markAllAsRead(req.user.id);
      return ApiResponse.success(res, 200, 'All notifications marked as read', result);
    } catch (error) {
      next(error);
    }
  }

  async deleteNotification(req, res, next) {
    try {
      const { id } = req.params;
      const result = await notificationService.deleteNotification(req.user.id, id);
      return ApiResponse.success(res, 200, 'Notification deleted', result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new NotificationController();

