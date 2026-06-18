"use strict";

const { prisma } = require("../../config/database");
const { NotFoundError } = require("../../utils/errors");

class UpsellService {
  /** Public: get suggestion for a given menu item id */
  async getSuggestion(menuItemId) {
    const pair = await prisma.upsellPair.findFirst({
      where: { triggerItemId: menuItemId, isActive: true },
      include: {
        suggestedItem: {
          select: { id: true, name: true, price: true, imageUrl: true, description: true, isAvailable: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!pair || !pair.suggestedItem.isAvailable) return null;
    return {
      suggestedItem: pair.suggestedItem,
      message: pair.message || null,
    };
  }

  /** Admin: get all pairs */
  async getAll({ page = 1, limit = 30 } = {}) {
    const p = Math.max(1, parseInt(page) || 1);
    const l = Math.min(100, parseInt(limit) || 30);
    const [pairs, total] = await Promise.all([
      prisma.upsellPair.findMany({
        skip: (p - 1) * l, take: l,
        orderBy: { createdAt: "desc" },
        include: {
          triggerItem:   { select: { id: true, name: true, price: true } },
          suggestedItem: { select: { id: true, name: true, price: true } },
        },
      }),
      prisma.upsellPair.count(),
    ]);
    return { pairs, pagination: { page: p, limit: l, total } };
  }

  /** Admin: create pair */
  async create({ triggerItemId, suggestedItemId, message }) {
    // Validate both items exist
    const [t, s] = await Promise.all([
      prisma.menuItem.findUnique({ where: { id: triggerItemId } }),
      prisma.menuItem.findUnique({ where: { id: suggestedItemId } }),
    ]);
    if (!t) throw new NotFoundError("Trigger menu item");
    if (!s) throw new NotFoundError("Suggested menu item");

    return prisma.upsellPair.create({
      data: { triggerItemId, suggestedItemId, message: message || null },
      include: {
        triggerItem:   { select: { id: true, name: true, price: true } },
        suggestedItem: { select: { id: true, name: true, price: true } },
      },
    });
  }

  /** Admin: toggle active */
  async toggle(id) {
    const pair = await prisma.upsellPair.findUnique({ where: { id } });
    if (!pair) throw new NotFoundError("Upsell pair");
    return prisma.upsellPair.update({ where: { id }, data: { isActive: !pair.isActive } });
  }

  /** Admin: delete */
  async delete(id) {
    const pair = await prisma.upsellPair.findUnique({ where: { id } });
    if (!pair) throw new NotFoundError("Upsell pair");
    await prisma.upsellPair.delete({ where: { id } });
    return { deleted: true };
  }
}

module.exports = new UpsellService();
