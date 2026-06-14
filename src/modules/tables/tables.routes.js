"use strict";

const router = require("express").Router();
const tablesController = require("./tables.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { auditLog } = require("../../middlewares/auditLog");
const { createTableSchema, updateTableSchema, updateTableStatusSchema, linkQrSchema } = require("../../validators/table.validator");

// Public routes (customer — no auth)
router.get("/qr/:qrCodeId", tablesController.validateQr.bind(tablesController));
router.post("/check-in",    tablesController.checkIn.bind(tablesController));

router.use(authenticate);

router.get("/", authorize("TABLES", "VIEW"), tablesController.getAll.bind(tablesController));
router.get("/:id", authorize("TABLES", "VIEW"), tablesController.getById.bind(tablesController));
router.post("/", authorize("TABLES", "CREATE"), validate(createTableSchema), auditLog("CREATE", "TABLES"), tablesController.create.bind(tablesController));
router.put("/:id", authorize("TABLES", "EDIT"), validate(updateTableSchema), auditLog("UPDATE", "TABLES"), tablesController.update.bind(tablesController));
router.delete("/:id", authorize("TABLES", "DELETE"), auditLog("DELETE", "TABLES"), tablesController.delete.bind(tablesController));
router.patch("/:id/status", authorize("TABLES", "EDIT"), validate(updateTableStatusSchema), tablesController.updateStatus.bind(tablesController));
// Admin: clear table session (check-out)
router.post("/:id/checkout", authorize("TABLES", "EDIT"), auditLog("UPDATE", "TABLES"), tablesController.checkOut.bind(tablesController));
router.post("/:id/qr", authorize("TABLES", "EDIT"), tablesController.regenerateQr.bind(tablesController));
router.get("/:id/qr/download", authorize("TABLES", "VIEW"), tablesController.downloadQrPdf.bind(tablesController));
router.post("/link-qr", authorize("TABLES", "EDIT"), validate(linkQrSchema), tablesController.linkQr.bind(tablesController));

module.exports = router;
