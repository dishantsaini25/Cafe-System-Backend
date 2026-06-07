"use strict";

const menuRepository = require("./menu.repository");
const { uploadImage, deleteImage } = require("../../config/cloudinary");
const { NotFoundError, ConflictError } = require("../../utils/errors");
const { cache }  = require("../../config/redis");
const { notifyRoles } = require("../../helpers/notificationCreator");
const logger = require("../../config/logger");
const fs     = require("fs");

const MENU_CACHE_KEY = "public_menu";
const CACHE_TTL      = 120;

class MenuService {
  // ── CATEGORIES ──────────────────────────────────────────────────────────────

  async getAllCategories() {
    const cats = await menuRepository.findAllCategories();
    return cats.map((c) => ({ ...c, itemCount: c._count?.menuItems || 0, _count: undefined }));
  }

  async createCategory(data) {
    const existing = await menuRepository.findCategoryByName(data.name);
    if (existing && existing.isActive) throw new ConflictError(`Category "${data.name}" already exists`);
    const category = await menuRepository.createCategory(data);
    await cache.del(MENU_CACHE_KEY);

    notifyRoles(["Super Admin", "Manager"], {
      type: "SYSTEM_ALERT", title: "Menu Category Added",
      message: `Category "${data.name}" has been added to the menu.`,
      metadata: { categoryId: category.id, name: data.name },
    }).catch(() => {});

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

    notifyRoles(["Super Admin", "Manager"], {
      type: "SYSTEM_ALERT", title: "Menu Category Removed",
      message: `Category "${category.name}" has been removed from the menu.`,
      metadata: { categoryId: id, name: category.name },
    }).catch(() => {});
  }

  // ── MENU ITEMS ───────────────────────────────────────────────────────────────

  async getAllItems(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip  = (page - 1) * limit;
    const { items, total } = await menuRepository.findAllItems({
      skip, take: limit,
      categoryId:  query.categoryId || null,
      search:      query.search     || null,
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
    const category = await menuRepository.findCategoryById(data.categoryId);
    if (!category || !category.isActive) throw new NotFoundError("Category");

    // ── Cloudinary config check ───────────────────────────────────────────────
    const cloudinaryConfigured =
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_CLOUD_NAME !== "your_cloud_name" &&
      process.env.CLOUDINARY_API_KEY    &&
      process.env.CLOUDINARY_API_KEY    !== "your_api_key";

    let imageUrl = null, imagePublicId = null;
    if (file) {
      if (!cloudinaryConfigured) {
        logger.warn("Image upload skipped — Cloudinary credentials not set in .env");
        // Don't fail the whole request — just skip image
      } else {
        try {
          const source = file.buffer ? file : file.path;
          const r = await uploadImage(source, { folder: "cafe-system/menu" });
          imageUrl      = r.url;
          imagePublicId = r.publicId;
          logger.info(`Image uploaded: ${imageUrl}`);
        } catch (imgErr) {
          logger.warn(`Image upload failed: ${imgErr.message}`);
          // Don't fail the item creation — save without image
        } finally {
          if (file.path) fs.unlink(file.path, () => {});
        }
      }
    }

    const item = await menuRepository.createItem({
      name: data.name, categoryId: data.categoryId,
      price: parseFloat(data.price),
      description: data.description || null, imageUrl, imagePublicId,
      isAvailable: data.isAvailable === false ? false : true,
      tags: Array.isArray(data.tags) ? data.tags : [],
      variants: data.variants || null, addons: data.addons || null,
      sortOrder: parseInt(data.sortOrder) || 0,
    });

    await cache.del(MENU_CACHE_KEY);

    notifyRoles(["Super Admin", "Manager"], {
      type: "SYSTEM_ALERT", title: "Menu Item Added",
      message: `"${data.name}" (${category.name}) added to the menu at ₹${data.price}.`,
      metadata: { itemId: item.id, name: data.name, category: category.name, price: data.price },
    }).catch(() => {});

    logger.info(`Menu item created: ${data.name}`);
    return item;
  }

  async updateItem(id, data, file) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");
    if (data.categoryId) {
      const cat = await menuRepository.findCategoryById(data.categoryId);
      if (!cat || !cat.isActive) throw new NotFoundError("Category");
    }

    let imageUrl = item.imageUrl, imagePublicId = item.imagePublicId;
    if (file) {
      const cloudinaryConfigured =
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_CLOUD_NAME !== "your_cloud_name" &&
        process.env.CLOUDINARY_API_KEY    &&
        process.env.CLOUDINARY_API_KEY    !== "your_api_key";

      if (!cloudinaryConfigured) {
        logger.warn("Image upload skipped — Cloudinary credentials not set in .env");
      } else {
        try {
          if (item.imagePublicId) await deleteImage(item.imagePublicId).catch(() => {});
          const source = file.buffer ? file : file.path;
          const r = await uploadImage(source, { folder: "cafe-system/menu" });
          imageUrl      = r.url;
          imagePublicId = r.publicId;
        } catch (imgErr) {
          logger.warn(`Image upload failed: ${imgErr.message}`);
        } finally {
          if (file.path) fs.unlink(file.path, () => {});
        }
      }
    }

    const updated = await menuRepository.updateItem(id, {
      ...(data.name       !== undefined && { name: data.name }),
      ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
      ...(data.price      !== undefined && { price: data.price }),
      ...(data.description!== undefined && { description: data.description }),
      ...(data.isAvailable!== undefined && { isAvailable: data.isAvailable }),
      ...(data.tags       !== undefined && { tags: data.tags }),
      ...(data.variants   !== undefined && { variants: data.variants }),
      ...(data.addons     !== undefined && { addons: data.addons }),
      ...(data.sortOrder  !== undefined && { sortOrder: data.sortOrder }),
      imageUrl, imagePublicId,
    });

    await cache.del(MENU_CACHE_KEY);
    return updated;
  }

  async deleteItem(id) {
    const item = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");
    if (item.imagePublicId) await deleteImage(item.imagePublicId).catch(() => {});
    await menuRepository.softDeleteItem(id);
    await cache.del(MENU_CACHE_KEY);

    notifyRoles(["Super Admin", "Manager"], {
      type: "SYSTEM_ALERT", title: "Menu Item Removed",
      message: `"${item.name}" has been removed from the menu.`,
      metadata: { itemId: id, name: item.name },
    }).catch(() => {});
  }

  async toggleAvailability(id) {
    const item    = await menuRepository.findItemById(id);
    if (!item) throw new NotFoundError("Menu item");
    const updated = await menuRepository.toggleAvailability(id, !item.isAvailable);
    await cache.del(MENU_CACHE_KEY);

    if (!updated.isAvailable) {
      // Notify when item goes unavailable (kitchen needs to know)
      notifyRoles(["Super Admin", "Manager", "Kitchen Staff"], {
        type: "SYSTEM_ALERT", title: "Menu Item Unavailable",
        message: `"${item.name}" has been marked as unavailable.`,
        metadata: { itemId: id, name: item.name },
      }).catch(() => {});
    }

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
