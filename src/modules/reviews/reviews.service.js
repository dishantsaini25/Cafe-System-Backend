"use strict";

const { prisma } = require("../../config/database");
const { NotFoundError } = require("../../utils/errors");
const logger = require("../../config/logger");

class ReviewsService {
  // ── Public: get random template suggestions by rating ──────────────────
  async getTemplates(rating) {
    const r = Math.max(1, Math.min(5, parseInt(rating) || 5));
    const templates = await prisma.reviewTemplate.findMany({
      where: { rating: r, isActive: true },
      orderBy: { createdAt: "desc" },
    });
    // Fisher-Yates shuffle → return up to 8
    for (let i = templates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [templates[i], templates[j]] = [templates[j], templates[i]];
    }
    return templates.slice(0, 8);
  }

  // ── Public: submit private (negative) feedback ─────────────────────────
  async submitPrivateFeedback({ customerName, customerPhone, rating, comment }) {
    const feedback = await prisma.privateFeedback.create({
      data: { customerName, customerPhone: customerPhone || null, rating, comment },
    });
    logger.info(`Private feedback submitted: ${feedback.id} (rating ${rating})`);
    return feedback;
  }

  // ── Admin: get all private feedback ────────────────────────────────────
  async getAllFeedback({ page = 1, limit = 20, resolved } = {}) {
    const p    = Math.max(1, parseInt(page)  || 1);
    const l    = Math.min(100, parseInt(limit) || 20);
    const skip = (p - 1) * l;
    // resolved param: "true" → true, "false" → false, "" or undefined → no filter
    let where = {};
    if (resolved === "true")  where = { isResolved: true };
    if (resolved === "false") where = { isResolved: false };
    const [items, total] = await Promise.all([
      prisma.privateFeedback.findMany({
        where, skip, take: l,
        orderBy: { createdAt: "desc" },
      }),
      prisma.privateFeedback.count({ where }),
    ]);
    return { items, pagination: { page: p, limit: l, total } };
  }

  // ── Admin: mark feedback resolved ──────────────────────────────────────
  async resolveFeedback(id, userId) {
    const fb = await prisma.privateFeedback.findUnique({ where: { id } });
    if (!fb) throw new NotFoundError("Feedback");
    return prisma.privateFeedback.update({
      where: { id },
      data: { isResolved: true, resolvedAt: new Date(), resolvedById: userId },
    });
  }

  // ── Admin: get all templates (with pagination) ─────────────────────────
  async getAllTemplates({ page = 1, limit = 50, rating } = {}) {
    const p    = Math.max(1, parseInt(page)  || 1);
    const l    = Math.min(100, parseInt(limit) || 50);
    const skip = (p - 1) * l;
    const where = (rating && !isNaN(parseInt(rating)))
      ? { rating: parseInt(rating) }
      : {};
    const [items, total] = await Promise.all([
      prisma.reviewTemplate.findMany({
        where, skip, take: l,
        orderBy: [{ rating: "asc" }, { createdAt: "desc" }],
      }),
      prisma.reviewTemplate.count({ where }),
    ]);
    return { items, pagination: { page: p, limit: l, total } };
  }

  // ── Admin: create template ──────────────────────────────────────────────
  async createTemplate({ rating, comment, category }) {
    return prisma.reviewTemplate.create({
      data: { rating: parseInt(rating), comment, category: category || "General" },
    });
  }

  // ── Admin: update template ──────────────────────────────────────────────
  async updateTemplate(id, { rating, comment, category, isActive }) {
    const tpl = await prisma.reviewTemplate.findUnique({ where: { id } });
    if (!tpl) throw new NotFoundError("Template");
    return prisma.reviewTemplate.update({
      where: { id },
      data: {
        ...(rating   !== undefined && { rating:   parseInt(rating) }),
        ...(comment  !== undefined && { comment }),
        ...(category !== undefined && { category }),
        ...(isActive !== undefined && { isActive }),
      },
    });
  }

  // ── Admin: delete template ──────────────────────────────────────────────
  async deleteTemplate(id) {
    const tpl = await prisma.reviewTemplate.findUnique({ where: { id } });
    if (!tpl) throw new NotFoundError("Template");
    await prisma.reviewTemplate.delete({ where: { id } });
    return { deleted: true };
  }
}

module.exports = new ReviewsService();
