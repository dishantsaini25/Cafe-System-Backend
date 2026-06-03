"use strict";

const menuRepository = require("./menu.repository");
const { uploadImage, deleteImage } = require("../../config/cloudinary");
const { NotFoundError, ConflictError } = require("../../utils/errors");
const { cache } = require("../../config/redis");
const logger = require("../../config/logger");
const fs = require("fs");

const MENU_CACHE_KEY = "public_menu";
const CACHE_TTL = 120; // 2 min

class MenuService {
  // ── CATEGORIES ──────────────────────────────────────

  async getAllCategories() {
    const categories = await menuRepository.findAllCategories();
    return categories.map((c) => ({
      ...c,
      itemCount: c._count?.menuItems || 0,
      _count: undefined,
    }));
  }

  async createCategory(data) {
    const existing = await menuRepository.findCategoryByName(data.name);
    if (existing && existing.isActive) throw new ConflictError(`Category "${data.name}" already exists`);

    const category = await menuRepository.createCategory(data);
    await cache.del(MENU_CACHE_KEY);
    return category;
  }

  async updateCategory(id, data) {
    const category = await menuRepository.findCategoryById(id);
    if (!category) throw new NotFoundError("Category");

    if (data.name && data.name !== category.name) {
      const existing = await menuRepository.findCategoryByName(data.name);
      if (existing) throw new ConflictError(`Category "${data.name}" already exists`);
    }

    const updated = await menuRepository.updateCategory(id, data);
    await cache.del(MENU_CACHE_KEY);
    return updated;
  }

  async deleteCategory(id) {
    const category = await menuRepository.findCategoryById(id);
    if (!category) throw new NotFoundError("Category");
    await menuRepository.deleteCategoryById(id);
    await cache.del(MENU_CACHE_KEY);
  }

  // ── MENU ITEMS ──────────────────────────────────────

  async getAllItems(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip = (page - 1) * limit;

    const { items, total } = await menuRepository.findAllItems({
      skip,
      take: limit,
      categoryId: query.categoryId || null,
      search: query.search || null,
      isAvailable: query.available === "true" ? true : query.available === "false" ? false : undefined,
    });

    return { items, pagination: { page, limit, total } };
  }

  async getItemById(id) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");
    return item;
  }

  async createItem(data, file) {
    // Verify category
    const category = await menuRepository.findCategoryById(data.categoryId);
    if (!category || !category.isActive) throw new NotFoundError("Category");

    let imageUrl = null;
    let imagePublicId = null;

    if (file) {
      const result = await uploadImage(file.path, { folder: "cafe-system/menu" });
      imageUrl = result.url;
      imagePublicId = result.publicId;
      fs.unlink(file.path, () => {});
    }

    const item = await menuRepository.createItem({
      name: data.name,
      categoryId: data.categoryId,
      price: data.price,
      description: data.description || null,
      imageUrl,
      imagePublicId,
      isAvailable: data.isAvailable ?? true,
      tags: data.tags || [],
      variants: data.variants || null,
      addons: data.addons || null,
      sortOrder: data.sortOrder || 0,
    });

    await cache.del(MENU_CACHE_KEY);
    logger.info(`Menu item created: ${data.name}`);
    return item;
  }

  async updateItem(id, data, file) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");

    if (data.categoryId) {
      const category = await menuRepository.findCategoryById(data.categoryId);
      if (!category || !category.isActive) throw new NotFoundError("Category");
    }

    let imageUrl = item.imageUrl;
    let imagePublicId = item.imagePublicId;

    if (file) {
      // Delete old image
      if (item.imagePublicId) {
        await deleteImage(item.imagePublicId).catch(() => {});
      }
      const result = await uploadImage(file.path, { folder: "cafe-system/menu" });
      imageUrl = result.url;
      imagePublicId = result.publicId;
      fs.unlink(file.path, () => {});
    }

    const updated = await menuRepository.updateItem(id, {
      ...(data.name && { name: data.name }),
      ...(data.categoryId && { categoryId: data.categoryId }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.tags && { tags: data.tags }),
      ...(data.variants !== undefined && { variants: data.variants }),
      ...(data.addons !== undefined && { addons: data.addons }),
      ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
      ...(data.isAvailable !== undefined && { isAvailable: data.isAvailable }),
      imageUrl,
      imagePublicId,
    });

    await cache.del(MENU_CACHE_KEY);
    return updated;
  }

  async deleteItem(id) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");

    // Delete image from Cloudinary
    if (item.imagePublicId) {
      await deleteImage(item.imagePublicId).catch(() => {});
    }

    await menuRepository.softDeleteItem(id);
    await cache.del(MENU_CACHE_KEY);
  }

  async toggleAvailability(id) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");
    const updated = await menuRepository.toggleAvailability(id, !item.isAvailable);
    await cache.del(MENU_CACHE_KEY);
    return { id, isAvailable: updated.isAvailable };
  }

  async getPublicMenu() {
    const cached = await cache.get(MENU_CACHE_KEY);
    if (cached) return cached;
    const menu = await menuRepository.findPublicMenu();
    await cache.set(MENU_CACHE_KEY, menu, CACHE_TTL);
    return menu;
  }
}

module.exports = new MenuService();
