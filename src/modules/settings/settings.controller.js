"use strict";

const settingsService = require("./settings.service");
const { successResponse } = require("../../utils/response");

class SettingsController {
  async getCafe(req, res) {
    const data = await settingsService.getCafeSettings();
    return successResponse(res, data, "Cafe settings retrieved");
  }
  async updateCafe(req, res) {
    const data = await settingsService.updateCafeSettings(req.body, req.user.userId);
    return successResponse(res, data, "Cafe settings saved");
  }
  async getBilling(req, res) {
    const data = await settingsService.getBillingSettings();
    return successResponse(res, data, "Billing settings retrieved");
  }
  async updateBilling(req, res) {
    const data = await settingsService.updateBillingSettings(req.body, req.user.userId);
    return successResponse(res, data, "Billing settings saved");
  }
  async getPrinter(req, res) {
    const data = await settingsService.getPrinterSettings();
    return successResponse(res, data, "Printer settings retrieved");
  }
  async updatePrinter(req, res) {
    const data = await settingsService.updatePrinterSettings(req.body, req.user.userId);
    return successResponse(res, data, "Printer settings saved");
  }
  async getNotifications(req, res) {
    const data = await settingsService.getNotificationSettings();
    return successResponse(res, data, "Notification settings retrieved");
  }
  async updateNotifications(req, res) {
    const data = await settingsService.updateNotificationSettings(req.body, req.user.userId);
    return successResponse(res, data, "Notification settings saved");
  }
}

module.exports = new SettingsController();
