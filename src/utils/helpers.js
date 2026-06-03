"use strict";

const dayjs = require("dayjs");
const crypto = require("crypto");

/**
 * Generate unique order number: ORD-YYYYMMDD-XXXX
 */
function generateOrderNumber() {
  const date = dayjs().format("YYYYMMDD");
  const random = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${date}-${random}`;
}

/**
 * Generate unique bill number: BILL-YYYYMMDD-XXXX
 */
function generateBillNumber() {
  const date = dayjs().format("YYYYMMDD");
  const random = Math.floor(1000 + Math.random() * 9000);
  return `BILL-${date}-${random}`;
}

/**
 * Generate unique invoice number: INV-YYYYMMDD-XXXX
 */
function generateInvoiceNumber() {
  const date = dayjs().format("YYYYMMDD");
  const random = Math.floor(1000 + Math.random() * 9000);
  return `INV-${date}-${random}`;
}

/**
 * Generate secure random token
 */
function generateSecureToken() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Calculate GST (CGST + SGST each = percentage/2)
 */
function calculateGST(subtotal, gstPercentage = 5) {
  const total = parseFloat(subtotal);
  const taxAmount = (total * gstPercentage) / 100;
  const cgst = taxAmount / 2;
  const sgst = taxAmount / 2;
  return {
    cgst: parseFloat(cgst.toFixed(2)),
    sgst: parseFloat(sgst.toFixed(2)),
    totalTax: parseFloat(taxAmount.toFixed(2)),
    grandTotal: parseFloat((total + taxAmount).toFixed(2)),
  };
}

/**
 * Paginate date filter
 */
function getDateFilter(filter) {
  const now = new Date();
  if (filter === "day") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { gte: start };
  }
  if (filter === "weekly") {
    const start = new Date(now);
    start.setDate(now.getDate() - 7);
    return { gte: start };
  }
  if (filter === "monthly") {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 1);
    return { gte: start };
  }
  return undefined;
}

/**
 * Sanitize and format phone number
 */
function formatPhone(phone) {
  if (!phone) return null;
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 10) return `+91${cleaned}`;
  if (cleaned.startsWith("91") && cleaned.length === 12) return `+${cleaned}`;
  return phone;
}

/**
 * Remove sensitive fields from user object
 */
function sanitizeUser(user) {
  const {
    password,
    passwordResetToken,
    passwordResetExpiry,
    emailVerificationToken,
    loginAttempts,
    lockedUntil,
    ...sanitized
  } = user;
  return sanitized;
}

/**
 * Build order status timeline entry
 */
function buildTimelineEntry(status, userId, note = null) {
  return {
    status,
    timestamp: new Date().toISOString(),
    updatedBy: userId,
    note,
  };
}

module.exports = {
  generateOrderNumber,
  generateBillNumber,
  generateInvoiceNumber,
  generateSecureToken,
  calculateGST,
  getDateFilter,
  formatPhone,
  sanitizeUser,
  buildTimelineEntry,
};
