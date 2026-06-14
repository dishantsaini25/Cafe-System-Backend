"use strict";

const tablesService = require("./tables.service");
const { successResponse } = require("../../utils/response");
const PDFDocument = require("pdfkit");

class TablesController {
  async getAll(req, res) {
    const tables = await tablesService.getAll();
    return successResponse(res, tables, "Tables retrieved");
  }
  async getById(req, res) {
    const table = await tablesService.getById(req.params.id);
    return successResponse(res, table, "Table retrieved");
  }
  async create(req, res) {
    const table = await tablesService.create(req.body);
    return successResponse(res, table, "Table created", 201);
  }
  async update(req, res) {
    const table = await tablesService.update(req.params.id, req.body);
    return successResponse(res, table, "Table updated");
  }
  async delete(req, res) {
    await tablesService.delete(req.params.id);
    return successResponse(res, null, "Table deleted");
  }
  async updateStatus(req, res) {
    const result = await tablesService.updateStatus(req.params.id, req.body.status);
    return successResponse(res, result, "Table status updated");
  }
  async regenerateQr(req, res) {
    const result = await tablesService.regenerateQr(req.params.id);
    return successResponse(res, result, "QR code regenerated");
  }
  async linkQr(req, res) {
    const result = await tablesService.linkQr(req.body.tableId, req.body.qrCodeId);
    return successResponse(res, result, "QR code linked");
  }
  async validateQr(req, res) {
    const table = await tablesService.validateQr(req.params.qrCodeId);
    return successResponse(res, table, "QR code valid");
  }

  async checkIn(req, res) {
    const { qrCodeId, tableId, existingSessionId } = req.body;
    const result = await tablesService.checkIn(qrCodeId, tableId, existingSessionId || null);
    return successResponse(res, result, result.reconnected ? "Session reconnected" : "Checked in successfully", 201);
  }

  async checkOut(req, res) {
    const result = await tablesService.checkOut(req.params.id);
    return successResponse(res, result, "Table cleared");
  }
  async downloadQrPdf(req, res) {
    const { table, qrCode } = await tablesService.getQrPdf(req.params.id);

    const doc = new PDFDocument({ size: [200, 250], margin: 20 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=table-${table.number}-qr.pdf`);
    doc.pipe(res);

    doc.fontSize(14).font("Helvetica-Bold").text("CAFE SYSTEM", { align: "center" });
    doc.fontSize(10).font("Helvetica").text(`Table ${table.number}`, { align: "center" });
    doc.moveDown(0.5);

    // Embed QR data URL as image
    const base64Data = qrCode.replace(/^data:image\/png;base64,/, "");
    const imgBuffer = Buffer.from(base64Data, "base64");
    doc.image(imgBuffer, { fit: [160, 160], align: "center" });

    doc.moveDown(0.5);
    doc.fontSize(8).text("Scan to order", { align: "center" });
    doc.end();
  }
}

module.exports = new TablesController();
