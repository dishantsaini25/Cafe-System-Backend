"use strict";

const { z } = require("zod");

const createRoleSchema = z.object({
  name: z.string().min(2, "Role name must be at least 2 characters").max(50).trim(),
  description: z.string().max(200).optional().nullable(),
  permissionIds: z.array(z.string().uuid()).min(1, "At least one permission is required"),
});

const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).trim().optional(),
  description: z.string().max(200).optional().nullable(),
  permissionIds: z.array(z.string().uuid()).min(1).optional(),
});

module.exports = { createRoleSchema, updateRoleSchema };
