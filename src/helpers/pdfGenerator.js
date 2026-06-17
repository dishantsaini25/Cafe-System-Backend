"use strict";

const PDFDocument = require("pdfkit");
const logger = require("../config/logger");

// 80mm thermal paper = 226.77 points wide
const PAPER_WIDTH  = 226.77;
const MARGIN       = 14;
const CONTENT_W    = PAPER_WIDTH - MARGIN * 2;

/**
 * Parse customer info from order notes string.
 * Notes format: "Guest note | Phone: +91... | Email: ... | Members: N"
 */
function parseNotesInfo(notes) {
  const info = { name: null, phone: null, email: null, members: null };
  if (!notes) return info;

  // Customer name is typically in bill.order's customerName field via orderItems context,
  // but the notes field stores: "optional note | Phone: ... | Email: ... | Members: ..."
  const parts = notes.split(" | ");
  for (const part of parts) {
    if (part.startsWith("Phone: "))   info.phone   = part.replace("Phone: ", "").trim();
    if (part.startsWith("Email: "))   info.email   = part.replace("Email: ", "").trim();
    if (part.startsWith("Members: ")) info.members = part.replace("Members: ", "").trim();
  }
  // First part that is not a known key is the customer note / name hint
  const firstPart = parts[0]?.trim();
  if (firstPart && !firstPart.startsWith("Phone:") && !firstPart.startsWith("Email:") && !firstPart.startsWith("Members:")) {
    info.note = firstPart;
  }
  if (info.phone === "—") info.phone = null;
  if (info.email === "—") info.email = null;
  return info;
}

/**
 * Generate an invoice PDF for 80mm thermal printer.
 * If `res` is provided, pipes to HTTP response (streaming).
 * If `res` is null/undefined, returns a Buffer (for email attachments).
 */
function generateInvoicePDF(invoice, cafeInfo = {}, res = null) {
  return new Promise((resolve, reject) => {
    try {
      // 80mm wide, auto height (set a generous height — pdfkit will trim on end)
      const doc = new PDFDocument({
        size:    [PAPER_WIDTH, 841.89],
        margin:  MARGIN,
        autoFirstPage: true,
      });

      const chunks = [];
      if (res) {
        doc.pipe(res);
      } else {
        doc.on("data",  (chunk) => chunks.push(chunk));
        doc.on("end",   () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
      }

      // ── Helper: centered text ─────────────────────────────
      const cx = (text, opts = {}) =>
        doc.text(text, MARGIN, doc.y, { width: CONTENT_W, align: "center", ...opts });

      const lx = (text, opts = {}) =>
        doc.text(text, MARGIN, doc.y, { width: CONTENT_W, ...opts });

      const hr = () => {
        const y = doc.y + 3;
        doc.strokeColor("#999").lineWidth(0.3)
          .moveTo(MARGIN, y).lineTo(PAPER_WIDTH - MARGIN, y).stroke();
        doc.y = y + 5;
      };

      const dashedHr = () => {
        const y = doc.y + 3;
        doc.strokeColor("#aaa").lineWidth(0.3).dash(2, { space: 2 })
          .moveTo(MARGIN, y).lineTo(PAPER_WIDTH - MARGIN, y).stroke();
        doc.undash();
        doc.y = y + 5;
      };

      // ── CAFE HEADER ────────────────────────────────────────
      doc.fontSize(13).font("Helvetica-Bold").fillColor("#000");
      cx((cafeInfo.name || "CAFE SYSTEM").toUpperCase());
      doc.moveDown(0.15);

      if (cafeInfo.address) {
        doc.fontSize(7).font("Helvetica").fillColor("#444");
        cx(cafeInfo.address);
        doc.moveDown(0.1);
      }

      const phoneGst = [
        cafeInfo.phone   ? `Ph: ${cafeInfo.phone}`   : null,
        cafeInfo.gstin   ? `GSTIN: ${cafeInfo.gstin}` : null,
      ].filter(Boolean).join("  |  ");
      if (phoneGst) {
        doc.fontSize(7).font("Helvetica").fillColor("#444");
        cx(phoneGst);
        doc.moveDown(0.1);
      }

      dashedHr();

      // ── TAX INVOICE TITLE ──────────────────────────────────
      doc.fontSize(9).font("Helvetica-Bold").fillColor("#000");
      cx("TAX INVOICE");
      doc.moveDown(0.2);
      hr();

      // ── INVOICE META (no overlap — each line is separate) ──
      doc.fontSize(7).font("Helvetica").fillColor("#333");

      const invoiceDate = new Date(invoice.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit", month: "2-digit", year: "numeric",
      });
      const tableNum = invoice.bill?.table?.number || "N/A";

      lx(`Invoice No : ${invoice.invoiceNumber}`); doc.moveDown(0.25);
      lx(`Bill No    : ${invoice.bill?.billNumber || invoice.billId}`); doc.moveDown(0.25);
      lx(`Date       : ${invoiceDate}`); doc.moveDown(0.25);
      lx(`Table      : ${tableNum}`); doc.moveDown(0.25);
      lx(`Payment    : ${invoice.bill?.paymentMode || "N/A"}`); doc.moveDown(0.1);

      // ── CUSTOMER DETAILS ───────────────────────────────────
      const notes   = invoice.bill?.order?.notes || "";
      const customer = parseNotesInfo(notes);
      // Also try customerName from bill/order if available
      const custName = invoice.bill?.order?.customerName || customer.note || null;

      const hasCustomer = custName || customer.phone || customer.email;
      if (hasCustomer) {
        dashedHr();
        doc.fontSize(7).font("Helvetica-Bold").fillColor("#000");
        lx("CUSTOMER DETAILS"); doc.moveDown(0.2);
        doc.font("Helvetica").fillColor("#333");
        if (custName)       { lx(`Name    : ${custName}`);        doc.moveDown(0.2); }
        if (customer.phone) { lx(`Mobile  : ${customer.phone}`);  doc.moveDown(0.2); }
        if (customer.email) { lx(`Email   : ${customer.email}`);  doc.moveDown(0.2); }
        if (customer.members) { lx(`Members : ${customer.members}`); doc.moveDown(0.1); }
      }

      dashedHr();

      // ── ITEMS TABLE HEADER ─────────────────────────────────
      const col = {
        item:   MARGIN,
        qty:    MARGIN + 80,
        rate:   MARGIN + 108,
        amt:    MARGIN + 142,
        itemW:  76,
        qtyW:   24,
        rateW:  30,
        amtW:   CONTENT_W - 142,
      };

      doc.fontSize(7).font("Helvetica-Bold").fillColor("#000");
      const headerY = doc.y;
      doc.text("ITEM",    col.item, headerY, { width: col.itemW });
      doc.text("QTY",     col.qty,  headerY, { width: col.qtyW,  align: "center" });
      doc.text("RATE",    col.rate, headerY, { width: col.rateW, align: "right" });
      doc.text("AMT",     col.amt,  headerY, { width: col.amtW,  align: "right" });
      doc.y = headerY + 12;

      hr();

      // ── ITEMS ──────────────────────────────────────────────
      const orderItems = invoice.bill?.order?.orderItems || [];
      doc.fontSize(7).font("Helvetica").fillColor("#111");

      orderItems.forEach((item) => {
        const rate   = parseFloat(item.itemPrice) || 0;
        const amount = rate * item.quantity;
        const rowY   = doc.y;

        doc.text(item.itemName,              col.item, rowY, { width: col.itemW });
        doc.text(String(item.quantity),      col.qty,  rowY, { width: col.qtyW,  align: "center" });
        doc.text(`Rs.${rate.toFixed(0)}`,    col.rate, rowY, { width: col.rateW, align: "right" });
        doc.text(`Rs.${amount.toFixed(0)}`,  col.amt,  rowY, { width: col.amtW,  align: "right" });
        doc.y = rowY + 13;
      });

      hr();

      // ── TOTALS ─────────────────────────────────────────────
      const totY = () => {
        const y = doc.y;
        return y;
      };

      const addTotRow = (label, value, bold = false) => {
        const y = doc.y;
        if (bold) doc.font("Helvetica-Bold"); else doc.font("Helvetica");
        doc.fontSize(7).fillColor("#333");
        doc.text(label, MARGIN,        y, { width: CONTENT_W * 0.55 });
        doc.text(value, MARGIN,        y, { width: CONTENT_W, align: "right" });
        doc.y = y + 12;
      };

      addTotRow("Subtotal",       `Rs.${parseFloat(invoice.subtotal).toFixed(2)}`);
      addTotRow("CGST (2.5%)",    `Rs.${parseFloat(invoice.cgst).toFixed(2)}`);
      addTotRow("SGST (2.5%)",    `Rs.${parseFloat(invoice.sgst).toFixed(2)}`);

      if (invoice.bill?.discount && parseFloat(invoice.bill.discount) > 0) {
        addTotRow("Discount",     `-Rs.${parseFloat(invoice.bill.discount).toFixed(2)}`);
      }
      if (invoice.bill?.serviceCharge && parseFloat(invoice.bill.serviceCharge) > 0) {
        addTotRow("Service Chg",  `Rs.${parseFloat(invoice.bill.serviceCharge).toFixed(2)}`);
      }

      hr();
      addTotRow("TOTAL",          `Rs.${parseFloat(invoice.total).toFixed(2)}`, true);

      dashedHr();

      // ── PROCESSED BY ───────────────────────────────────────
      doc.fontSize(7).font("Helvetica").fillColor("#555");
      if (invoice.bill?.processedBy?.name) {
        lx(`Served by: ${invoice.bill.processedBy.name}`); doc.moveDown(0.2);
      }

      // ── FOOTER ─────────────────────────────────────────────
      dashedHr();
      doc.fontSize(7).font("Helvetica").fillColor("#666");
      cx("Thank you for visiting!"); doc.moveDown(0.2);
      cx("Please come again :)");    doc.moveDown(0.2);
      doc.fontSize(6).fillColor("#aaa");
      cx("** System Generated Invoice **");
      doc.moveDown(0.5);

      doc.end();

      if (res) resolve(null); // streaming mode
    } catch (err) {
      logger.error("PDF generation error:", err);
      reject(err);
    }
  });
}

module.exports = { generateInvoicePDF };
