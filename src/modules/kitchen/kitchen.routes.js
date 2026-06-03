"use strict";

const router = require("express").Router();
const kitchenController = require("./kitchen.controller");
const { authenticate, authorize } = require("../../middlewares/auth");

router.use(authenticate);

// Kitchen staff can VIEW orders, and move CONFIRMED→IN_KITCHEN and IN_KITCHEN→READY
router.get("/orders", authorize("KITCHEN", "VIEW"), kitchenController.getOrders.bind(kitchenController));
router.patch("/:id/accept", authorize("KITCHEN", "EDIT"), kitchenController.acceptOrder.bind(kitchenController));
router.patch("/:id/ready", authorize("KITCHEN", "EDIT"), kitchenController.markReady.bind(kitchenController));

module.exports = router;
