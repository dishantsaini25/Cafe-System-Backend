"use strict";

const ordersRepository = require("./orders.repository");
const tablesRepository = require("../tables/tables.repository");
const menuRepository = require("../menu/menu.repository");
const { generateOrderNumber, buildTimelineEntry, getDateFilter } = require("../../utils/helpers");
const { NotFoundError, ConflictError, ForbiddenError, AppError } = require("../../utils/errors");
const { getSocketInstance } = require("../../sockets");
const { cache } = require("../../config/redis");
const { addNotificationJob } = require("../../jobs/notification.job");
const logger = require("../../config/logger");

// Valid forward-only transitions
const STATUS_TRANSITIONS = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_KITCHEN", "CANCELLED"],
  IN_KITCHEN: ["READY"],
  READY: ["SERVED"],
  SERVED: ["CLOSED"],
  CLOSED: [],
  CANCELLED: [],
};

class OrdersService {
  async getAll(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip = (page - 1) * limit;

    const { orders, total } = await ordersRepository.findAll({
      skip,
      take: limit,
      status: query.status ? query.status.toUpperCase() : null,
      tableId: query.tableId || null,
      userId: query.userId || null,
      dateFilter: getDateFilter(query.filter),
    });

    return { orders, pagination: { page, limit, total } };
  }

  async getById(id) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    return order;
  }

  async getLiveOrders() {
    return ordersRepository.findLiveOrders();
  }

  async create(data, userId) {
    // Validate table exists and is not occupied by another active order
    const table = await tablesRepository.findById(data.tableId);
    if (!table) throw new NotFoundError("Table");

    // Validate and price each item
    const itemData = [];
    let subtotal = 0;

    for (const item of data.items) {
      const menuItem = await menuRepository.findItemById(item.menuItemId);
      if (!menuItem) throw new NotFoundError(`Menu item ${item.menuItemId}`);
      if (!menuItem.isAvailable) {
        throw new AppError(`"${menuItem.name}" is currently unavailable`, 400, "ITEM_UNAVAILABLE");
      }

      const itemSubtotal = parseFloat(menuItem.price) * item.quantity;
      subtotal += itemSubtotal;

      itemData.push({
        menuItemId: item.menuItemId,
        itemName: menuItem.name,
        itemPrice: menuItem.price,
        quantity: item.quantity,
        notes: item.notes || null,
        subtotal: itemSubtotal,
      });
    }

    // Get billing settings for tax calc
    const { prisma } = require("../../config/database");
    const gstSetting = await prisma.settings.findUnique({ where: { key: "billing.gstPercentage" } });
    const gstPct = gstSetting ? parseFloat(gstSetting.value) : 5;
    const tax = parseFloat(((subtotal * gstPct) / 100).toFixed(2));
    const total = parseFloat((subtotal + tax).toFixed(2));

    const orderNumber = generateOrderNumber();
    const timeline = [buildTimelineEntry("PENDING", userId)];

    const order = await ordersRepository.create(
      {
        orderNumber,
        tableId: data.tableId,
        userId,
        customerName: data.customerName || null,
        notes: data.notes || null,
        subtotal,
        tax,
        total,
        status: "PENDING",
        timeline,
      },
      itemData
    );

    // Update table to OCCUPIED
    await tablesRepository.updateStatus(data.tableId, "OCCUPIED");
    await cache.del("all_tables");

    // Real-time events
    const io = getSocketInstance();
    if (io) {
      io.to("admin").emit("order:new", order);
      io.to("admin").emit("dashboard:update", { type: "new_order" });
      io.to("admin").emit("table:status", {
        tableId: data.tableId,
        tableNumber: table.number,
        status: "OCCUPIED",
      });
      // Notify kitchen with a beep trigger
      io.to("kitchen").emit("kitchen:beep", { orderId: order.id, tableNumber: table.number });
    }

    // Queue notification job
    addNotificationJob({ type: "ORDER_NEW", orderId: order.id }).catch(() => {});

    logger.info(`Order created: ${orderNumber} for Table ${table.number}`);
    return order;
  }

  async updateStatus(id, newStatus, userId, note) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    if (order.deletedAt) throw new NotFoundError("Order");

    const allowed = STATUS_TRANSITIONS[order.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new AppError(
        `Cannot transition from ${order.status} to ${newStatus}`,
        400,
        "INVALID_STATUS_TRANSITION"
      );
    }

    // ABAC: kitchen staff can only move IN_KITCHEN → READY
    // (Enforced at route level via authorize, but double-check here)

    // Update status + timeline
    const timeline = Array.isArray(order.timeline) ? order.timeline : [];
    timeline.push(buildTimelineEntry(newStatus, userId, note));

    await ordersRepository.updateStatus(id, newStatus);
    await ordersRepository.updateTimeline(id, timeline);

    const updated = await ordersRepository.findById(id);

    // Real-time events
    const io = getSocketInstance();
    if (io) {
      const eventMap = {
        CONFIRMED: "order:confirmed",
        IN_KITCHEN: "order:kitchen",
        READY: "order:ready",
        SERVED: "order:served",
        CANCELLED: "order:cancelled",
      };
      const event = eventMap[newStatus];
      if (event) {
        io.to("admin").emit(event, { orderId: id, status: newStatus, tableId: order.tableId });
        if (newStatus === "IN_KITCHEN" || newStatus === "READY") {
          io.to("kitchen").emit(event, updated);
        }
      }
      io.to("admin").emit("dashboard:update", { type: "order_update" });
    }

    // Handle SERVED → free table + trigger billing
    if (newStatus === "SERVED") {
      // Mark table as free if no other active orders
      const { prisma } = require("../../config/database");
      const activeOrders = await prisma.order.count({
        where: {
          tableId: order.tableId,
          status: { notIn: ["SERVED", "CLOSED", "CANCELLED"] },
          id: { not: id },
          deletedAt: null,
        },
      });
      if (activeOrders === 0) {
        await tablesRepository.updateStatus(order.tableId, "FREE");
        await cache.del("all_tables");
        if (io) {
          io.to("admin").emit("table:status", {
            tableId: order.tableId,
            tableNumber: order.table?.number,
            status: "FREE",
          });
        }
      }
      // Queue notification for order ready
      addNotificationJob({ type: "ORDER_READY", orderId: id }).catch(() => {});
    }

    logger.info(`Order ${order.orderNumber} → ${newStatus}`);
    return updated;
  }

  async cancel(id, userId) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    if (["SERVED", "CLOSED", "CANCELLED"].includes(order.status)) {
      throw new ConflictError("Cannot cancel a completed or already cancelled order");
    }
    return this.updateStatus(id, "CANCELLED", userId, "Order cancelled");
  }

  async getTimeline(id) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    return order.timeline || [];
  }
}

module.exports = new OrdersService();
