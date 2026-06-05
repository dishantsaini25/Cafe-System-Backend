"use strict";

const notificationsService = require("./notifications.service");
const settingsService       = require("../settings/settings.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class NotificationsController {
  async getAll(req, res) {
    const result = await notificationsService.getAll(
      req.user.userId, req.user.isSystem, req.query
    );
    return paginatedResponse(res, result.notifications, result.pagination, "Notifications retrieved");
  }

  async getRecent(req, res) {
    const data = await notificationsService.getRecent(req.user.userId, req.user.isSystem);
    return successResponse(res, data, "Recent notifications retrieved");
  }

  async markRead(req, res) {
    await notificationsService.markRead(req.params.id, req.user.userId, req.user.isSystem);
    return successResponse(res, null, "Marked as read");
  }

  async markAllRead(req, res) {
    await notificationsService.markAllRead(req.user.userId, req.user.isSystem);
    return successResponse(res, null, "All notifications marked as read");
  }

  async getLoginLogs(req, res) {
    const result = await notificationsService.getLoginLogs(req.query);
    return paginatedResponse(res, result.logs, result.pagination, "Login logs retrieved");
  }

  async getSystemAlerts(req, res) {
    const result = await notificationsService.getSystemAlerts(
      req.user.userId, req.user.isSystem, req.query
    );
    return paginatedResponse(res, result.alerts, result.pagination, "System alerts retrieved");
  }

  async getSettings(req, res) {
    const data = await settingsService.getNotificationSettings();
    return successResponse(res, data, "Notification settings retrieved");
  }

  async updateSettings(req, res) {
    const data = await settingsService.updateNotificationSettings(req.body, req.user.userId);
    return successResponse(res, data, "Notification settings updated");
  }

  async sendTest(req, res) {
    await notificationsService.sendTestNotification(req.user.userId);
    return successResponse(res, null, "Test notification sent");
  }
}

module.exports = new NotificationsController();
