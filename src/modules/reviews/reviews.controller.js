"use strict";

const reviewsService = require("./reviews.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class ReviewsController {
  // ── Public ──────────────────────────────────────────────────────────────

  /** GET /reviews/templates?rating=X */
  async getTemplates(req, res) {
    const templates = await reviewsService.getTemplates(req.query.rating);
    return successResponse(res, templates, "Templates fetched");
  }

  /** POST /reviews/private */
  async submitPrivateFeedback(req, res) {
    const feedback = await reviewsService.submitPrivateFeedback(req.body);
    return successResponse(res, feedback, "Feedback submitted", 201);
  }

  // ── Admin ───────────────────────────────────────────────────────────────

  /** GET /admin/reviews/feedback */
  async getAllFeedback(req, res) {
    const { page, limit, resolved } = req.query;
    const result = await reviewsService.getAllFeedback({ page, limit, resolved });
    return paginatedResponse(res, result.items, result.pagination, "Feedback retrieved");
  }

  /** PATCH /admin/reviews/feedback/:id/resolve */
  async resolveFeedback(req, res) {
    const updated = await reviewsService.resolveFeedback(req.params.id, req.user.userId);
    return successResponse(res, updated, "Feedback marked as resolved");
  }

  /** GET /admin/reviews/templates */
  async getAllTemplates(req, res) {
    const result = await reviewsService.getAllTemplates(req.query);
    return paginatedResponse(res, result.items, result.pagination, "Templates retrieved");
  }

  /** POST /admin/reviews/templates */
  async createTemplate(req, res) {
    const tpl = await reviewsService.createTemplate(req.body);
    return successResponse(res, tpl, "Template created", 201);
  }

  /** PUT /admin/reviews/templates/:id */
  async updateTemplate(req, res) {
    const tpl = await reviewsService.updateTemplate(req.params.id, req.body);
    return successResponse(res, tpl, "Template updated");
  }

  /** DELETE /admin/reviews/templates/:id */
  async deleteTemplate(req, res) {
    const result = await reviewsService.deleteTemplate(req.params.id);
    return successResponse(res, result, "Template deleted");
  }
}

module.exports = new ReviewsController();
