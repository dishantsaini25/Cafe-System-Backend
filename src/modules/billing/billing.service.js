"use strict";

const billingRepository = require("./billing.repository");
const ordersRepository = require("../orders/orders.repository");
const invoicesService = require("../invoices/invoices.service");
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
    const gstSetting = await prisma.settings.findUnique({ where: { key: "billing.gstPercentage" } });
    const gstPct = gstSetting ? parseFloat(gstSetting.value) : 5;

    const subtotal = parseFloat(order.subtotal);
    const discount = data.discount ? (subtotal * data.discount) / 100 : 0;
    const discountedSubtotal = subtotal - discount;
    const gst = calculateGST(discountedSubtotal, gstPct);
    const serviceCharge = data.serviceCharge || 0;
    const total = parseFloat((discountedSubtotal + gst.totalTax + serviceCharge).toFixed(2));

    const bill = await billingRepository.create({
      billNumber: generateBillNumber(),
      orderId: data.orderId,
      tableId: order.tableId,
      subtotal: discountedSubtotal,
      tax: gst.totalTax,
      cgst: gst.cgst,
      sgst: gst.sgst,
      discount,
      serviceCharge,
      total,
      paymentMode: data.paymentMode,
      isPaid: true,
      paidAt: new Date(),
      processedById: userId,
    });

    // Mark order as CLOSED
    await ordersRepository.updateStatus(data.orderId, "CLOSED");

    // Auto-generate invoice
    invoicesService.createFromBill(bill.id).catch((err) =>
      logger.error("Auto invoice generation failed:", err.message)
    );

    // Real-time event
    const io = getSocketInstance();
    if (io) {
      io.to("admin").emit("billing:created", bill);
      io.to("admin").emit("dashboard:update", { type: "new_bill" });
    }

    // Notification job
    addNotificationJob({ type: "INVOICE_GENERATED", billId: bill.id }).catch(() => {});

    logger.info(`Bill created: ${bill.billNumber}`);
    return bill;
  }
}

module.exports = new BillingService();
