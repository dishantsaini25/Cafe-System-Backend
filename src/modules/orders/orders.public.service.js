"use strict";

/**
 * orders.public.service.js
 * Business logic for customer-facing (QR) order placement.
 *
 * Key differences from the admin orders service:
 *  - Validates the qrCodeId against the table record before accepting the order.
 *  - Uses a system/guest userId resolved from the DB (no JWT user context).
 *  - Emits the same Socket.io events so kitchen & admin panels update in real time.
 */

const { prisma }           = require("../../config/database");
const tablesRepository     = require("../tables/tables.repository");
const menuRepository       = require("../menu/menu.repository");
const ordersRepository     = require("./orders.repository");
const { generateOrderNumber, buildTimelineEntry } = require("../../utils/helpers");
const { NotFoundError, AppError } = require("../../utils/errors");
const { getSocketInstance }       = require("../../sockets");
const { cache }                   = require("../../config/redis");
const { notifyRoles }             = require("../../helpers/notificationCreator");
const logger                      = require("../../config/logger");

class OrdersPublicService {
  /**
   * Resolve a "system" user id for orders placed via QR (no logged-in user).
   * Uses the first Super Admin found, falling back to any active user.
   * Cached for 5 min so we don't hit the DB on every order.
   */
  async _getSystemUserId() {
    const cacheKey = "system_user_id";
    const cached   = await cache.get(cacheKey);
    if (cached) return cached;

    // Prefer a user with role name "Super Admin"
    const admin = await prisma.user.findFirst({
      where: { status: "ACTIVE", deletedAt: null, role: { name: "Super Admin" } },
      select: { id: true },
    });

    const userId = admin?.id;
    if (!userId) {
      throw new AppError(
        "System is not configured yet. Please contact the café staff.",
        503,
        "SYSTEM_NOT_READY"
      );
    }

    await cache.set(cacheKey, userId, 300); // cache 5 min
    return userId;
  }

  /**
   * createPublicOrder
   * @param {object} data - { tableId, qrCodeId, customerName, notes, items }
   */
  async createPublicOrder(data) {
    const { tableId, qrCodeId, customerName, notes, items } = data;

    /* ── 1. Validate QR code against table ─────────────────────────────── */
    const table = await tablesRepository.findByQrCodeId(qrCodeId);

    if (!table) {
      throw new NotFoundError("Invalid QR code. Please scan the correct QR on your table.");
    }

    if (table.id !== tableId) {
      throw new AppError(
        "QR code does not match the provided table. Please rescan.",
        400,
        "QR_TABLE_MISMATCH"
      );
    }

    if (!table.isActive) {
      throw new AppError(
        "This table is currently not in service.",
        400,
        "TABLE_INACTIVE"
      );
    }

    /* ── 2. Resolve system user ─────────────────────────────────────────── */
    const systemUserId = await this._getSystemUserId();

    /* ── 3. Validate menu items & compute totals ────────────────────────── */
    const itemData = [];
    let subtotal   = 0;

    for (const item of items) {
      const menuItem = await menuRepository.findItemById(item.menuItemId);

      if (!menuItem) {
        throw new NotFoundError(`Item not found. Please refresh the menu.`);
      }
      if (!menuItem.isAvailable) {
        throw new AppError(
          `"${menuItem.name}" is currently unavailable. Please remove it from your cart.`,
          400,
          "ITEM_UNAVAILABLE"
        );
      }

      const itemSub = parseFloat(menuItem.price) * item.quantity;
      subtotal     += itemSub;

      itemData.push({
        menuItemId: item.menuItemId,
        itemName:   menuItem.name,
        itemPrice:  menuItem.price,
        quantity:   item.quantity,
        notes:      item.notes || null,
        subtotal:   itemSub,
      });
    }

    /* ── 4. Fetch GST setting ───────────────────────────────────────────── */
    const gstSetting = await prisma.settings.findUnique({
      where: { key: "cafe.billing" },
    });
    const gstPct = gstSetting?.value?.gstPercentage ?? 5;
    const tax    = parseFloat(((subtotal * gstPct) / 100).toFixed(2));
    const total  = parseFloat((subtotal + tax).toFixed(2));

    /* ── 5. Create order ────────────────────────────────────────────────── */
    const orderNumber = generateOrderNumber();
    const timeline    = [buildTimelineEntry("PENDING", systemUserId, "Order placed via QR")];

    const order = await ordersRepository.create(
      {
        orderNumber,
        tableId:      table.id,
        userId:       systemUserId,
        customerName: customerName || null,
        notes:        notes        || null,
        subtotal,
        tax,
        total,
        status:   "PENDING",
        timeline,
      },
      itemData
    );

    /* ── 6. Mark table OCCUPIED ─────────────────────────────────────────── */
    await tablesRepository.updateStatus(table.id, "OCCUPIED");
    await cache.del("all_tables");

    /* ── 7. Real-time Socket.io events ──────────────────────────────────── */
    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("order:new", order);
      io.of("/admin").to("admin").emit("dashboard:update", { type: "new_order" });
      io.of("/admin").to("admin").emit("table:status", {
        tableId:     table.id,
        tableNumber: table.number,
        status:      "OCCUPIED",
      });
      io.of("/admin").to("kitchen").emit("kitchen:beep", {
        orderId:     order.id,
        tableNumber: table.number,
      });
      io.of("/kitchen").to("kitchen").emit("kitchen:beep", {
        orderId:     order.id,
        tableNumber: table.number,
      });
    }

    /* ── 8. Push notifications to staff ─────────────────────────────────── */
    const itemSummary = itemData
      .map((i) => `${i.quantity}x ${i.itemName}`)
      .join(", ");

    notifyRoles(["Super Admin", "Manager", "Kitchen Staff"], {
      type:    "ORDER_NEW",
      title:   `New Order — Table ${table.number}`,
      message: `Order ${orderNumber} placed for Table ${table.number}: ${itemSummary}. Total: ₹${total}`,
      metadata: { orderId: order.id, orderNumber, tableNumber: table.number, total },
    }).catch(() => {});

    logger.info(`[PUBLIC] Order created: ${orderNumber} for Table ${table.number}`);

    /* ── 9. Return minimal response to customer ──────────────────────────── */
    return {
      orderId:      order.id,
      orderNumber:  order.orderNumber,
      tableNumber:  table.number,
      status:       order.status,
      subtotal:     order.subtotal,
      tax:          order.tax,
      total:        order.total,
      itemCount:    itemData.length,
      estimatedTime: itemData.length * 4, // rough estimate: 4 min per item type
    };
  }

  /**
   * getPublicOrderStatus — customer polls without auth
   */
  async getPublicOrderStatus(orderNumber) {
    const order = await ordersRepository.findByOrderNumber(orderNumber);
    if (!order) throw new NotFoundError("Order not found.");

    return {
      orderNumber:  order.orderNumber,
      status:       order.status,
      tableNumber:  order.table?.number,
      updatedAt:    order.updatedAt,
    };
  }
}

module.exports = new OrdersPublicService();
