"use strict";

const { prisma } = require("../../config/database");

class MenuRepository {
  // ── CATEGORIES ──────────────────────────────────────

  async findAllCategories() {
    return prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { menuItems: { where: { deletedAt: null } } } } },
    });
  }

  async findCategoryById(id) {
    return prisma.category.findUnique({ where: { id } });
  }

  async findCategoryByName(name) {
    return prisma.category.findUnique({ where: { name } });
  }

  async createCategory(data) {
    return prisma.category.create({ data });
  }

  async updateCategory(id, data) {
    return prisma.category.update({ where: { id }, data });
  }

  async deleteCategoryById(id) {
    return prisma.category.update({ where: { id }, data: { isActive: false } });
  }

  // ── MENU ITEMS ──────────────────────────────────────

  async findAllItems({ skip, take, categoryId, search, isAvailable }) {
    const where = {
      deletedAt: null,
      ...(categoryId && { categoryId }),
      ...(typeof isAvailable === "boolean" && { isAvailable }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [items, total] = await Promise.all([
      prisma.menuItem.findMany({
        where,
        skip,
        take,
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: { category: { select: { id: true, name: true } } },
      }),
      prisma.menuItem.count({ where }),
    ]);
    return { items, total };
  }

  async findItemById(id) {
    return prisma.menuItem.findFirst({
      where: { id, deletedAt: null },
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async createItem(data) {
    return prisma.menuItem.create({
      data,
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async updateItem(id, data) {
    return prisma.menuItem.update({
      where: { id },
      data,
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async softDeleteItem(id) {
    return prisma.menuItem.update({
      where: { id },
      data: { deletedAt: new Date(), isAvailable: false },
    });
  }

  async toggleAvailability(id, isAvailable) {
    return prisma.menuItem.update({ where: { id }, data: { isAvailable } });
  }

  // For QR menu (public, available items only)
  async findPublicMenu() {
    return prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        menuItems: {
          where: { isAvailable: true, deletedAt: null },
          orderBy: { sortOrder: "asc" },
        },
      },
    });
  }
}

module.exports = new MenuRepository();
