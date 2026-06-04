"use strict";

const printService = require("./print.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class PrintController {
  async getQueue(req, res) {
    const result = await printService.getQueue(req.query);
    return paginatedResponse(res, result.jobs, result.pagination, "Print queue retrieved");
  }

  async getStats(req, res) {
    const stats = await printService.getStats();
    return successResponse(res, stats, "Print stats retrieved");
  }

  async addJob(req, res) {
    const job = await printService.addJob(req.body);
    return successResponse(res, job, "Print job added to queue", 201);
  }

  async executeJob(req, res) {
    const result = await printService.executeJob(req.params.id);
    return successResponse(res, result, "Printing...");
  }

  async retryJob(req, res) {
    const result = await printService.retryJob(req.params.id);
    return successResponse(res, result, "Job retried successfully");
  }

  async cancelJob(req, res) {
    const result = await printService.cancelJob(req.params.id);
    return successResponse(res, result, "Print job cancelled");
  }

  async clearCompleted(req, res) {
    const result = await printService.clearCompleted();
    return successResponse(res, result, `Cleared ${result.cleared} completed jobs`);
  }

  async getPrinterSettings(req, res) {
    const settings = await printService.getPrinterSettings();
    return successResponse(res, settings, "Printer settings retrieved");
  }

  async updatePrinterSettings(req, res) {
    const settings = await printService.updatePrinterSettings(req.body, req.user.userId);
    return successResponse(res, settings, "Printer settings saved");
  }
}

module.exports = new PrintController();
