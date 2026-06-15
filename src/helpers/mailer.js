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
/**
 * Send order confirmation email to customer after QR order placement.
 * Contains: order summary, tracking link, reorder (menu) link.
 */
async function sendOrderConfirmationEmail({
  to, customerName, orderNumber, tableNumber,
  itemSummary, total, estimatedTime,
  trackingUrl, menuUrl,
}) {
  return sendMail({
    to,
    subject: `🐱 Order Confirmed — Beanstalk Cat Café #${orderNumber}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
      <body style="margin:0;padding:0;background:#0a0603;font-family:'Segoe UI',Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;padding:24px 16px;">

          <!-- Header -->
          <div style="text-align:center;padding:32px 0 24px;">
            <div style="font-size:48px;margin-bottom:8px;">🐱</div>
            <h1 style="color:#f5efe6;font-size:24px;font-weight:700;margin:0;">Beanstalk Cat Café</h1>
            <p style="color:#a89070;font-size:13px;margin:4px 0 0;">Jaipur, Rajasthan</p>
          </div>

          <!-- Order card -->
          <div style="background:linear-gradient(145deg,rgba(45,20,6,0.9),rgba(20,10,3,0.95));border:1px solid rgba(201,146,42,0.25);border-radius:20px;padding:24px;margin-bottom:16px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid rgba(201,146,42,0.15);">
              <div>
                <p style="color:#a89070;font-size:11px;text-transform:uppercase;letter-spacing:2px;margin:0 0 4px;">Order Confirmed ✅</p>
                <h2 style="color:#f5efe6;font-size:20px;font-weight:700;margin:0;">#${orderNumber}</h2>
              </div>
              <div style="text-align:right;">
                <p style="color:#a89070;font-size:12px;margin:0 0 2px;">Table</p>
                <p style="color:#f5efe6;font-size:16px;font-weight:700;margin:0;">${tableNumber}</p>
              </div>
            </div>

            <p style="color:#f5efe6;font-size:14px;margin:0 0 12px;">Hi <strong>${customerName}</strong>! Your order is being prepared 🍽</p>

            <div style="background:rgba(255,255,255,0.04);border-radius:12px;padding:14px;margin-bottom:16px;">
              <p style="color:#a89070;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;margin:0 0 8px;">Items Ordered</p>
              <p style="color:#f5efe6;font-size:13px;margin:0;line-height:1.6;">${itemSummary.replace(/,/g, "<br>")}</p>
            </div>

            <div style="display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid rgba(201,146,42,0.15);">
              <div>
                <p style="color:#a89070;font-size:11px;margin:0 0 2px;">Total</p>
                <p style="color:#e8b86d;font-size:20px;font-weight:700;margin:0;">₹${total}</p>
              </div>
              <div style="text-align:right;">
                <p style="color:#a89070;font-size:11px;margin:0 0 2px;">Est. Time</p>
                <p style="color:#f5efe6;font-size:16px;font-weight:600;margin:0;">~${estimatedTime} min</p>
              </div>
            </div>
          </div>

          <!-- Track button -->
          <div style="text-align:center;margin-bottom:12px;">
            <a href="${trackingUrl}"
              style="display:inline-block;background:linear-gradient(135deg,#d4622a,#f08050);color:white;text-decoration:none;padding:14px 32px;border-radius:50px;font-weight:700;font-size:15px;box-shadow:0 4px 20px rgba(212,98,42,0.45);">
              📍 Track Your Order Live
            </a>
          </div>

          <!-- Reorder / Menu button -->
          <div style="text-align:center;margin-bottom:24px;">
            <a href="${menuUrl}"
              style="display:inline-block;background:rgba(255,255,255,0.08);color:#e8b86d;text-decoration:none;padding:12px 28px;border-radius:50px;font-weight:600;font-size:14px;border:1px solid rgba(201,146,42,0.3);">
              ☕ Order More Items
            </a>
          </div>

          <!-- Note about session -->
          <div style="background:rgba(58,107,70,0.12);border:1px solid rgba(90,156,106,0.25);border-radius:14px;padding:14px;margin-bottom:24px;">
            <p style="color:#5a9c6a;font-size:12px;font-weight:600;margin:0 0 4px;">📱 Order More Anytime</p>
            <p style="color:#a89070;font-size:12px;margin:0;line-height:1.6;">
              Your table session is active. Click "Order More Items" above to add more to your order while you're at the table.
              The link expires when your table session is cleared by staff.
            </p>
          </div>

          <!-- Footer -->
          <div style="text-align:center;padding-top:16px;border-top:1px solid rgba(201,146,42,0.1);">
            <p style="color:#7c4a1e;font-size:11px;margin:0;">Beanstalk Cat Café · Gandhi Path, Jaipur · +91 8058824521</p>
            <p style="color:#3d2009;font-size:10px;margin:6px 0 0;">© 2025 Beanstalk. This email was sent because you placed an order with us.</p>
          </div>
        </div>
      </body>
      </html>
    `,
  });
}

/**
 * Send "order ready" notification email to customer.
 */
async function sendOrderReadyEmail({ to, customerName, orderNumber, tableNumber }) {
  return sendMail({
    to,
    subject: `🔔 Your Order is Ready! — Beanstalk Cat Café`,
    html: `
      <div style="max-width:480px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;background:#0a0603;color:#f5efe6;border-radius:16px;">
        <div style="text-align:center;margin-bottom:24px;">
          <div style="font-size:56px;margin-bottom:8px;">🔔</div>
          <h2 style="color:#f5efe6;margin:0;">Your Order is Ready!</h2>
          <p style="color:#a89070;margin:4px 0 0;">Beanstalk Cat Café, Jaipur</p>
        </div>
        <p style="font-size:15px;">Hey <strong>${customerName}</strong>! 🎉</p>
        <p style="color:#a89070;font-size:14px;">Order <strong style="color:#e8b86d;">#${orderNumber}</strong> is ready and being brought to <strong>Table ${tableNumber}</strong>.</p>
        <p style="color:#a89070;font-size:14px;">Enjoy your meal and the company of our cats! 😺</p>
        <hr style="border:1px solid rgba(201,146,42,0.15);margin:20px 0;">
        <p style="color:#3d2009;font-size:11px;text-align:center;">Beanstalk Cat Café · Gandhi Path, Jaipur</p>
      </div>
    `,
  });
}

module.exports = {
  sendMail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendInvoiceEmail,
  sendOrderConfirmationEmail,
  sendOrderReadyEmail,
};
