"use strict";

const printService = require("./print.service");
const { successResponse, paginatedResponse } = require("../../utils/response");
const { z } = require("zod");

class PrintController {
  async getQueue(req, res) {
    const result = await printService.getQueue(req.query);
    return paginatedResponse(res, result.jobs, result.pagination, "Print queue retrieved");
  }

  async addJob(req, res) {
    const job = await printService.addJob(req.body);
    return successResponse(res, job, "Print job added", 201);
  }

  async executeJob(req, res) {
    const result = await printService.executeJob(req.params.id);
    return successResponse(res, result, "Print job executed");
  }

  async cancelJob(req, res) {
    const result = await printService.cancelJob(req.params.id);
    return successResponse(res, result, "Print job cancelled");
  }
}

module.exports = new PrintController();
