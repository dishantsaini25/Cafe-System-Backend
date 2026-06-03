"use strict";

const router = require("express").Router();
const usersController = require("./users.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { uploadImage } = require("../../middlewares/upload");
const { auditLog } = require("../../middlewares/auditLog");
const { createUserSchema, updateUserSchema } = require("../../validators/user.validator");
const { z } = require("zod");

router.use(authenticate);

router.get("/", authorize("STAFF", "VIEW"), usersController.getAll.bind(usersController));
router.get("/:id", authorize("STAFF", "VIEW"), usersController.getById.bind(usersController));
router.post("/", authorize("STAFF", "CREATE"), validate(createUserSchema), auditLog("CREATE", "STAFF"), usersController.create.bind(usersController));
router.put("/:id", authorize("STAFF", "EDIT"), validate(updateUserSchema), auditLog("UPDATE", "STAFF"), usersController.update.bind(usersController));
router.delete("/:id", authorize("STAFF", "DELETE"), auditLog("DELETE", "STAFF"), usersController.delete.bind(usersController));
router.patch("/:id/status", authorize("STAFF", "EDIT"), validate(z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) })), usersController.updateStatus.bind(usersController));
router.patch("/:id/role", authorize("STAFF", "EDIT"), validate(z.object({ roleId: z.string().uuid() })), auditLog("ROLE_CHANGE", "STAFF"), usersController.updateRole.bind(usersController));
router.post("/:id/avatar", authorize("STAFF", "EDIT"), uploadImage.single("avatar"), usersController.uploadAvatar.bind(usersController));

module.exports = router;
