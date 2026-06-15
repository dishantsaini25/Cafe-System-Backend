"use strict";

/**
 * orders.public.controller.js
 * Handles order creation from QR-scanned customer devices.
 * No authentication required — the QR code itself is the proof of presence.
 */

const ordersPublicService = require("./orders.public.service");
const { successResponse } = require("../../utils/response");

class OrdersPublicController {
  /**
   * POST /orders/public
   * Body: { tableId, qrCodeId, customerName?, notes?, items[] }
   */
  async createPublicOrder(req, res) {
    const order = await ordersPublicService.createPublicOrder(req.body);
    return successResponse(res, order, "Order placed successfully", 201);
  }

  /**
   * GET /orders/public/:orderNumber/status
   * Lets customer poll their order status without auth.
   */
  async getPublicOrderStatus(req, res) {
    const status = await ordersPublicService.getPublicOrderStatus(
      req.params.orderNumber
    );
    return successResponse(res, status, "Order status retrieved");
  }

  /** GET /orders/public/history?email=... — customer order history by email (no auth) */
  async getOrdersByEmail(req, res) {
    const orders = await ordersPublicService.getOrdersByEmail(req.query.email);
    return successResponse(res, orders, "Order history retrieved");
  }
}

module.exports = new OrdersPublicController();
