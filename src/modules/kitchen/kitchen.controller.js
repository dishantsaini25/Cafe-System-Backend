"use strict";

const ordersRepository = require("../orders/orders.repository");
const ordersService = require("../orders/orders.service");
const { successResponse } = require("../../utils/response");

class KitchenController {
  async getOrders(req, res) {
    const orders = await ordersRepository.findKitchenOrders();
    return successResponse(res, orders, "Kitchen orders retrieved");
  }

  async acceptOrder(req, res) {
    const order = await ordersService.updateStatus(
      req.params.id,
      "IN_KITCHEN",
      req.user.userId,
      "Accepted by kitchen"
    );
    return successResponse(res, order, "Order accepted by kitchen");
  }

  async markReady(req, res) {
    const order = await ordersService.updateStatus(
      req.params.id,
      "READY",
      req.user.userId,
      "Ready to serve"
    );
    return successResponse(res, order, "Order marked as ready");
  }
}

module.exports = new KitchenController();
