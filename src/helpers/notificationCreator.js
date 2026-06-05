"use strict";

/**
 * Central helper — creates a notification + broadcasts via socket.
 * Non-blocking: always called with .catch() so it never breaks the main flow.
 *
 * Targeting rules:
 *  - userId = null  → broadcast to ALL admin users (system-wide alert)
 *  - userId set     → only that user gets it
 *  - roleNames[]    → all users of those roles get it (multi-cast)
 */

const { prisma }          = require("../config/database");
const { getSocketInstance } = require("../sockets");
const logger              = require("../config/logger");

/**
 * Create one notification row and push via socket.
 */
async function _create({ userId = null, type, title, message, metadata = null }) {
  const notification = await prisma.notification.create({
    data: { userId, type, title, message, channel: "IN_APP", metadata },
  });

  const io = getSocketInstance();
  if (io) {
    if (userId) {
      io.of("/admin").to(`user:${userId}`).emit("notification:new", notification);
    } else {
      io.of("/admin").to("admin").emit("notification:new", notification);
    }
  }
  return notification;
}

/**
 * Broadcast to all active users of given role names.
 * Also always creates one broadcast record (userId=null) so admin sees it too.
 */
async function notifyRoles(roleNames, { type, title, message, metadata } = {}) {
  try {
    // Global broadcast record (visible to super admin & stored once)
    await _create({ userId: null, type, title, message, metadata });

    // Per-user notifications for target roles
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        status: "ACTIVE",
        role: { name: { in: roleNames } },
      },
      select: { id: true },
    });

    await Promise.all(
      users.map((u) => _create({ userId: u.id, type, title, message, metadata }))
    );
  } catch (err) {
    logger.error("notifyRoles failed:", err.message);
  }
}

/**
 * Broadcast to everyone (userId = null).
 */
async function notifyAll({ type, title, message, metadata } = {}) {
  try {
    await _create({ userId: null, type, title, message, metadata });
  } catch (err) {
    logger.error("notifyAll failed:", err.message);
  }
}

/**
 * Notify a single user.
 */
async function notifyUser(userId, { type, title, message, metadata } = {}) {
  try {
    await _create({ userId, type, title, message, metadata });
  } catch (err) {
    logger.error("notifyUser failed:", err.message);
  }
}

/**
 * Log an activity (login/logout/actions etc.) to ActivityLog.
 */
async function logActivity(userId, action, description, ipAddress = null) {
  try {
    await prisma.activityLog.create({
      data: { userId, action, description, ipAddress },
    });
  } catch (err) {
    logger.error("logActivity failed:", err.message);
  }
}

module.exports = { notifyAll, notifyRoles, notifyUser, logActivity };
