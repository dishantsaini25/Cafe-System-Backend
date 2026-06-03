"use strict";

const { z } = require("zod");

const createUserSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100).trim(),
  email: z.string().email("Invalid email").toLowerCase().trim(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters"),
  roleId: z.string().uuid("Invalid role ID"),
  phone: z.string().optional().nullable(),
  dutyTime: z.string().optional().nullable(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  phone: z.string().optional().nullable(),
  dutyTime: z.string().optional().nullable(),
  roleId: z.string().uuid().optional(),
  password: z.string().min(6).optional(),
});

const updatePasswordSchema = z.object({
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must contain uppercase")
    .regex(/[0-9]/, "Must contain a number"),
});

module.exports = { createUserSchema, updateUserSchema, updatePasswordSchema };
