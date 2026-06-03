"use strict";

const { prisma } = require("../../config/database");
const { cache } = require("../../config/redis");
const logger = require("../../config/logger");

const DEFAULTS = {
  "cafe.general": { name: "Cafe System", gstin: "", email: "", phone: "", address: "", openTime: "08:00", closeTime: "22:00" },
  "cafe.billing": { gstPercentage: 5, currency: "INR", serviceChargePercentage: 0, discountEnabled: true },
  "cafe.printer": { printerIp: "192.168.1.100", defaultCopies: 1, autoPrintKOT: true, paperWidth: "80mm" },
  "cafe.notifications": { smsEnabled: false, emailEnabled: true, whatsappEnabled: false },
};

class SettingsService {
  async get(key) {
    const cacheKey = `settings:${key}`;
    const cached = await cache.get(cacheKey);
    if (cached) return cached;

    const setting = await prisma.settings.findUnique({ where: { key } });
    const value = setting?.value || DEFAULTS[key] || {};
    await cache.set(cacheKey, value, 300);
    return value;
  }

  async update(key, value, userId) {
    const setting = await prisma.settings.upsert({
      where: { key },
      update: { value, updatedById: userId },
      create: { key, value, category: key.split(".")[0], updatedById: userId },
    });
    await cache.del(`settings:${key}`);
    logger.info(`Settings updated: ${key} by ${userId}`);
    return setting.value;
  }

  async getCafeSettings() { return this.get("cafe.general"); }
  async updateCafeSettings(data, userId) { return this.update("cafe.general", data, userId); }
  async getBillingSettings() { return this.get("cafe.billing"); }
  async updateBillingSettings(data, userId) { return this.update("cafe.billing", data, userId); }
  async getPrinterSettings() { return this.get("cafe.printer"); }
  async updatePrinterSettings(data, userId) { return this.update("cafe.printer", data, userId); }
  async getNotificationSettings() { return this.get("cafe.notifications"); }
  async updateNotificationSettings(data, userId) { return this.update("cafe.notifications", data, userId); }
}

module.exports = new SettingsService();
