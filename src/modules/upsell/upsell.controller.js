"use strict";

const upsellService = require("./upsell.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class UpsellController {
  async getSuggestion(req, res) {
    const suggestion = await upsellService.getSuggestion(req.params.menuItemId);
    return successResponse(res, suggestion, "Upsell suggestion");
  }
  async getAll(req, res) {
    const result = await upsellService.getAll(req.query);
    return paginatedResponse(res, result.pairs, result.pagination, "Upsell pairs");
  }
  async create(req, res) {
    const pair = await upsellService.create(req.body);
    return successResponse(res, pair, "Upsell pair created", 201);
  }
  async toggle(req, res) {
    const pair = await upsellService.toggle(req.params.id);
    return successResponse(res, pair, "Toggled");
  }
  async delete(req, res) {
    const result = await upsellService.delete(req.params.id);
    return successResponse(res, result, "Deleted");
  }
}

module.exports = new UpsellController();
