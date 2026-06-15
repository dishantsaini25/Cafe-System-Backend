"use strict";

const { z } = require("zod");

const createBillSchema = z.object({
  orderId:       z.string().uuid("Invalid order ID"),
  paymentMode:   z.enum(["CASH", "CARD", "UPI", "WALLET"]),
  discount:      z.number().min(0).max(100).optional().default(0),
  serviceCharge: z.number().min(0).optional().default(0),
  // Add-on items: cigarettes, water bottles, etc. not in the menu
  addOnItems: z.array(z.object({
    name:  z.string().min(1).max(100),
    price: z.number().positive(),
    quantity: z.number().int().min(1).max(50).default(1),
  })).optional().default([]),
});

const splitBillSchema = z.object({
  orderId: z.string().uuid("Invalid order ID"),
  splits: z.array(z.object({
    paymentMode: z.enum(["CASH", "CARD", "UPI", "WALLET"]),
    amount: z.number().positive(),
  })).min(2, "Split bill requires at least 2 payment modes"),
});

module.exports = { createBillSchema, splitBillSchema };
