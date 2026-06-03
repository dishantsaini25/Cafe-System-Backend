"use strict";

const { z } = require("zod");

const orderItemSchema = z.object({
  menuItemId: z.string().uuid("Invalid menu item ID"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(50),
  notes: z.string().max(500).optional().nullable(),
});

const createOrderSchema = z.object({
  tableId: z.string().uuid("Invalid table ID"),
  customerName: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  items: z.array(orderItemSchema).min(1, "Order must have at least one item"),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "IN_KITCHEN", "READY", "SERVED", "CANCELLED"]),
  note: z.string().max(500).optional().nullable(),
});

const updateOrderItemsSchema = z.object({
  items: z.array(orderItemSchema).min(1),
  notes: z.string().max(500).optional().nullable(),
});

module.exports = {
  createOrderSchema,
  updateOrderStatusSchema,
  updateOrderItemsSchema,
};
