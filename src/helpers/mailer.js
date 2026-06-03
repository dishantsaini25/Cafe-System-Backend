"use strict";

const nodemailer = require("nodemailer");
const logger = require("../config/logger");

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT) || 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return transporter;
}

async function sendMail({ to, subject, html, attachments = [] }) {
  try {
    if (!process.env.SMTP_USER || process.env.SMTP_USER === "your_email@gmail.com") {
      logger.warn(`[EMAIL SKIP] Would send to ${to}: ${subject}`);
      return;
    }
    const info = await getTransporter().sendMail({
      from: process.env.SMTP_FROM || `"Cafe System" <noreply@cafesystem.com>`,
      to,
      subject,
      html,
      attachments,
    });
    logger.info(`Email sent to ${to}: ${info.messageId}`);
    return info;
  } catch (err) {
    logger.error(`Email failed to ${to}: ${err.message}`);
    // Don't throw — email failures are non-fatal
  }
}

async function sendPasswordResetEmail(to, name, resetUrl) {
  return sendMail({
    to,
    subject: "Reset Your Password — Cafe System",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #d97706;">Cafe System — Password Reset</h2>
        <p>Hi <strong>${name}</strong>,</p>
        <p>You requested a password reset. Click the button below to reset your password.</p>
        <a href="${resetUrl}" style="display:inline-block;background:#d97706;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;margin:16px 0;">
          Reset Password
        </a>
        <p>This link expires in <strong>1 hour</strong>.</p>
        <p>If you didn't request this, please ignore this email.</p>
        <hr/>
        <small style="color:#666;">Cafe Management System</small>
      </div>
    `,
  });
}

async function sendWelcomeEmail(to, name, tempPassword) {
  return sendMail({
    to,
    subject: "Welcome to Cafe System — Your Account Details",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #d97706;">Welcome to Cafe System!</h2>
        <p>Hi <strong>${name}</strong>,</p>
        <p>Your staff account has been created. Here are your login details:</p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;">
          <p><strong>Email:</strong> ${to}</p>
          <p><strong>Temporary Password:</strong> <code style="background:#fee2e2;padding:2px 6px;border-radius:4px;">${tempPassword}</code></p>
        </div>
        <p>Please change your password after first login.</p>
        <a href="${process.env.FRONTEND_URL}/login" style="display:inline-block;background:#d97706;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;">
          Login Now
        </a>
      </div>
    `,
  });
}

async function sendInvoiceEmail(to, invoice, pdfBuffer) {
  return sendMail({
    to,
    subject: `Invoice ${invoice.invoiceNumber} — Cafe System`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #d97706;">Your Invoice</h2>
        <p>Thank you for visiting! Please find your invoice attached.</p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;">
          <p><strong>Invoice No:</strong> ${invoice.invoiceNumber}</p>
          <p><strong>Total:</strong> ₹${invoice.total}</p>
          <p><strong>Date:</strong> ${new Date(invoice.createdAt).toLocaleDateString()}</p>
        </div>
        <p>We hope to see you again!</p>
      </div>
    `,
    attachments: pdfBuffer
      ? [{ filename: `${invoice.invoiceNumber}.pdf`, content: pdfBuffer, contentType: "application/pdf" }]
      : [],
  });
}

module.exports = { sendMail, sendPasswordResetEmail, sendWelcomeEmail, sendInvoiceEmail };
