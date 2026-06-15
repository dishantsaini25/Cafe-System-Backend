"use strict";

const ordersService = require("./orders.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class OrdersController {
  async getAll(req, res) {
    const result = await ordersService.getAll(req.query);
    return paginatedResponse(res, result.orders, result.pagination, "Orders retrieved");
  }
  async getById(req, res) {
    const order = await ordersService.getById(req.params.id);
    return successResponse(res, order, "Order retrieved");
  }
  async getLiveOrders(req, res) {
    const orders = await ordersService.getLiveOrders();
    return successResponse(res, orders, "Live orders retrieved");
  }
  async create(req, res) {
    const order = await ordersService.create(req.body, req.user.userId);
    return successResponse(res, order, "Order created", 201);
  }
  async updateStatus(req, res) {
    const { status, note } = req.body;
    const order = await ordersService.updateStatus(req.params.id, status, req.user.userId, note);
    return successResponse(res, order, `Order status updated to ${status}`);
  }
  async cancel(req, res) {
    const order = await ordersService.cancel(req.params.id, req.user.userId);
    return successResponse(res, order, "Order cancelled");
  }
  async getTimeline(req, res) {
    const timeline = await ordersService.getTimeline(req.params.id);
    return successResponse(res, timeline, "Timeline retrieved");
  }
  async getByPhone(req, res) {
    const orders = await ordersService.getByPhone(req.params.phone);
    return successResponse(res, orders, "Customer order history retrieved");
  }
}

module.exports = new OrdersController();
