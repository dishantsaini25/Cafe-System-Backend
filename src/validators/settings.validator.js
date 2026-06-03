"use strict";

const { z } = require("zod");

const cafeSettingsSchema = z.object({
  name: z.string().min(2).max(200).trim(),
  gstin: z.string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid GSTIN format")
    .optional()
    .nullable(),
  email: z.string().email().toLowerCase().trim(),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Invalid Indian mobile number"),
  address: z.string().min(5).max(500).trim(),
  openTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format HH:MM"),
  closeTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format HH:MM"),
});

const billingSettingsSchema = z.object({
  gstPercentage: z.number().min(0).max(28),
  currency: z.enum(["INR", "USD"]).default("INR"),
  serviceChargePercentage: z.number().min(0).max(30).optional().default(0),
  discountEnabled: z.boolean().optional().default(true),
});

const printerSettingsSchema = z.object({
  printerIp: z.string().optional().nullable(),
  printerName: z.string().optional().nullable(),
  defaultCopies: z.number().int().min(1).max(5).default(1),
  autoPrintKOT: z.boolean().default(true),
  paperWidth: z.enum(["58mm", "80mm"]).default("80mm"),
});

const notificationSettingsSchema = z.object({
  smsEnabled: z.boolean().default(false),
  emailEnabled: z.boolean().default(true),
  whatsappEnabled: z.boolean().default(false),
});

module.exports = {
  cafeSettingsSchema,
  billingSettingsSchema,
  printerSettingsSchema,
  notificationSettingsSchema,
};
