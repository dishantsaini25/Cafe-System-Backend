"use strict";

const invoicesService = require("./invoices.service");
const { successResponse, paginatedResponse } = require("../../utils/response");
const { z } = require("zod");

class InvoicesController {
  async getAll(req, res) {
    const result = await invoicesService.getAll(req.query);
    return paginatedResponse(res, result.invoices, result.pagination, "Invoices retrieved");
  }
  async getById(req, res) {
    const invoice = await invoicesService.getById(req.params.id);
    return successResponse(res, invoice, "Invoice retrieved");
  }
  async downloadPdf(req, res) {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=invoice-${req.params.id}.pdf`);
    await invoicesService.generatePdf(req.params.id, res);
  }
  async emailInvoice(req, res) {
    const { email } = req.body;
    const result = await invoicesService.emailInvoice(req.params.id, email);
    return successResponse(res, result, "Invoice emailed successfully");
  }
}

module.exports = new InvoicesController();
