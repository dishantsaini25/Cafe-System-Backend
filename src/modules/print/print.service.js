"use strict";

const { prisma }  = require("../../config/database");
const { NotFoundError, AppError } = require("../../utils/errors");
const { cache }   = require("../../config/redis");
const logger      = require("../../config/logger");

const PRINTER_SETTINGS_KEY = "cafe.printer";

class PrintService {
  // ── Queue ──────────────────────────────────────────────────────────────────

  async getQueue(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    // Default: show PENDING + FAILED (active jobs)
    // ?status=all  → show everything
    // ?status=done → show completed
    let where = {};
    if (!query.status || query.status === "active") {
      where = { status: { in: ["PENDING", "FAILED"] } };
    } else if (query.status !== "all") {
      where = { status: query.status.toUpperCase() };
    }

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

  async getJobById(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    return job;
  }

  async addJob(data) {
    const job = await prisma.printJob.create({
      data: {
        type:          data.type,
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

    if (job.status === "DONE") {
      throw new AppError("Job already completed", 400, "JOB_ALREADY_DONE");
    }
    if (job.status === "CANCELLED") {
      throw new AppError("Job has been cancelled", 400, "JOB_CANCELLED");
    }

    try {
      await prisma.printJob.update({ where: { id }, data: { status: "PRINTING" } });

      // ── ESC/POS / thermal printer integration point ─────────────────────────
      // In production: connect to printer via TCP/IP and send ESC/POS commands.
      // For now we simulate success after a short delay.
      await new Promise((r) => setTimeout(r, 500));

      await prisma.printJob.update({ where: { id }, data: { status: "DONE" } });
      logger.info(`Print job executed: ${id} [${job.type}]`);
      return await prisma.printJob.findUnique({ where: { id } });
    } catch (err) {
      await prisma.printJob.update({ where: { id }, data: { status: "FAILED" } });
      logger.error(`Print job failed: ${id}`, err.message);
      throw err;
    }
  }

  async retryJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    if (job.status !== "FAILED") {
      throw new AppError("Only FAILED jobs can be retried", 400, "INVALID_RETRY");
    }
    // Reset to PENDING and re-execute
    await prisma.printJob.update({ where: { id }, data: { status: "PENDING" } });
    return this.executeJob(id);
  }

  async cancelJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");

    if (["DONE", "PRINTING"].includes(job.status)) {
      throw new AppError("Cannot cancel a job that is already done or printing", 400, "CANNOT_CANCEL");
    }
    const updated = await prisma.printJob.update({ where: { id }, data: { status: "CANCELLED" } });
    logger.info(`Print job cancelled: ${id}`);
    return updated;
  }

  async clearCompleted() {
    const result = await prisma.printJob.deleteMany({
      where: { status: { in: ["DONE", "CANCELLED"] } },
    });
    logger.info(`Cleared ${result.count} completed/cancelled print jobs`);
    return { cleared: result.count };
  }

  // ── Printer Settings ────────────────────────────────────────────────────────

  async getPrinterSettings() {
    const cached = await cache.get(PRINTER_SETTINGS_KEY);
    if (cached) return cached;

    const setting = await prisma.settings.findUnique({ where: { key: PRINTER_SETTINGS_KEY } });
    const value   = setting?.value || {
      printerIp:     "192.168.1.100",
      printerName:   "Thermal Printer",
      defaultCopies: 1,
      autoPrintKOT:  true,
      autoPrintBill: false,
      paperWidth:    "80mm",
    };
    await cache.set(PRINTER_SETTINGS_KEY, value, 300);
    return value;
  }

  async updatePrinterSettings(data, userId) {
    const value = {
      printerIp:     data.printerIp     ?? "192.168.1.100",
      printerName:   data.printerName   ?? "Thermal Printer",
      defaultCopies: parseInt(data.defaultCopies) || 1,
      autoPrintKOT:  data.autoPrintKOT  ?? true,
      autoPrintBill: data.autoPrintBill ?? false,
      paperWidth:    data.paperWidth    ?? "80mm",
    };

    await prisma.settings.upsert({
      where:  { key: PRINTER_SETTINGS_KEY },
      update: { value, updatedById: userId },
      create: { key: PRINTER_SETTINGS_KEY, value, category: "cafe", updatedById: userId },
    });

    await cache.del(PRINTER_SETTINGS_KEY);
    logger.info(`Printer settings updated by ${userId}`);
    return value;
  }

  // ── Stats ───────────────────────────────────────────────────────────────────

  async getStats() {
    const [pending, done, failed, total] = await Promise.all([
      prisma.printJob.count({ where: { status: "PENDING" } }),
      prisma.printJob.count({ where: { status: "DONE" } }),
      prisma.printJob.count({ where: { status: "FAILED" } }),
      prisma.printJob.count(),
    ]);
    return { pending, done, failed, total };
  }
}

module.exports = new PrintService();
