"use strict";

const { prisma }            = require("../../config/database");
const { getSocketInstance } = require("../../sockets");
const logger                = require("../../config/logger");

class NotificationsService {
  /**
   * Get notifications for a user.
   * - Super admin  → all notifications (broadcast + personal)
   * - Other roles  → only their own notifications + broadcasts (userId=null)
   */
  async getAll(userId, isSystem, query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const where = isSystem
      ? {}
      : { OR: [{ userId }, { userId: null }] };

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where, skip, take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true } } },
      }),
      prisma.notification.count({ where }),
    ]);

    return { notifications, pagination: { page, limit, total } };
  }

  /**
   * Recent notifications for the header bell icon.
   */
  async getRecent(userId, isSystem) {
    const where = isSystem
      ? {}
      : { OR: [{ userId }, { userId: null }] };

    return prisma.notification.findMany({
      where, take: 10, orderBy: { createdAt: "desc" },
    });
  }

  async markRead(id, userId, isSystem) {
    const where = isSystem
      ? { id }
      : { id, OR: [{ userId }, { userId: null }] };
    return prisma.notification.updateMany({ where, data: { isRead: true } });
  }

  async markAllRead(userId, isSystem) {
    const where = isSystem
      ? { isRead: false }
      : { OR: [{ userId }, { userId: null }], isRead: false };
    return prisma.notification.updateMany({ where, data: { isRead: true } });
  }

  /**
   * Login / Logout activity log — admin only
   */
  async getLoginLogs(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(100, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where:   { action: { in: ["LOGIN", "LOGIN_FAILED", "LOGOUT"] } },
        skip, take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, role: { select: { name: true } } } } },
      }),
      prisma.activityLog.count({
        where: { action: { in: ["LOGIN", "LOGIN_FAILED", "LOGOUT"] } },
      }),
    ]);

    return { logs, pagination: { page, limit, total } };
  }

  /**
   * System alerts (visible to all authenticated users, filtered by role)
   */
  async getSystemAlerts(userId, isSystem, query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const where = isSystem
      ? { type: { in: ["SYSTEM_ALERT", "LOW_STOCK", "ACCOUNT_LOCKED", "STAFF_CREATED"] } }
      : {
          type:  { in: ["SYSTEM_ALERT", "LOW_STOCK", "ACCOUNT_LOCKED", "STAFF_CREATED"] },
          OR:    [{ userId }, { userId: null }],
        };

    const [alerts, total] = await Promise.all([
      prisma.notification.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
      prisma.notification.count({ where }),
    ]);

    return { alerts, pagination: { page, limit, total } };
  }

  /**
   * Create a notification and push it via Socket.io.
   */
  async create({ userId = null, type, title, message, channel = "IN_APP", metadata = null }) {
    const notification = await prisma.notification.create({
      data: { userId, type, title, message, channel, metadata },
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

  async sendTestNotification(userId) {
    return this.create({
      userId, type: "SYSTEM_ALERT",
      title:   "Test Notification",
      message: "This is a test notification from Cafe System.",
    });
  }
}

module.exports = new NotificationsService();
