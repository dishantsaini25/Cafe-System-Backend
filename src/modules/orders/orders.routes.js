"use strict";

const router = require("express").Router();
const ordersController       = require("./orders.controller");
const ordersPublicController = require("./orders.public.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { auditLog } = require("../../middlewares/auditLog");
const { createOrderSchema, updateOrderStatusSchema } = require("../../validators/order.validator");
const { createPublicOrderSchema } = require("../../validators/order.public.validator");

// ── PUBLIC routes (no auth — QR customer) ────────────────────────────────────
router.post(
  "/public",
  validate(createPublicOrderSchema),
  ordersPublicController.createPublicOrder.bind(ordersPublicController)
);
router.get(
  "/public/history",
  ordersPublicController.getOrdersByEmail.bind(ordersPublicController)
);
router.get(
  "/public/:orderNumber/status",
  ordersPublicController.getPublicOrderStatus.bind(ordersPublicController)
);

// ── Protected routes ──────────────────────────────────────────────────────────
router.use(authenticate);

router.get("/live", authorize("ORDERS", "VIEW"), ordersController.getLiveOrders.bind(ordersController));
router.get("/by-phone/:phone", authorize("ORDERS", "VIEW"), ordersController.getByPhone.bind(ordersController));
router.get("/", authorize("ORDERS", "VIEW"), ordersController.getAll.bind(ordersController));
router.get("/:id", authorize("ORDERS", "VIEW"), ordersController.getById.bind(ordersController));
router.get("/:id/timeline", authorize("ORDERS", "VIEW"), ordersController.getTimeline.bind(ordersController));
router.post("/", authorize("ORDERS", "CREATE"), validate(createOrderSchema), auditLog("CREATE", "ORDERS"), ordersController.create.bind(ordersController));
router.patch("/:id/status", authorize("ORDERS", "EDIT"), validate(updateOrderStatusSchema), ordersController.updateStatus.bind(ordersController));
router.delete("/:id", authorize("ORDERS", "EDIT"), auditLog("UPDATE", "ORDERS"), ordersController.cancel.bind(ordersController));

module.exports = router;
