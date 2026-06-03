"use strict";

const PDFDocument = require("pdfkit");
const logger = require("../config/logger");

/**
 * Generate an invoice PDF.
 * If `res` is provided, pipes to HTTP response (streaming).
 * If `res` is null/undefined, returns a Buffer (for email attachments).
 */
function generateInvoicePDF(invoice, cafeInfo = {}, res = null) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: 50 });
      const chunks = [];

      if (res) {
        doc.pipe(res);
      } else {
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end",  () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
      }

      // ── Header ──────────────────────────────────────────────
      doc
        .fontSize(20)
        .font("Helvetica-Bold")
        .fillColor("#d97706")
        .text(cafeInfo.name || "CAFE SYSTEM", { align: "center" })
        .moveDown(0.2);

      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#555")
        .text(cafeInfo.address || "123 Cafe Street, Food City", { align: "center" })
        .text(`GSTIN: ${cafeInfo.gstin || "N/A"}  |  Ph: ${cafeInfo.phone || "N/A"}`, { align: "center" })
        .moveDown(0.8);

      // ── Invoice Title ────────────────────────────────────────
      doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .fillColor("#111")
        .text("TAX INVOICE", { align: "center" });

      drawHr(doc, doc.y + 8);

      // ── Invoice Meta ─────────────────────────────────────────
      const metaY = doc.y + 10;
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#333")
        .text(`Invoice No: ${invoice.invoiceNumber}`,  50, metaY)
        .text(`Bill No:    ${invoice.bill?.billNumber || invoice.billId}`, 50, doc.y + 2)
        .text(`Date: ${new Date(invoice.createdAt).toLocaleDateString("en-IN")}`, 400, metaY, { width: 145, align: "right" })
        .text(`Table: ${invoice.bill?.table?.number || "N/A"}`,              400, doc.y - 9, { width: 145, align: "right" });

      drawHr(doc, doc.y + 12);

      // ── Items Table Header ───────────────────────────────────
      const tableTop = doc.y + 8;
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#555");
      doc.text("ITEM",    50,  tableTop, { width: 220 });
      doc.text("QTY",    270, tableTop, { width: 60,  align: "center" });
      doc.text("RATE",   330, tableTop, { width: 90,  align: "right" });
      doc.text("AMOUNT", 420, tableTop, { width: 125, align: "right" });

      drawHr(doc, doc.y + 6);

      // ── Items ────────────────────────────────────────────────
      const orderItems = invoice.bill?.order?.orderItems || [];
      let y = doc.y + 6;

      orderItems.forEach((item) => {
        const amount = parseFloat(item.itemPrice) * item.quantity;
        doc.font("Helvetica").fontSize(9).fillColor("#111");
        doc.text(item.itemName,                    50, y, { width: 220 });
        doc.text(String(item.quantity),           270, y, { width: 60,  align: "center" });
        doc.text(`₹${parseFloat(item.itemPrice).toFixed(2)}`, 330, y, { width: 90, align: "right" });
        doc.text(`₹${amount.toFixed(2)}`,         420, y, { width: 125, align: "right" });
        y += 18;
        doc.y = y;
      });

      drawHr(doc, doc.y + 4);

      // ── Totals ───────────────────────────────────────────────
      const rightCol = 420;
      const valWidth = 125;
      doc.fontSize(9).font("Helvetica").fillColor("#333");
      addTotalRow(doc, "Subtotal",            `₹${parseFloat(invoice.subtotal).toFixed(2)}`,  rightCol, valWidth);
      addTotalRow(doc, "CGST (2.5%)",         `₹${parseFloat(invoice.cgst).toFixed(2)}`,      rightCol, valWidth);
      addTotalRow(doc, "SGST (2.5%)",         `₹${parseFloat(invoice.sgst).toFixed(2)}`,      rightCol, valWidth);

      if (invoice.bill?.discount && parseFloat(invoice.bill.discount) > 0) {
        addTotalRow(doc, "Discount",          `-₹${parseFloat(invoice.bill.discount).toFixed(2)}`, rightCol, valWidth);
      }
      if (invoice.bill?.serviceCharge && parseFloat(invoice.bill.serviceCharge) > 0) {
        addTotalRow(doc, "Service Charge",    `₹${parseFloat(invoice.bill.serviceCharge).toFixed(2)}`, rightCol, valWidth);
      }

      drawHr(doc, doc.y + 2);

      doc.fontSize(11).font("Helvetica-Bold").fillColor("#111");
      addTotalRow(doc, "TOTAL AMOUNT",        `₹${parseFloat(invoice.total).toFixed(2)}`,     rightCol, valWidth, true);

      // ── Payment Mode ─────────────────────────────────────────
      doc.moveDown(0.5);
      doc.fontSize(9).font("Helvetica").fillColor("#555")
        .text(`Payment Mode: ${invoice.bill?.paymentMode || "N/A"}`, 50)
        .text(`Processed by: ${invoice.bill?.processedBy?.name || "Staff"}`, 50, doc.y + 2);

      // ── Footer ───────────────────────────────────────────────
      drawHr(doc, doc.y + 12);
      doc.fontSize(8).fillColor("#888")
        .text("Thank you for visiting! Please come again.", { align: "center" })
        .text("** This is a system-generated invoice **", { align: "center" });

      doc.end();

      if (res) resolve(null); // streaming mode
    } catch (err) {
      logger.error("PDF generation error:", err);
      reject(err);
    }
  });
}

function drawHr(doc, y) {
  doc.strokeColor("#e5e7eb").lineWidth(0.5).moveTo(50, y).lineTo(545, y).stroke();
  doc.y = y + 4;
}

function addTotalRow(doc, label, value, rightCol, valWidth, bold = false) {
  const y = doc.y;
  if (bold) doc.font("Helvetica-Bold"); else doc.font("Helvetica");
  doc.text(label, 300, y, { width: 120, align: "right" });
  doc.text(value, rightCol, y, { width: valWidth, align: "right" });
  doc.y = y + 16;
}

module.exports = { generateInvoicePDF };
