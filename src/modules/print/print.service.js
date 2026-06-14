"use strict";

/**
 * print.service.js  —  Production Thermal Printer Integration
 *
 * Transport : Raw TCP/IP socket (Node built-in `net` module)
 *             → No external ESC/POS library needed.
 *             → Works with any ESC/POS compatible network printer
 *               (Epson, Star, Generic 80mm thermal printers).
 *
 * Protocol  : ESC/POS byte sequences built manually.
 *
 * Flow      : PENDING → PRINTING → open TCP → send bytes → close TCP → DONE
 *                                                          ↓ on error
 *                                                        FAILED
 *
 * Concurrency: Per-printer execution lock (Map) prevents two jobs
 *              from hammering the same printer simultaneously.
 */

const net    = require("net");
const { prisma }  = require("../../config/database");
const { NotFoundError, AppError } = require("../../utils/errors");
const { cache }   = require("../../config/redis");
const logger      = require("../../config/logger");

const PRINTER_SETTINGS_KEY = "cafe.printer";
const TCP_TIMEOUT_MS       = 8000;   // 8s connect + send timeout
const PRINT_PORT           = 9100;   // Standard RAW / ESC/POS port

/* Per-printer mutex: printerIp → Promise<void> */
const printerLocks = new Map();

/* ════════════════════════════════════════════════════════════════════════════
   ESC/POS BYTE BUILDER
   ════════════════════════════════════════════════════════════════════════════ */
const ESC = 0x1b;
const GS  = 0x1d;
const LF  = 0x0a;

const ESC_POS = {
  INIT:          Buffer.from([ESC, 0x40]),
  ALIGN_LEFT:    Buffer.from([ESC, 0x61, 0x00]),
  ALIGN_CENTER:  Buffer.from([ESC, 0x61, 0x01]),
  ALIGN_RIGHT:   Buffer.from([ESC, 0x61, 0x02]),
  BOLD_ON:       Buffer.from([ESC, 0x45, 0x01]),
  BOLD_OFF:      Buffer.from([ESC, 0x45, 0x00]),
  DOUBLE_HEIGHT: Buffer.from([ESC, 0x21, 0x10]),
  NORMAL_SIZE:   Buffer.from([ESC, 0x21, 0x00]),
  FEED_1:        Buffer.from([LF]),
  FEED_3:        Buffer.from([LF, LF, LF]),
  CUT:           Buffer.from([GS, 0x56, 0x41, 0x03]),  // partial cut + feed 3
};

/** Encode a UTF-8 string to a Buffer (printer must support UTF-8 or Latin-1) */
const txt = (str) => Buffer.from(str, "utf8");

/** Pad / truncate a string to exactly `len` chars */
const pad  = (s, len) => String(s ?? "").padEnd(len).slice(0, len);
const lpad = (s, len) => String(s ?? "").padStart(len).slice(-len);

/**
 * Build one receipt line:
 *   | leftText          rightText |
 *   total width = charWidth (58mm→32, 80mm→48)
 */
const line = (left, right, charWidth) => {
  const rightStr = String(right ?? "");
  const leftStr  = String(left ?? "").slice(0, charWidth - rightStr.length - 1);
  return txt(leftStr.padEnd(charWidth - rightStr.length) + rightStr + "\n");
};

const divider = (charWidth) => txt("─".repeat(charWidth) + "\n");

/* ════════════════════════════════════════════════════════════════════════════
   RECEIPT FORMATTERS
   ════════════════════════════════════════════════════════════════════════════ */

function buildKOT(order, charWidth) {
  const time = new Date(order.createdAt).toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit" });
  const date = new Date(order.createdAt).toLocaleDateString("en-IN");

  return Buffer.concat([
    ESC_POS.INIT,
    ESC_POS.ALIGN_CENTER,
    ESC_POS.BOLD_ON, ESC_POS.DOUBLE_HEIGHT,
    txt("BEANSTALK CAFE\n"),
    ESC_POS.NORMAL_SIZE,
    txt("KOT - Kitchen Order Ticket\n"),
    ESC_POS.BOLD_OFF,
    ESC_POS.FEED_1,
    ESC_POS.ALIGN_LEFT,
    txt(`Order : ${order.orderNumber || order.id?.slice(-8).toUpperCase()}\n`),
    txt(`Table : ${order.table?.number ?? "—"}\n`),
    txt(`Time  : ${date} ${time}\n`),
    divider(charWidth),
    ESC_POS.BOLD_ON,
    txt(`${"QTY".padEnd(5)} ITEM\n`),
    ESC_POS.BOLD_OFF,
    divider(charWidth),
    ...( order.orderItems || []).map(item =>
      txt(`${String(item.quantity).padEnd(5)} ${item.itemName || item.menuItem?.name || "Item"}\n`)
    ),
    divider(charWidth),
    ...(order.notes ? [txt(`Note: ${order.notes}\n`), ESC_POS.FEED_1] : []),
    ESC_POS.FEED_3,
    ESC_POS.CUT,
  ]);
}

function buildBill(bill, charWidth) {
  const order = bill.order || {};
  const time  = new Date(bill.paidAt || bill.createdAt).toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit" });
  const date  = new Date(bill.paidAt || bill.createdAt).toLocaleDateString("en-IN");

  return Buffer.concat([
    ESC_POS.INIT,
    ESC_POS.ALIGN_CENTER,
    ESC_POS.BOLD_ON, ESC_POS.DOUBLE_HEIGHT,
    txt("BEANSTALK CAFE\n"),
    ESC_POS.NORMAL_SIZE,
    txt("Gandhi Path, Jaipur\n"),
    txt("+91 8058824521\n"),
    ESC_POS.BOLD_OFF,
    ESC_POS.FEED_1,
    ESC_POS.ALIGN_LEFT,
    txt(`Bill No : ${bill.billNumber}\n`),
    txt(`Date    : ${date} ${time}\n`),
    txt(`Table   : ${bill.table?.number ?? order.table?.number ?? "—"}\n`),
    ...(order.customerName ? [txt(`Guest   : ${order.customerName}\n`)] : []),
    txt(`Cashier : ${bill.processedBy?.name || "Staff"}\n`),
    divider(charWidth),
    ESC_POS.BOLD_ON,
    line("ITEM", "  QTY    AMT", charWidth),
    ESC_POS.BOLD_OFF,
    divider(charWidth),
    ...( order.orderItems || []).map(item => {
      const itemName  = (item.itemName || item.menuItem?.name || "Item").slice(0, charWidth - 12);
      const qty       = String(item.quantity);
      const amt       = `₹${parseFloat(item.subtotal || 0).toFixed(0)}`;
      return txt(`${itemName.padEnd(charWidth - qty.length - amt.length - 2)} ${qty} ${amt}\n`);
    }),
    divider(charWidth),
    line("Subtotal",  `₹${parseFloat(bill.subtotal || 0).toFixed(2)}`, charWidth),
    ...(parseFloat(bill.discount || 0) > 0
      ? [line("Discount", `-₹${parseFloat(bill.discount).toFixed(2)}`, charWidth)]
      : []),
    line("CGST (2.5%)", `₹${parseFloat(bill.cgst || 0).toFixed(2)}`, charWidth),
    line("SGST (2.5%)", `₹${parseFloat(bill.sgst || 0).toFixed(2)}`, charWidth),
    ...(parseFloat(bill.serviceCharge || 0) > 0
      ? [line("Service Charge", `₹${parseFloat(bill.serviceCharge).toFixed(2)}`, charWidth)]
      : []),
    divider(charWidth),
    ESC_POS.BOLD_ON,
    line("TOTAL", `₹${parseFloat(bill.total || 0).toFixed(2)}`, charWidth),
    ESC_POS.BOLD_OFF,
    txt(`Payment : ${bill.paymentMode || "CASH"}\n`),
    divider(charWidth),
    ESC_POS.ALIGN_CENTER,
    txt("Thank you for visiting!\n"),
    txt("Please come again 🐱\n"),
    ESC_POS.FEED_3,
    ESC_POS.CUT,
  ]);
}

function buildInvoice(invoice, charWidth) {
  const bill  = invoice.bill  || {};
  const order = bill.order    || {};
  const date  = new Date(invoice.createdAt).toLocaleDateString("en-IN");

  return Buffer.concat([
    ESC_POS.INIT,
    ESC_POS.ALIGN_CENTER,
    ESC_POS.BOLD_ON, ESC_POS.DOUBLE_HEIGHT,
    txt("BEANSTALK CAFE\n"),
    ESC_POS.NORMAL_SIZE,
    txt("TAX INVOICE\n"),
    ESC_POS.BOLD_OFF,
    txt("GSTIN: 22AAAAA0000A1Z5\n"),
    ESC_POS.FEED_1,
    ESC_POS.ALIGN_LEFT,
    txt(`Invoice No : ${invoice.invoiceNumber}\n`),
    txt(`Bill No    : ${bill.billNumber || "—"}\n`),
    txt(`Date       : ${date}\n`),
    txt(`Table      : ${bill.table?.number ?? "—"}\n`),
    divider(charWidth),
    ESC_POS.BOLD_ON,
    line("ITEM", "AMT", charWidth),
    ESC_POS.BOLD_OFF,
    divider(charWidth),
    ...( order.orderItems || []).map(item =>
      txt(`${(item.itemName || "Item").slice(0, charWidth - 10).padEnd(charWidth - 10)} ₹${parseFloat(item.subtotal || 0).toFixed(0)}\n`)
    ),
    divider(charWidth),
    line("Subtotal",       `₹${parseFloat(invoice.subtotal  || 0).toFixed(2)}`, charWidth),
    line("CGST (2.5%)",    `₹${parseFloat(invoice.cgst      || 0).toFixed(2)}`, charWidth),
    line("SGST (2.5%)",    `₹${parseFloat(invoice.sgst      || 0).toFixed(2)}`, charWidth),
    line("Total Tax",      `₹${parseFloat(invoice.totalTax  || 0).toFixed(2)}`, charWidth),
    divider(charWidth),
    ESC_POS.BOLD_ON,
    line("GRAND TOTAL",    `₹${parseFloat(invoice.total     || 0).toFixed(2)}`, charWidth),
    ESC_POS.BOLD_OFF,
    divider(charWidth),
    ESC_POS.ALIGN_CENTER,
    txt("This is a computer generated invoice.\n"),
    ESC_POS.FEED_3,
    ESC_POS.CUT,
  ]);
}

/* ════════════════════════════════════════════════════════════════════════════
   TCP SENDER  — raw socket, promise-based, with timeout
   ════════════════════════════════════════════════════════════════════════════ */

/**
 * sendToThermalPrinter
 * Opens a raw TCP connection to the printer, sends the ESC/POS buffer,
 * then closes. Rejects on connect timeout or socket error.
 */
function sendToThermalPrinter(printerIp, printerPort, buffer) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let done     = false;

    const cleanup = (err) => {
      if (done) return;
      done = true;
      socket.destroy();
      if (err) reject(err);
      else     resolve();
    };

    /* Timeout: printer unreachable or slow */
    socket.setTimeout(TCP_TIMEOUT_MS);
    socket.on("timeout", () => cleanup(new Error(`Printer timeout (${TCP_TIMEOUT_MS}ms) — check IP ${printerIp}:${printerPort}`)));
    socket.on("error",   (err) => cleanup(new Error(`Printer TCP error: ${err.message}`)));
    socket.on("close",   () => cleanup(null));

    socket.connect(printerPort || PRINT_PORT, printerIp, () => {
      /* Connection established — send all bytes then end gracefully */
      socket.write(buffer, (writeErr) => {
        if (writeErr) return cleanup(new Error(`Printer write error: ${writeErr.message}`));
        socket.end();      // flush + FIN — triggers close event
      });
    });
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   DATA FETCHER  — loads full reference record for each job type
   ════════════════════════════════════════════════════════════════════════════ */

async function fetchReferenceData(job) {
  switch (job.type) {
    case "KOT": {
      const order = await prisma.order.findFirst({
        where: { OR: [{ id: job.orderId || undefined }, { orderNumber: job.referenceId }] },
        include: {
          table:      { select: { id: true, number: true } },
          orderItems: true,
        },
      });
      if (!order) throw new Error(`KOT: Order not found for referenceId=${job.referenceId}`);
      return order;
    }

    case "BILL": {
      const bill = await prisma.bill.findFirst({
        where: { OR: [{ id: job.billId || undefined }, { billNumber: job.referenceId }] },
        include: {
          table:       { select: { id: true, number: true } },
          processedBy: { select: { id: true, name: true } },
          order: {
            select: {
              customerName: true,
              orderItems:   true,
              table:        { select: { number: true } },
            },
          },
        },
      });
      if (!bill) throw new Error(`BILL: Bill not found for referenceId=${job.referenceId}`);
      return bill;
    }

    case "INVOICE": {
      const invoice = await prisma.invoice.findFirst({
        where: { OR: [{ id: job.invoiceId || undefined }, { invoiceNumber: job.referenceId }] },
        include: {
          bill: {
            include: {
              table: { select: { number: true } },
              order: {
                select: {
                  orderItems: true,
                  table:      { select: { number: true } },
                },
              },
            },
          },
        },
      });
      if (!invoice) throw new Error(`INVOICE: Invoice not found for referenceId=${job.referenceId}`);
      return invoice;
    }

    default:
      throw new Error(`Unknown print job type: ${job.type}`);
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   RECEIPT BUILDER ROUTER
   ════════════════════════════════════════════════════════════════════════════ */

function buildReceiptBuffer(job, data, charWidth) {
  switch (job.type) {
    case "KOT":     return buildKOT(data, charWidth);
    case "BILL":    return buildBill(data, charWidth);
    case "INVOICE": return buildInvoice(data, charWidth);
    default:        throw new Error(`No formatter for job type: ${job.type}`);
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   PRINT SERVICE CLASS
   ════════════════════════════════════════════════════════════════════════════ */

class PrintService {

  /* ── Queue ─────────────────────────────────────────────────────────────── */

  async getQueue(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 20);
    const skip  = (page - 1) * limit;

    let where = {};
    if (!query.status || query.status === "active") {
      where = { status: { in: ["PENDING", "FAILED"] } };
    } else if (query.status !== "all") {
      where = { status: query.status.toUpperCase() };
    }

    const [jobs, total] = await Promise.all([
      prisma.printJob.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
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
    logger.info(`[Print] Job queued: ${job.type} #${job.referenceId}`);
    return job;
  }

  /* ── Execute (main) ─────────────────────────────────────────────────────── */

  async executeJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    if (job.status === "DONE")      throw new AppError("Job already completed", 400, "JOB_ALREADY_DONE");
    if (job.status === "CANCELLED") throw new AppError("Job has been cancelled", 400, "JOB_CANCELLED");

    /* Get printer config */
    const settings  = await this.getPrinterSettings();
    const printerIp = settings?.printerIp;
    const charWidth = settings?.paperWidth === "58mm" ? 32 : 48; // 58mm→32, 80mm→48

    if (!printerIp || printerIp === "192.168.1.100") {
      /* No real printer configured — simulate success in dev */
      logger.warn(`[Print] No printer IP configured — simulating job ${id}`);
      await prisma.printJob.update({ where: { id }, data: { status: "DONE" } });
      return prisma.printJob.findUnique({ where: { id } });
    }

    /* Mark PRINTING immediately */
    await prisma.printJob.update({ where: { id }, data: { status: "PRINTING" } });

    /* Per-printer serialization — queue on same IP */
    const lockKey = `${printerIp}:${PRINT_PORT}`;
    const prev    = printerLocks.get(lockKey) || Promise.resolve();

    const execution = prev.then(async () => {
      try {
        /* 1. Fetch reference data (order / bill / invoice) */
        const data = await fetchReferenceData(job);

        /* 2. Build ESC/POS buffer */
        const singleCopy = buildReceiptBuffer(job, data, charWidth);

        /* 3. Concatenate copies */
        const fullBuffer = Buffer.concat(
          Array.from({ length: job.copies || 1 }, () => singleCopy)
        );

        /* 4. Send to printer via TCP */
        await sendToThermalPrinter(printerIp, PRINT_PORT, fullBuffer);

        /* 5. Mark DONE */
        await prisma.printJob.update({ where: { id }, data: { status: "DONE" } });
        logger.info(`[Print] ✅ Job ${id} (${job.type}) printed on ${printerIp}`);

      } catch (err) {
        /* 6. Mark FAILED with error details */
        await prisma.printJob.update({
          where: { id },
          data:  {
            status:       "FAILED",
            printerConfig: { error: err.message, failedAt: new Date().toISOString() },
          },
        }).catch(() => {});
        logger.error(`[Print] ❌ Job ${id} (${job.type}) FAILED: ${err.message}`);
      }
    });

    /* Replace lock so next job waits for this one */
    printerLocks.set(lockKey, execution.catch(() => {}));

    /* Await this job's execution before responding */
    await execution;
    return prisma.printJob.findUnique({ where: { id } });
  }

  /* ── Retry / Cancel ─────────────────────────────────────────────────────── */

  async retryJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    if (job.status !== "FAILED") throw new AppError("Only FAILED jobs can be retried", 400, "INVALID_RETRY");
    await prisma.printJob.update({ where: { id }, data: { status: "PENDING", printerConfig: null } });
    return this.executeJob(id);
  }

  async cancelJob(id) {
    const job = await prisma.printJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError("Print job");
    if (["DONE", "PRINTING"].includes(job.status)) {
      throw new AppError("Cannot cancel a job that is done or printing", 400, "CANNOT_CANCEL");
    }
    const updated = await prisma.printJob.update({ where: { id }, data: { status: "CANCELLED" } });
    logger.info(`[Print] Job cancelled: ${id}`);
    return updated;
  }

  async clearCompleted() {
    const result = await prisma.printJob.deleteMany({
      where: { status: { in: ["DONE", "CANCELLED"] } },
    });
    logger.info(`[Print] Cleared ${result.count} completed/cancelled jobs`);
    return { cleared: result.count };
  }

  /* ── Printer Settings ────────────────────────────────────────────────────── */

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
    logger.info(`[Print] Settings updated by ${userId}: IP=${value.printerIp}`);
    return value;
  }

  /* ── Stats ───────────────────────────────────────────────────────────────── */

  async getStats() {
    const [pending, printing, done, failed, total] = await Promise.all([
      prisma.printJob.count({ where: { status: "PENDING"  } }),
      prisma.printJob.count({ where: { status: "PRINTING" } }),
      prisma.printJob.count({ where: { status: "DONE"     } }),
      prisma.printJob.count({ where: { status: "FAILED"   } }),
      prisma.printJob.count(),
    ]);
    return { pending, printing, done, failed, total };
  }
}

module.exports = new PrintService();
