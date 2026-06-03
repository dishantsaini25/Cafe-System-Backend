"use strict";

const router = require("express").Router();
const rolesController = require("./roles.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { auditLog } = require("../../middlewares/auditLog");
const { createRoleSchema, updateRoleSchema } = require("../../validators/role.validator");

router.use(authenticate);

router.get("/permissions", authorize("ROLES", "VIEW"), rolesController.getPermissions.bind(rolesController));
router.get("/", authorize("ROLES", "VIEW"), rolesController.getAll.bind(rolesController));
router.get("/:id", authorize("ROLES", "VIEW"), rolesController.getById.bind(rolesController));
router.post("/", authorize("ROLES", "CREATE"), validate(createRoleSchema), auditLog("CREATE", "ROLES"), rolesController.create.bind(rolesController));
router.put("/:id", authorize("ROLES", "EDIT"), validate(updateRoleSchema), auditLog("UPDATE", "ROLES"), rolesController.update.bind(rolesController));
router.delete("/:id", authorize("ROLES", "DELETE"), auditLog("DELETE", "ROLES"), rolesController.delete.bind(rolesController));

module.exports = router;
