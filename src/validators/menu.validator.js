"use strict";

const { z } = require("zod");

const createCategorySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100).trim(),
  description: z.string().max(500).optional().nullable(),
  sortOrder: z.number().int().min(0).optional().default(0),
});

const updateCategorySchema = createCategorySchema.partial();

const createMenuItemSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(200).trim(),
  categoryId: z.string().uuid("Invalid category ID"),
  price: z.number().positive("Price must be positive").multipleOf(0.01),
  description: z.string().max(500).optional().nullable(),
  isAvailable: z.boolean().optional().default(true),
  tags: z.array(z.string()).optional().default([]),
  variants: z.any().optional().nullable(),
  addons: z.any().optional().nullable(),
  sortOrder: z.number().int().min(0).optional().default(0),
});

const updateMenuItemSchema = createMenuItemSchema.partial().omit({ categoryId: true }).extend({
  categoryId: z.string().uuid().optional(),
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  createMenuItemSchema,
  updateMenuItemSchema,
};
