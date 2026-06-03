"use strict";

const { z } = require("zod");

const createTableSchema = z.object({
  number: z.number().int().positive("Table number must be positive"),
  capacity: z.number().int().min(1).max(50, "Capacity cannot exceed 50"),
  area: z.enum(["INDOOR", "OUTDOOR", "WINDOW", "TERRACE", "PRIVATE"]).default("INDOOR"),
});

const updateTableSchema = createTableSchema.partial();

const updateTableStatusSchema = z.object({
  status: z.enum(["FREE", "OCCUPIED", "RESERVED"]),
});

const linkQrSchema = z.object({
  tableId: z.string().uuid("Invalid table ID"),
  qrCodeId: z.string().min(1, "QR Code ID is required").trim(),
});

module.exports = {
  createTableSchema,
  updateTableSchema,
  updateTableStatusSchema,
  linkQrSchema,
};
