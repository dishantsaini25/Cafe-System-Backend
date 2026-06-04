"use strict";

const { z } = require("zod");

// ── Category schemas ─────────────────────────────────────────────────────────

const createCategorySchema = z.object({
  name:        z.string().min(2, "Name must be at least 2 characters").max(100).trim(),
  description: z.string().max(500).optional().nullable(),
  sortOrder:   z.coerce.number().int().min(0).optional().default(0),
});

const updateCategorySchema = createCategorySchema.partial();

// ── Menu Item schemas ─────────────────────────────────────────────────────────
// z.coerce handles multipart/form-data where every field arrives as a string

const createMenuItemSchema = z.object({
  name:        z.string().min(2, "Name must be at least 2 characters").max(200).trim(),
  categoryId:  z.string().uuid("Invalid category ID"),
  // coerce: "150" → 150, "150.50" → 150.50
  price:       z.coerce.number({ invalid_type_error: "Price must be a number" })
                  .positive("Price must be positive")
                  .multipleOf(0.01),
  description: z.string().max(500).optional().nullable(),
  // coerce: "true"/"false" → boolean
  isAvailable: z.union([z.boolean(), z.string()])
                  .transform((v) => v === true || v === "true")
                  .optional()
                  .default(true),
  // sortOrder may come as string from FormData
  sortOrder:   z.coerce.number().int().min(0).optional().default(0),
  tags:        z.any().optional(),   // skip strict validation for FormData
  variants:    z.any().optional().nullable(),
  addons:      z.any().optional().nullable(),
});

const updateMenuItemSchema = z.object({
  name:        z.string().min(2).max(200).trim().optional(),
  categoryId:  z.string().uuid("Invalid category ID").optional(),
  price:       z.coerce.number().positive().multipleOf(0.01).optional(),
  description: z.string().max(500).optional().nullable(),
  isAvailable: z.union([z.boolean(), z.string()])
                  .transform((v) => v === true || v === "true")
                  .optional(),
  sortOrder:   z.coerce.number().int().min(0).optional(),
  tags:        z.any().optional(),
  variants:    z.any().optional().nullable(),
  addons:      z.any().optional().nullable(),
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  createMenuItemSchema,
  updateMenuItemSchema,
};
