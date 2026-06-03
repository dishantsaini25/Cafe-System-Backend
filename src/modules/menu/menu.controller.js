"use strict";

const menuService = require("./menu.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class MenuController {
  // Categories
  async getCategories(req, res) {
    const cats = await menuService.getAllCategories();
    return successResponse(res, cats, "Categories retrieved");
  }
  async createCategory(req, res) {
    const cat = await menuService.createCategory(req.body);
    return successResponse(res, cat, "Category created", 201);
  }
  async updateCategory(req, res) {
    const cat = await menuService.updateCategory(req.params.id, req.body);
    return successResponse(res, cat, "Category updated");
  }
  async deleteCategory(req, res) {
    await menuService.deleteCategory(req.params.id);
    return successResponse(res, null, "Category deleted");
  }

  // Menu Items
  async getItems(req, res) {
    const result = await menuService.getAllItems(req.query);
    return paginatedResponse(res, result.items, result.pagination, "Menu items retrieved");
  }
  async getItemById(req, res) {
    const item = await menuService.getItemById(req.params.id);
    return successResponse(res, item, "Menu item retrieved");
  }
  async createItem(req, res) {
    const item = await menuService.createItem(req.body, req.file);
    return successResponse(res, item, "Menu item created", 201);
  }
  async updateItem(req, res) {
    const item = await menuService.updateItem(req.params.id, req.body, req.file);
    return successResponse(res, item, "Menu item updated");
  }
  async deleteItem(req, res) {
    await menuService.deleteItem(req.params.id);
    return successResponse(res, null, "Menu item deleted");
  }
  async toggleAvailability(req, res) {
    const result = await menuService.toggleAvailability(req.params.id);
    return successResponse(res, result, `Item ${result.isAvailable ? "enabled" : "disabled"}`);
  }
  async getPublicMenu(req, res) {
    const menu = await menuService.getPublicMenu();
    return successResponse(res, menu, "Menu retrieved");
  }
}

module.exports = new MenuController();
