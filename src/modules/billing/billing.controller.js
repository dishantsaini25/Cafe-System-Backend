"use strict";

const billingService = require("./billing.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class BillingController {
  async getAll(req, res) {
    const result = await billingService.getAll(req.query);
    return paginatedResponse(res, result.bills, result.pagination, "Bills retrieved");
  }
  async getById(req, res) {
    const bill = await billingService.getById(req.params.id);
    return successResponse(res, bill, "Bill retrieved");
  }
  async create(req, res) {
    const bill = await billingService.create(req.body, req.user.userId);
    return successResponse(res, bill, "Bill generated successfully", 201);
  }
}

module.exports = new BillingController();
