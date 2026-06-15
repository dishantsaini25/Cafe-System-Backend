"use strict";

const ordersRepository  = require("./orders.repository");
const tablesRepository  = require("../tables/tables.repository");
const menuRepository    = require("../menu/menu.repository");
const { generateOrderNumber, buildTimelineEntry, getDateFilter } = require("../../utils/helpers");
const { NotFoundError, ConflictError, AppError } = require("../../utils/errors");
const { getSocketInstance }  = require("../../sockets");
const { cache }              = require("../../config/redis");
const { notifyAll, notifyRoles, notifyUser } = require("../../helpers/notificationCreator");
const { addNotificationJob } = require("../../jobs/notification.job");
const logger = require("../../config/logger");

const STATUS_TRANSITIONS = {
  PENDING:    ["CONFIRMED", "CANCELLED"],
  CONFIRMED:  ["IN_KITCHEN", "CANCELLED"],
  IN_KITCHEN: ["READY"],
  READY:      ["SERVED"],
  SERVED:     ["CLOSED"],
  CLOSED:     [],
  CANCELLED:  [],
};

class OrdersService {
  async getAll(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip  = (page - 1) * limit;

    // Support comma-separated status list: "PENDING,CONFIRMED"
    let status = null;
    if (query.status) {
      const arr = query.status.toUpperCase().split(",").map((s) => s.trim()).filter(Boolean);
      status = arr.length === 1 ? arr[0] : arr;
    }

    const { orders, total } = await ordersRepository.findAll({
      skip, take: limit, status,
      tableId:    query.tableId  || null,
      userId:     query.userId   || null,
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
    const table = await tablesRepository.findById(data.tableId);
    if (!table) throw new NotFoundError("Table");

    const itemData = [];
    let subtotal   = 0;

    for (const item of data.items) {
      const menuItem = await menuRepository.findItemById(item.menuItemId);
      if (!menuItem) throw new NotFoundError(`Menu item ${item.menuItemId}`);
      if (!menuItem.isAvailable)
        throw new AppError(`"${menuItem.name}" is currently unavailable`, 400, "ITEM_UNAVAILABLE");

      const itemSub = parseFloat(menuItem.price) * item.quantity;
      subtotal += itemSub;
      itemData.push({
        menuItemId: item.menuItemId,
        itemName:   menuItem.name,
        itemPrice:  menuItem.price,
        quantity:   item.quantity,
        notes:      item.notes || null,
        subtotal:   itemSub,
      });
    }

    const { prisma } = require("../../config/database");
    const gstSetting = await prisma.settings.findUnique({ where: { key: "cafe.billing" } });
    const gstPct = gstSetting?.value?.gstPercentage ?? 5;
    const tax    = parseFloat(((subtotal * gstPct) / 100).toFixed(2));
    const total  = parseFloat((subtotal + tax).toFixed(2));

    const orderNumber = generateOrderNumber();
    const timeline    = [buildTimelineEntry("PENDING", userId)];

    const order = await ordersRepository.create(
      { orderNumber, tableId: data.tableId, userId, customerName: data.customerName || null,
        notes: data.notes || null, subtotal, tax, total, status: "PENDING", timeline },
      itemData
    );

    await tablesRepository.updateStatus(data.tableId, "OCCUPIED");
    await cache.del("all_tables");

    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("order:new", order);
      io.of("/admin").to("admin").emit("dashboard:update", { type: "new_order" });
      io.of("/admin").to("admin").emit("table:status", { tableId: data.tableId, tableNumber: table.number, status: "OCCUPIED" });
      io.of("/admin").to("kitchen").emit("kitchen:beep", { orderId: order.id, tableNumber: table.number });
      io.of("/kitchen").to("kitchen").emit("kitchen:beep", { orderId: order.id, tableNumber: table.number });
    }

    // ── Notifications ─────────────────────────────────────────────────────────
    const itemSummary = itemData.map((i) => `${i.quantity}x ${i.itemName}`).join(", ");
    notifyRoles(["Super Admin", "Manager", "Kitchen Staff"], {
      type:    "ORDER_NEW",
      title:   `New Order — Table ${table.number}`,
      message: `Order ${orderNumber} placed for Table ${table.number}: ${itemSummary}. Total: ₹${total}`,
      metadata: { orderId: order.id, orderNumber, tableNumber: table.number, total },
    }).catch(() => {});

    // Auto-print KOT if setting is enabled
    this.autoPrintKOT(order).catch((err) =>
      logger.error("Auto KOT print failed:", err.message)
    );

    logger.info(`Order created: ${orderNumber} for Table ${table.number}`);
    return order;
  }

  async autoPrintKOT(order) {
    try {
      const printService = require("../print/print.service");
      const settings = await printService.getPrinterSettings();
      if (settings && settings.autoPrintKOT) {
        await printService.addJob({
          type: "KOT",
          referenceId: order.orderNumber,
          referenceType: "KOT",
          copies: settings.defaultCopies || 1,
          orderId: order.id,
        });
      }
    } catch (err) {
      logger.error("autoPrintKOT error:", err.message);
    }
  }

  async updateStatus(id, newStatus, userId, note) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    if (order.deletedAt) throw new NotFoundError("Order");

    const allowed = STATUS_TRANSITIONS[order.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new AppError(
        `Cannot transition from ${order.status} to ${newStatus}`,
        400, "INVALID_STATUS_TRANSITION"
      );
    }

    const timeline = Array.isArray(order.timeline) ? order.timeline : [];
    timeline.push(buildTimelineEntry(newStatus, userId, note));

    await ordersRepository.updateStatus(id, newStatus);
    await ordersRepository.updateTimeline(id, timeline);
    const updated = await ordersRepository.findById(id);

    const io = getSocketInstance();
    const eventMap = {
      CONFIRMED:  "order:confirmed",
      IN_KITCHEN: "order:kitchen",
      READY:      "order:ready",
      SERVED:     "order:served",
      CANCELLED:  "order:cancelled",
    };
    const event = eventMap[newStatus];
    if (io && event) {
      io.of("/admin").to("admin").emit(event, { orderId: id, status: newStatus, tableId: order.tableId });
      if (newStatus === "IN_KITCHEN" || newStatus === "READY") {
        io.of("/admin").to("kitchen").emit(event, updated);
        io.of("/kitchen").to("kitchen").emit(event, updated);
      }
      io.of("/admin").to("admin").emit("dashboard:update", { type: "order_update" });
    }

    // ── Status-specific notifications ─────────────────────────────────────────
    const tableNum = order.table?.number;
    const orderNum = order.orderNumber;

    if (newStatus === "IN_KITCHEN") {
      notifyRoles(["Kitchen Staff"], {
        type: "ORDER_NEW", title: `Order in Kitchen — Table ${tableNum}`,
        message: `Order ${orderNum} sent to kitchen. Please prepare.`,
        metadata: { orderId: id, tableNumber: tableNum },
      }).catch(() => {});
    }

    if (newStatus === "READY") {
      notifyRoles(["Super Admin", "Manager", "Waiter", "Cashier"], {
        type: "ORDER_READY", title: `Order Ready — Table ${tableNum}`,
        message: `Order ${orderNum} is ready to serve for Table ${tableNum}.`,
        metadata: { orderId: id, tableNumber: tableNum },
      }).catch(() => {});
    }

    if (newStatus === "SERVED") {
      const { prisma } = require("../../config/database");
      const active = await prisma.order.count({
        where: { tableId: order.tableId, status: { notIn: ["SERVED","CLOSED","CANCELLED"] }, id: { not: id }, deletedAt: null },
      });
      if (active === 0) {
        await tablesRepository.updateStatus(order.tableId, "FREE");
        await cache.del("all_tables");
        if (io) {
          io.of("/admin").to("admin").emit("table:status", { tableId: order.tableId, tableNumber: tableNum, status: "FREE" });
        }
      }
      notifyRoles(["Super Admin", "Manager", "Cashier"], {
        type: "ORDER_READY", title: `Order Served — Table ${tableNum}`,
        message: `Order ${orderNum} has been served. Please generate the bill.`,
        metadata: { orderId: id, tableNumber: tableNum, total: order.total },
      }).catch(() => {});
      addNotificationJob({ type: "ORDER_READY", orderId: id }).catch(() => {});
    }

    if (newStatus === "CANCELLED") {
      notifyRoles(["Super Admin", "Manager", "Kitchen Staff"], {
        type: "SYSTEM_ALERT", title: `Order Cancelled — Table ${tableNum}`,
        message: `Order ${orderNum} for Table ${tableNum} has been cancelled.`,
        metadata: { orderId: id, tableNumber: tableNum },
      }).catch(() => {});
    }

    logger.info(`Order ${order.orderNumber} → ${newStatus}`);
    return updated;
  }

  async cancel(id, userId) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    if (["SERVED","CLOSED","CANCELLED"].includes(order.status))
      throw new ConflictError("Cannot cancel a completed or already cancelled order");
    return this.updateStatus(id, "CANCELLED", userId, "Order cancelled");
  }

  async getTimeline(id) {
    const order = await ordersRepository.findById(id);
    if (!order) throw new NotFoundError("Order");
    return order.timeline || [];
  }

  /** Find order history by customer phone number */
  async getByPhone(phone) {
    if (!phone) throw new AppError("Phone number is required", 400, "PHONE_REQUIRED");
    // Normalize: strip +91 prefix for search flexibility
    const normalized = phone.replace(/^\+91/, "").replace(/\D/g, "");
    const withPrefix = `+91${normalized}`;
    return ordersRepository.findByPhone(withPrefix);
  }
}

module.exports = new OrdersService();
