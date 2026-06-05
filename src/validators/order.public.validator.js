"use strict";

const { z } = require("zod");

/**
 * Validator for customer QR-based order placement.
 * tableId  — the UUID of the table (from QR validation response)
 * qrCodeId — the unique QR identifier (from the URL param ?qr=...)
 * items    — at least one item with menuItemId + quantity
 */
const createPublicOrderSchema = z.object({
  tableId:      z.string().uuid("Invalid table ID"),
  qrCodeId:     z.string().min(1, "QR code ID is required"),
  customerName: z.string().max(100).optional().nullable(),
  notes:        z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid("Invalid menu item ID"),
        quantity:   z.number().int().min(1).max(50),
        notes:      z.string().max(500).optional().nullable(),
      })
    )
    .min(1, "Order must have at least one item"),
});

module.exports = { createPublicOrderSchema };
