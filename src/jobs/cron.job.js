"use strict";

const authRepository = require("../modules/auth/auth.repository");
const { cache } = require("../config/redis");
const logger = require("../config/logger");

// Simple cron-style scheduling without external cron libraries
// Runs on server startup and sets intervals

function startCronJobs() {
  // 1. Clean up expired refresh tokens — every 24h
  setInterval(async () => {
    try {
      const result = await authRepository.cleanupExpiredTokens();
      logger.info(`Cron: Cleaned up ${result.count} expired refresh tokens`);
    } catch (err) {
      logger.error("Cron: Token cleanup failed:", err.message);
    }
  }, 24 * 60 * 60 * 1000);

  // 2. Invalidate dashboard cache — every 30s to keep it fresh
  setInterval(async () => {
    await cache.del("dashboard:stats");
  }, 30 * 1000);

  // 3. Unlock locked accounts — every 15 min
  setInterval(async () => {
    try {
      const { prisma } = require("../config/database");
      const result = await prisma.user.updateMany({
        where: {
          status: "LOCKED",
          lockedUntil: { lt: new Date() },
        },
        data: {
          status: "ACTIVE",
          loginAttempts: 0,
          lockedUntil: null,
        },
      });
      if (result.count > 0) {
        logger.info(`Cron: Unlocked ${result.count} account(s)`);
      }
    } catch (err) {
      logger.error("Cron: Account unlock failed:", err.message);
    }
  }, 15 * 60 * 1000);

  // 4. Log that cron jobs started
  logger.info("Cron jobs started (token cleanup / account unlock / cache invalidation)");
}

module.exports = { startCronJobs };
