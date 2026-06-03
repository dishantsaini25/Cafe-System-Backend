"use strict";

const { prisma } = require("../../config/database");
const { getSocketInstance } = require("../../sockets");
const logger = require("../../config/logger");

class NotificationsService {
  /**
   * Get paginated notifications for a user (or all for admins)
   */
  async getAll(userId, isSystem, query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const where = isSystem
      ? {}                           // super admin sees all
      : { OR: [{ userId }, { userId: null }] };  // user sees own + broadcasts

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true } } },
      }),
      prisma.notification.count({ where }),
    ]);

    return { notifications, pagination: { page, limit, total } };
  }

  async getRecent(userId) {
    return prisma.notification.findMany({
      where: { OR: [{ userId }, { userId: null }] },
      take: 10,
      orderBy: { createdAt: "desc" },
    });
  }

  async markRead(id, userId) {
    return prisma.notification.updateMany({
      where: { id, OR: [{ userId }, { userId: null }] },
      data: { isRead: true },
    });
  }

  async markAllRead(userId) {
    return prisma.notification.updateMany({
      where: { OR: [{ userId }, { userId: null }], isRead: false },
      data: { isRead: true },
    });
  }

  async getLoginLogs(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(100, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where: { action: { in: ["LOGIN", "LOGIN_FAILED"] } },
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, role: { select: { name: true } } } } },
      }),
      prisma.activityLog.count({
        where: { action: { in: ["LOGIN", "LOGIN_FAILED"] } },
      }),
    ]);

    return { logs, pagination: { page, limit, total } };
  }

  async getSystemAlerts(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const where = { type: { in: ["SYSTEM_ALERT", "LOW_STOCK", "ACCOUNT_LOCKED"] } };
    const [alerts, total] = await Promise.all([
      prisma.notification.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
      prisma.notification.count({ where }),
    ]);

    return { alerts, pagination: { page, limit, total } };
  }

  /**
   * Create and broadcast a notification
   */
  async create({ userId = null, type, title, message, channel = "IN_APP", metadata = null }) {
    const notification = await prisma.notification.create({
      data: { userId, type, title, message, channel, metadata },
    });

    // Real-time push via Socket.io
    const io = getSocketInstance();
    if (io) {
      if (userId) {
        io.to(`user:${userId}`).emit("notification:new", notification);
      } else {
        io.to("admin").emit("notification:new", notification);
      }
    }

    return notification;
  }

  async sendTestNotification(userId) {
    return this.create({
      userId,
      type: "SYSTEM_ALERT",
      title: "Test Notification",
      message: "This is a test notification from Cafe System.",
      channel: "IN_APP",
    });
  }
}

module.exports = new NotificationsService();
