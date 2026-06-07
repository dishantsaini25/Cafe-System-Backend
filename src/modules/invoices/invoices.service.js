"use strict";

const { prisma } = require("../../config/database");
const { generateInvoiceNumber, getDateFilter } = require("../../utils/helpers");
const { NotFoundError } = require("../../utils/errors");
const { generateInvoicePDF } = require("../../helpers/pdfGenerator");
const { sendInvoiceEmail } = require("../../helpers/mailer");
const { getSocketInstance } = require("../../sockets");
const logger = require("../../config/logger");

class InvoicesService {
  async getAll(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip = (page - 1) * limit;
    const where = { ...(getDateFilter(query.filter) && { createdAt: getDateFilter(query.filter) }) };

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          bill: {
            include: {
              // ← include orderItems so invoice preview has line items
              order: {
                include: {
                  orderItems: true,
                },
              },
              table: { select: { number: true } },
              processedBy: { select: { name: true } },
            },
          },
        },
      }),
      prisma.invoice.count({ where }),
    ]);

    return { invoices, pagination: { page, limit, total } };
  }

  async getById(id) {
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        bill: {
          include: {
            order: { include: { orderItems: true } },
            table: { select: { number: true } },
            processedBy: { select: { name: true } },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundError("Invoice");
    return invoice;
  }

  async createFromBill(billId) {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
      include: {
        order: { include: { orderItems: true } },
        table: { select: { number: true } },
      },
    });
    if (!bill) throw new NotFoundError("Bill");

    const existing = await prisma.invoice.findUnique({ where: { billId } });
    if (existing) return existing;

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: generateInvoiceNumber(),
        billId,
        orderId: bill.orderId,
        subtotal: bill.subtotal,
        cgst: bill.cgst,
        sgst: bill.sgst,
        totalTax: bill.tax,
        total: bill.total,
      },
    });

    const io = getSocketInstance();
    if (io) {
      io.to("admin").emit("invoice:generated", { invoiceId: invoice.id, billId });
    }

    logger.info(`Invoice generated: ${invoice.invoiceNumber}`);
    return invoice;
  }

  async generatePdf(id, res) {
    const invoice = await this.getById(id);
    const cafeSetting = await prisma.settings.findUnique({ where: { key: "cafe.general" } });
    const cafeInfo = cafeSetting?.value || {};
    return generateInvoicePDF(invoice, cafeInfo, res);
  }

  async emailInvoice(id, toEmail) {
    const invoice = await this.getById(id);
    const cafeSetting = await prisma.settings.findUnique({ where: { key: "cafe.general" } });
    const cafeInfo = cafeSetting?.value || {};

    const pdfBuffer = await generateInvoicePDF(invoice, cafeInfo);
    await sendInvoiceEmail(toEmail, invoice, pdfBuffer);

    await prisma.invoice.update({ where: { id }, data: { emailSentAt: new Date() } });
    return { sent: true };
  }
}

module.exports = new InvoicesService();
