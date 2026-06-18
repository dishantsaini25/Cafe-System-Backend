"use strict";

const { prisma }           = require("../../config/database");
const tablesRepository     = require("../tables/tables.repository");
const menuRepository       = require("../menu/menu.repository");
const ordersRepository     = require("./orders.repository");
const { generateOrderNumber, buildTimelineEntry } = require("../../utils/helpers");
const { NotFoundError, AppError } = require("../../utils/errors");
const { getSocketInstance }       = require("../../sockets");
const { cache }                   = require("../../config/redis");
const { notifyRoles }             = require("../../helpers/notificationCreator");
const { sendWhatsApp }            = require("../../helpers/smsService");
const { sendOrderConfirmationEmail, sendOrderReadyEmail } = require("../../helpers/mailer");
const logger                      = require("../../config/logger");

const FRONTEND_URL = process.env.FRONTEND_URL || "https://cafe-system-frontend.vercel.app";

class OrdersPublicService {

  async _getSystemUserId() {
    const cacheKey = "system_user_id";
    const cached   = await cache.get(cacheKey);
    if (cached) return cached;

    const admin = await prisma.user.findFirst({
      where: { status: "ACTIVE", deletedAt: null, role: { name: "Super Admin" } },
      select: { id: true },
    });

    const userId = admin?.id;
    if (!userId) {
      throw new AppError("System is not configured yet. Please contact the café staff.", 503, "SYSTEM_NOT_READY");
    }

    await cache.set(cacheKey, userId, 300);
    return userId;
  }

  /**
   * Send WhatsApp order confirmation with tracking link
   */
  async _sendWhatsAppConfirmation({ phone, customerName, orderNumber, tableNumber, total, estimatedTime, itemSummary }) {
    if (!phone) return;

    const trackingUrl = `${FRONTEND_URL}/track/${orderNumber}`;
    const message = [
      `🐱 *Beanstalk Cat Café, Jaipur*`,
      ``,
      `Hi *${customerName}*! Your order is confirmed ✅`,
      ``,
      `📋 *Order #${orderNumber}*`,
      `🪑 Table ${tableNumber}`,
      `🍽 ${itemSummary}`,
      `💰 Total: ₹${total}`,
      `⏱ Est. time: ~${estimatedTime} min`,
      ``,
      `📍 *Track your order live:*`,
      `${trackingUrl}`,
      ``,
      `Thank you for visiting! 🐾`,
    ].join("\n");

    await sendWhatsApp(phone, message).catch(err => {
      logger.warn(`[WhatsApp] Failed to send confirmation: ${err.message}`);
    });
  }

  /**
   * Send WhatsApp order ready notification
   */
  async _sendWhatsAppReady({ phone, customerName, orderNumber, tableNumber }) {
    if (!phone) return;

    const message = [
      `🐱 *Beanstalk Cat Café*`,
      ``,
      `Hey *${customerName}*! 🎉`,
      `Your order *#${orderNumber}* is ready!`,
      ``,
      `It's being brought to *Table ${tableNumber}* right now.`,
      `Enjoy your meal! 😺`,
    ].join("\n");

    await sendWhatsApp(phone, message).catch(err => {
      logger.warn(`[WhatsApp] Failed to send ready notification: ${err.message}`);
    });
  }

  /**
   * createPublicOrder
   * @param {object} data - { tableId, qrCodeId, customerName, customerPhone, memberCount, notes, items }
   */
  async createPublicOrder(data) {
    const { tableId, qrCodeId, sessionId, customerName, customerPhone, customerEmail, memberCount, notes, items } = data;

    /* 1. Validate QR */
    const table = await tablesRepository.findByQrCodeId(qrCodeId);
    if (!table)               throw new NotFoundError("Invalid QR code. Please scan the correct QR on your table.");
    if (table.id !== tableId) throw new AppError("QR code does not match the provided table.", 400, "QR_TABLE_MISMATCH");
    if (!table.isActive)      throw new AppError("This table is currently not in service.", 400, "TABLE_INACTIVE");

    /* 2. Validate sessionId — prevents external spoofing */
    if (!sessionId || table.sessionId !== sessionId) {
      throw new AppError(
        "Your session has expired or is invalid. Please rescan the QR code.",
        403,
        "INVALID_SESSION"
      );
    }

    /* 2. System user */
    const systemUserId = await this._getSystemUserId();

    /* 3. Validate items & totals */
    const itemData = [];
    let subtotal   = 0;

    for (const item of items) {
      const menuItem = await menuRepository.findItemById(item.menuItemId);
      if (!menuItem)           throw new NotFoundError("Item not found. Please refresh the menu.");
      if (!menuItem.isAvailable) throw new AppError(`"${menuItem.name}" is currently unavailable.`, 400, "ITEM_UNAVAILABLE");

      const itemSub = parseFloat(menuItem.price) * item.quantity;
      subtotal     += itemSub;
      itemData.push({ menuItemId:item.menuItemId, itemName:menuItem.name, itemPrice:menuItem.price, quantity:item.quantity, notes:item.notes||null, subtotal:itemSub });
    }

    /* 4. GST */
    const gstSetting = await prisma.settings.findUnique({ where: { key:"cafe.billing" } });
    const gstPct     = gstSetting?.value?.gstPercentage ?? 5;
    const tax        = parseFloat(((subtotal * gstPct) / 100).toFixed(2));
    const total      = parseFloat((subtotal + tax).toFixed(2));

    /* 5. Create order — store phone + memberCount in customerName field extended */
    const orderNumber    = generateOrderNumber();
    const timeline       = [buildTimelineEntry("PENDING", systemUserId, "Order placed via QR")];
    const estimatedTime  = Math.max(10, itemData.length * 4);

    const order = await ordersRepository.create(
      {
        orderNumber,
        tableId:      table.id,
        userId:       systemUserId,
        customerName: customerName || null,
        notes:        [
          notes || "",
          `Phone: ${customerPhone || "—"}`,
          `Email: ${customerEmail || "—"}`,
          `Members: ${memberCount || 1}`,
        ].filter(Boolean).join(" | "),
        subtotal, tax, total,
        status: "PENDING",
        timeline,
      },
      itemData
    );

    /* 6. Table OCCUPIED + set currentOrderId */
    await tablesRepository.updateStatus(table.id, "OCCUPIED");
    await prisma.table.update({ where: { id: table.id }, data: { currentOrderId: order.id } });
    await cache.del("all_tables");

    /* 7. Socket.io events */
    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("order:new", order);
      io.of("/admin").to("admin").emit("dashboard:update", { type:"new_order" });
      io.of("/admin").to("admin").emit("table:status", { tableId:table.id, tableNumber:table.number, status:"OCCUPIED" });
      io.of("/admin").to("kitchen").emit("kitchen:beep", { orderId:order.id, tableNumber:table.number });
      io.of("/kitchen").to("kitchen").emit("kitchen:beep", { orderId:order.id, tableNumber:table.number });
    }

    /* 8. Staff notifications */
    const itemSummary = itemData.map(i => `${i.quantity}x ${i.itemName}`).join(", ");
    notifyRoles(["Super Admin", "Manager", "Kitchen Staff"], {
      type:    "ORDER_NEW",
      title:   `New Order — Table ${table.number}`,
      message: `Order ${orderNumber} by ${customerName || "Guest"} (${memberCount||1} members) for Table ${table.number}: ${itemSummary}. Total: ₹${total}`,
      metadata: { orderId:order.id, orderNumber, tableNumber:table.number, total, customerName, customerPhone },
    }).catch(() => {});

    /* 9. WhatsApp confirmation to customer (fire-and-forget) */
    this._sendWhatsAppConfirmation({
      phone:         customerPhone,
      customerName:  customerName || "Guest",
      orderNumber,
      tableNumber:   table.number,
      total,
      estimatedTime,
      itemSummary,
    }).catch(() => {});

    /* 10. Email confirmation to customer (fire-and-forget) */
    if (customerEmail) {
      const menuUrl = `${FRONTEND_URL}/menu?table=${table.number}&qr=${qrCodeId}`;
      sendOrderConfirmationEmail({
        to:            customerEmail,
        customerName:  customerName || "Guest",
        orderNumber,
        tableNumber:   table.number,
        itemSummary,
        total,
        estimatedTime,
        trackingUrl:   `${FRONTEND_URL}/track/${orderNumber}`,
        menuUrl,
      }).catch(err => logger.warn(`[Email] Order confirmation failed: ${err.message}`));
    }

    logger.info(`[PUBLIC] Order created: ${orderNumber} for Table ${table.number} by ${customerName}`);

    return {
      orderId:       order.id,
      orderNumber:   order.orderNumber,
      tableNumber:   table.number,
      customerName:  customerName || "Guest",
      customerPhone: customerPhone || null,
      customerEmail: customerEmail || null,
      status:        order.status,
      subtotal:      order.subtotal,
      tax:           order.tax,
      total:         order.total,
      itemCount:     itemData.length,
      estimatedTime,
      trackingUrl:   `${FRONTEND_URL}/track/${orderNumber}`,
    };
  }

  /**
   * getPublicOrderStatus — full detail for tracking page
   */
  async getPublicOrderStatus(orderNumber) {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        table:      { select: { id:true, number:true, area:true } },
        orderItems: {
          include: { menuItem: { select: { id:true, name:true, imageUrl:true } } },
        },
      },
    });

    if (!order) throw new NotFoundError("Order not found.");

    /* Parse phone + email + memberCount from notes field */
    let customerPhone = null;
    let customerEmail = null;
    let memberCount   = 1;
    const noteParts   = (order.notes || "").split(" | ");
    for (const part of noteParts) {
      if (part.startsWith("Phone: "))   customerPhone = part.replace("Phone: ", "").trim();
      if (part.startsWith("Email: "))   customerEmail = part.replace("Email: ", "").trim();
      if (part.startsWith("Members: ")) memberCount   = parseInt(part.replace("Members: ", "")) || 1;
    }
    if (customerPhone === "—") customerPhone = null;
    if (customerEmail === "—") customerEmail = null;

    const STATUS_STEPS = ["PENDING","CONFIRMED","IN_KITCHEN","READY","SERVED"];
    const currentStep  = STATUS_STEPS.indexOf(order.status);

    return {
      orderNumber:   order.orderNumber,
      status:        order.status,
      tableNumber:   order.table?.number,
      customerName:  order.customerName,
      customerPhone,
      customerEmail,
      memberCount,
      subtotal:      order.subtotal,
      tax:           order.tax,
      total:         order.total,
      createdAt:     order.createdAt,
      updatedAt:     order.updatedAt,
      items: order.orderItems.map(oi => ({
        name:     oi.itemName || oi.menuItem?.name,
        quantity: oi.quantity,
        price:    oi.itemPrice,
        subtotal: oi.subtotal,
        image:    oi.menuItem?.imageUrl || null,
        notes:    oi.notes,
      })),
      statusSteps: STATUS_STEPS.map((s, i) => ({
        step:      s,
        label:     STATUS_LABELS[s],
        emoji:     STATUS_EMOJI[s],
        done:      i <= currentStep,
        current:   i === currentStep,
      })),
    };
  }

  /**
   * Notify customer on order ready via WhatsApp
   * Called from orders.service.js when status → READY
   */
  async notifyCustomerReady(orderNumber) {
    try {
      const order = await prisma.order.findUnique({ where: { orderNumber }, include: { table: true } });
      if (!order) return;

      const noteParts = (order.notes || "").split(" | ");
      let phone = null;
      let email = null;
      for (const part of noteParts) {
        if (part.startsWith("Phone: ")) phone = part.replace("Phone: ", "").trim();
        if (part.startsWith("Email: ")) email = part.replace("Email: ", "").trim();
      }
      if (phone === "—") phone = null;
      if (email === "—") email = null;

      const name       = order.customerName || "Guest";
      const tableNum   = order.table?.number;

      await this._sendWhatsAppReady({ phone, customerName: name, orderNumber, tableNumber: tableNum });

      if (email) {
        sendOrderReadyEmail({ to: email, customerName: name, orderNumber, tableNumber: tableNum })
          .catch(err => logger.warn(`[Email] Ready notification failed: ${err.message}`));
      }
    } catch (err) {
      logger.warn(`[notifyCustomerReady] failed: ${err.message}`);
    }
  }

  /**
   * Get order history by customer email — no auth, public
   * Searches orders where notes contains "Email: xxx"
   */
  async getOrdersByEmail(email) {
    if (!email) throw new AppError("Email is required", 400, "EMAIL_REQUIRED");

    const orders = await prisma.order.findMany({
      where: {
        deletedAt: null,
        notes: { contains: `Email: ${email}`, mode: "insensitive" },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        table:      { select: { id: true, number: true, area: true } },
        orderItems: { select: { itemName: true, quantity: true, itemPrice: true, subtotal: true } },
        bill:       { select: { id: true, billNumber: true, total: true, paymentMode: true, paidAt: true } },
      },
    });

    return orders.map(o => ({
      orderId:      o.id,
      orderNumber:  o.orderNumber,
      status:       o.status,
      tableNumber:  o.table?.number,
      customerName: o.customerName,
      total:        o.total,
      createdAt:    o.createdAt,
      trackingUrl:  `${FRONTEND_URL}/track/${o.orderNumber}`,
      items:        o.orderItems.map(i => ({
        name:     i.itemName,
        quantity: i.quantity,
        subtotal: i.subtotal,
      })),
      bill: o.bill ? {
        billNumber:  o.bill.billNumber,
        total:       o.bill.total,
        paymentMode: o.bill.paymentMode,
        paidAt:      o.bill.paidAt,
      } : null,
    }));
  }
}

/* Status display helpers */
const STATUS_LABELS = {
  PENDING:    "Order Received",
  CONFIRMED:  "Order Confirmed",
  IN_KITCHEN: "Being Prepared",
  READY:      "Ready to Serve",
  SERVED:     "Served",
  CANCELLED:  "Cancelled",
};
const STATUS_EMOJI = {
  PENDING:    "📋",
  CONFIRMED:  "✅",
  IN_KITCHEN: "👨‍🍳",
  READY:      "🔔",
  SERVED:     "😺",
  CANCELLED:  "❌",
};

module.exports = new OrdersPublicService();
