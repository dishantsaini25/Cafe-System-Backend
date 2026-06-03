"use strict";

const router = require("express").Router();
const billingController = require("./billing.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { auditLog } = require("../../middlewares/auditLog");
const { createBillSchema } = require("../../validators/billing.validator");

router.use(authenticate);

router.get("/", authorize("BILLING", "VIEW"), billingController.getAll.bind(billingController));
router.get("/:id", authorize("BILLING", "VIEW"), billingController.getById.bind(billingController));
router.post("/", authorize("BILLING", "CREATE"), validate(createBillSchema), auditLog("CREATE", "BILLING"), billingController.create.bind(billingController));

module.exports = router;
