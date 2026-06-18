"use strict";

const loyaltyService = require("./loyalty.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class LoyaltyController {
  // Public
  async getCard(req, res) {
    const card = await loyaltyService.getCard(req.params.phone);
    return successResponse(res, card, card ? "Loyalty card found" : "No card yet");
  }

  // Admin
  async getAll(req, res) {
    const result = await loyaltyService.getAll(req.query);
    return paginatedResponse(res, result.cards, result.pagination, "Loyalty cards");
  }
  async upsertCard(req, res) {
    const card = await loyaltyService.upsertCard(req.body);
    return successResponse(res, card, "Loyalty card saved", 201);
  }
  async adjustStamps(req, res) {
    const { delta, reason } = req.body;
    const card = await loyaltyService.adjustStamps(req.params.id, delta, reason);
    return successResponse(res, card, "Stamps adjusted");
  }
}

module.exports = new LoyaltyController();
