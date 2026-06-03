"use strict";

const router = require("express").Router();
const ctrl   = require("./notifications.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { notificationSettingsSchema } = require("../../validators/settings.validator");

router.use(authenticate);

router.get("/",              ctrl.getAll.bind(ctrl));
router.get("/recent",        ctrl.getRecent.bind(ctrl));
router.get("/login-logs",    authorize("NOTIFICATIONS", "VIEW"), ctrl.getLoginLogs.bind(ctrl));
router.get("/alerts",        ctrl.getSystemAlerts.bind(ctrl));
router.get("/settings",      authorize("SETTINGS", "VIEW"),      ctrl.getSettings.bind(ctrl));
router.put("/settings",      authorize("SETTINGS", "EDIT"),      validate(notificationSettingsSchema), ctrl.updateSettings.bind(ctrl));
router.post("/test",         ctrl.sendTest.bind(ctrl));
router.patch("/:id/read",    ctrl.markRead.bind(ctrl));
router.patch("/read-all",    ctrl.markAllRead.bind(ctrl));

module.exports = router;
