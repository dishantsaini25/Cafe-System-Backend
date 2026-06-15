"use strict";

const { z } = require("zod");

/**
 * Validator for customer QR-based order placement.
 * tableId      — the UUID of the table (from QR validation response)
 * qrCodeId     — the unique QR identifier (from the URL param ?qr=...)
 * customerName — guest name for billing
 * customerPhone— guest mobile number for WhatsApp tracking
 * memberCount  — number of members at the table
 * items        — at least one item with menuItemId + quantity
 */
const createPublicOrderSchema = z.object({
  tableId:       z.string().uuid("Invalid table ID"),
  qrCodeId:      z.string().min(1, "QR code ID is required"),
  sessionId:     z.string().min(1, "Session ID is required"),
  customerName:  z.string().min(1, "Name is required").max(100),
  customerPhone: z.string().regex(/^\+?[0-9]{10,15}$/, "Enter a valid mobile number").optional().nullable(),
  customerEmail: z.string().email("Enter a valid email address").optional().nullable(),
  memberCount:   z.number().int().min(1).max(20).default(1),
  notes:         z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid("Invalid menu item ID"),
        quantity:   z.number().int().min(1).max(50),
        notes:      z.string().max(500).optional().nullable(),
      })
    )
    .min(1, "Order must have at least one item"),
}).refine(
  data => data.customerPhone || data.customerEmail,
  { message: "Please provide either a mobile number or email address for order tracking", path: ["customerContact"] }
);

module.exports = { createPublicOrderSchema };
