"use strict";

const reportsService = require("./reports.service");
const { successResponse } = require("../../utils/response");

class ReportsController {
  async getDashboard(req, res) {
    const stats = await reportsService.getDashboardStats();
    return successResponse(res, stats, "Dashboard stats retrieved");
  }
  async getSales(req, res) {
    const data = await reportsService.getSalesReport(req.query.range || "monthly");
    return successResponse(res, data, "Sales report retrieved");
  }
  async getTopItems(req, res) {
    const data = await reportsService.getTopItems(parseInt(req.query.limit) || 10);
    return successResponse(res, data, "Top items retrieved");
  }
  async getCategories(req, res) {
    const data = await reportsService.getCategoryReport();
    return successResponse(res, data, "Category report retrieved");
  }
  async getTaxReport(req, res) {
    const data = await reportsService.getTaxReport(req.query.range || "monthly");
    return successResponse(res, data, "Tax report retrieved");
  }
  async getStaffReport(req, res) {
    const data = await reportsService.getStaffReport();
    return successResponse(res, data, "Staff report retrieved");
  }
}

module.exports = new ReportsController();
