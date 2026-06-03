"use strict";

const router = require("express").Router();
const settingsController = require("./settings.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { auditLog } = require("../../middlewares/auditLog");
const {
  cafeSettingsSchema,
  billingSettingsSchema,
  printerSettingsSchema,
  notificationSettingsSchema,
} = require("../../validators/settings.validator");

router.use(authenticate);

router.get("/cafe",          authorize("SETTINGS", "VIEW"),  settingsController.getCafe.bind(settingsController));
router.put("/cafe",          authorize("SETTINGS", "EDIT"),  validate(cafeSettingsSchema),         auditLog("UPDATE", "SETTINGS"), settingsController.updateCafe.bind(settingsController));
router.get("/billing",       authorize("SETTINGS", "VIEW"),  settingsController.getBilling.bind(settingsController));
router.put("/billing",       authorize("SETTINGS", "EDIT"),  validate(billingSettingsSchema),      auditLog("UPDATE", "SETTINGS"), settingsController.updateBilling.bind(settingsController));
router.get("/printer",       authorize("SETTINGS", "VIEW"),  settingsController.getPrinter.bind(settingsController));
router.put("/printer",       authorize("SETTINGS", "EDIT"),  validate(printerSettingsSchema),      auditLog("UPDATE", "SETTINGS"), settingsController.updatePrinter.bind(settingsController));
router.get("/notifications", authorize("SETTINGS", "VIEW"),  settingsController.getNotifications.bind(settingsController));
router.put("/notifications", authorize("SETTINGS", "EDIT"),  validate(notificationSettingsSchema), auditLog("UPDATE", "SETTINGS"), settingsController.updateNotifications.bind(settingsController));

module.exports = router;
