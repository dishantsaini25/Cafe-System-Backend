"use strict";

const billingRepository = require("./billing.repository");
const ordersRepository = require("../orders/orders.repository");
const invoicesService = require("../invoices/invoices.service");
const loyaltyService = require("../loyalty/loyalty.service");
const { generateBillNumber, calculateGST, getDateFilter } = require("../../utils/helpers");
const { NotFoundError, ConflictError, AppError } = require("../../utils/errors");
const { getSocketInstance } = require("../../sockets");
const { prisma } = require("../../config/database");
const { addNotificationJob } = require("../../jobs/notification.job");
const logger = require("../../config/logger");

class BillingService {
  async getAll(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip = (page - 1) * limit;
    const { bills, total } = await billingRepository.findAll({
      skip,
      take: limit,
      dateFilter: getDateFilter(query.filter),
    });
    return { bills, pagination: { page, limit, total } };
  }

  async getById(id) {
    const bill = await billingRepository.findById(id);
    if (!bill) throw new NotFoundError("Bill");
    return bill;
  }

  async create(data, userId) {
    const order = await ordersRepository.findById(data.orderId);
    if (!order) throw new NotFoundError("Order");
    if (order.status !== "SERVED") {
      throw new AppError("Order must be SERVED before generating a bill", 400, "ORDER_NOT_SERVED");
    }

    // Prevent duplicate bills
    const existing = await billingRepository.findByOrderId(data.orderId);
    if (existing) throw new ConflictError("Bill already generated for this order");

    // Get billing settings
    const gstSetting = await prisma.settings.findUnique({ where: { key: "cafe.billing" } });
    const gstPct = gstSetting?.value?.gstPercentage ?? 5;

    // Add-on items subtotal (cigarettes, water, etc.)
    const addOnItems  = data.addOnItems || [];
    const addOnTotal  = addOnItems.reduce((s, i) => s + (i.price * (i.quantity || 1)), 0);

    const subtotal   = parseFloat(order.subtotal) + addOnTotal;
    const discount   = data.discount ? (subtotal * data.discount) / 100 : 0;
    const discountedSubtotal = subtotal - discount;
    const gst        = calculateGST(discountedSubtotal, gstPct);
    const serviceCharge = data.serviceCharge || 0;
    const total      = parseFloat((discountedSubtotal + gst.totalTax + serviceCharge).toFixed(2));

    // Extract customer phone from order notes (stored by public ordering flow)
    let customerPhone = null;
    const noteParts = (order.notes || "").split(" | ");
    for (const part of noteParts) {
      if (part.startsWith("Phone: ")) customerPhone = part.replace("Phone: ", "").trim();
    }

    const bill = await billingRepository.create({
      billNumber:     generateBillNumber(),
      orderId:        data.orderId,
      tableId:        order.tableId,
      subtotal:       discountedSubtotal,
      tax:            gst.totalTax,
      cgst:           gst.cgst,
      sgst:           gst.sgst,
      discount,
      serviceCharge,
      total,
      paymentMode:    data.paymentMode,
      isPaid:         true,
      paidAt:         new Date(),
      processedById:  userId,
    });

    // Mark order as CLOSED
    await ordersRepository.updateStatus(data.orderId, "CLOSED");

    // Mark table as BILL_PENDING → triggers heatmap red state
    await prisma.table.update({
      where: { id: order.tableId },
      data:  { status: "BILL_PENDING" },
    });

    // Auto-generate invoice
    invoicesService.createFromBill(bill.id).catch((err) =>
      logger.error("Auto invoice generation failed:", err.message)
    );

    // Real-time event — update heatmap
    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("billing:created", bill);
      io.of("/admin").to("admin").emit("dashboard:update", { type: "new_bill" });
      io.of("/admin").to("admin").emit("table:status", {
        tableId: order.tableId, status: "BILL_PENDING",
      });
    }

    // Notification job
    addNotificationJob({ type: "INVOICE_GENERATED", billId: bill.id }).catch(() => {});

    // Auto-print Bill if setting is enabled
    this.autoPrintBill(bill).catch((err) =>
      logger.error("Auto Bill print failed:", err.message)
    );

    // Award loyalty stamp (fire-and-forget)
    if (customerPhone && customerPhone !== "—") {
      loyaltyService.processOrder(customerPhone, order.customerName, total)
        .then(result => {
          if (result?.earnedStamp) {
            logger.info(`[Loyalty] Stamp awarded to ${customerPhone} — total stamps: ${result.card.stampsCount}`);
          }
        })
        .catch(err => logger.warn(`[Loyalty] stamp processing failed: ${err.message}`));
    }

    logger.info(`Bill created: ${bill.billNumber} for ${order.customerName || "Guest"}`);
    return bill;
  }

  async autoPrintBill(bill) {
    try {
      const printService = require("../print/print.service");
      const settings = await printService.getPrinterSettings();
      if (settings && settings.autoPrintBill) {
        await printService.addJob({
          type: "BILL",
          referenceId: bill.billNumber,
          referenceType: "BILL",
          copies: settings.defaultCopies || 1,
          billId: bill.id,
        });
      }
    } catch (err) {
      logger.error("autoPrintBill error:", err.message);
    }
  }
}

module.exports = new BillingService();
