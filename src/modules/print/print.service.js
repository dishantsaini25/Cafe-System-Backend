"use strict";

const { prisma } = require("../../config/database");
const { NotFoundError } = require("../../utils/errors");
const logger = require("../../config/logger");

class PrintService {
  async getQueue(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    const where = query.status
      ? { status: query.status.toUpperCase() }
      : { status: { in: ["PENDING", "FAILED"] } };

    const [jobs, total] = await Promise.all([
      prisma.printJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.printJob.count({ where }),
    ]);

    return { jobs, pagination: { page, limit, total } };
  }

  async addJob(data) {
    const job = await prisma.printJob.create({
      data: {
        type:          data.type,          // KOT | BILL | INVOICE
        referenceId:   data.referenceId,
        referenceType: data.referenceType,
        copies:        data.copies || 1,
        orderId:       data.orderId   || null,
        billId:        data.billId    || null,
        invoiceId:     data.invoiceId || null,
      },
    });
    logger.info(`Print job added: ${job.type} → ${job.referenceId}`);
    return job;
  }

  async executeJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");

    try {
      await prisma.printJob.update({ where: { id }, data: { status: "PRINTING" } });
      // In production: send to thermal printer driver / ESC/POS socket
      // Here we mark as DONE immediately (printer integration is hardware-specific)
      await prisma.printJob.update({ where: { id }, data: { status: "DONE" } });
      logger.info(`Print job executed: ${id}`);
      return { id, status: "DONE" };
    } catch (err) {
      await prisma.printJob.update({ where: { id }, data: { status: "FAILED" } });
      logger.error(`Print job failed: ${id}`, err.message);
      throw err;
    }
  }

  async cancelJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    if (["DONE", "PRINTING"].includes(job.status)) {
      throw new Error("Cannot cancel a job that is already done or printing");
    }
    return prisma.printJob.update({ where: { id }, data: { status: "CANCELLED" } });
  }
}

module.exports = new PrintService();
