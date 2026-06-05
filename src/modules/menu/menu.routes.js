"use strict";

const router = require("express").Router();
const menuController = require("./menu.controller");
const { authenticate, authorize, optionalAuthenticate } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { uploadImage } = require("../../middlewares/upload");
const { auditLog } = require("../../middlewares/auditLog");
const { createCategorySchema, updateCategorySchema, createMenuItemSchema, updateMenuItemSchema } = require("../../validators/menu.validator");

// Public route — for QR scan customers
router.get("/public", menuController.getPublicMenu.bind(menuController));

// Protected routes
router.use(authenticate);

// Categories
router.get("/categories", authorize("MENU", "VIEW"), menuController.getCategories.bind(menuController));
router.post("/categories", authorize("MENU", "CREATE"), validate(createCategorySchema), auditLog("CREATE", "MENU"), menuController.createCategory.bind(menuController));
router.put("/categories/:id", authorize("MENU", "EDIT"), validate(updateCategorySchema), auditLog("UPDATE", "MENU"), menuController.updateCategory.bind(menuController));
router.delete("/categories/:id", authorize("MENU", "DELETE"), auditLog("DELETE", "MENU"), menuController.deleteCategory.bind(menuController));

// Menu Items
router.get("/items", authorize("MENU", "VIEW"), menuController.getItems.bind(menuController));
router.get("/items/:id", authorize("MENU", "VIEW"), menuController.getItemById.bind(menuController));

// POST /items — multer parses multipart FIRST, then Zod validates the parsed body
router.post("/items",
  authorize("MENU", "CREATE"),
  uploadImage.single("image"),
  validate(createMenuItemSchema),
  auditLog("CREATE", "MENU"),
  menuController.createItem.bind(menuController)
);

// PUT /items/:id — same order
router.put("/items/:id",
  authorize("MENU", "EDIT"),
  uploadImage.single("image"),
  validate(updateMenuItemSchema),
  auditLog("UPDATE", "MENU"),
  menuController.updateItem.bind(menuController)
);

router.delete("/items/:id", authorize("MENU", "DELETE"), auditLog("DELETE", "MENU"), menuController.deleteItem.bind(menuController));
router.patch("/items/:id/toggle", authorize("MENU", "EDIT"), menuController.toggleAvailability.bind(menuController));

module.exports = router;
