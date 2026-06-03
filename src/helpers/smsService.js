"use strict";

const logger = require("../config/logger");

let twilioClient = null;

function getTwilio() {
  if (twilioClient) return twilioClient;
  if (!process.env.TWILIO_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID.startsWith("your_")) {
    return null;
  }
  const twilio = require("twilio");
  twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  return twilioClient;
}

async function sendSMS(to, message) {
  const client = getTwilio();
  if (!client) {
    logger.warn(`[SMS SKIP] Would send to ${to}: ${message}`);
    return;
  }
  try {
    const result = await client.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to,
    });
    logger.info(`SMS sent to ${to}: ${result.sid}`);
    return result;
  } catch (err) {
    logger.error(`SMS failed to ${to}: ${err.message}`);
  }
}

async function sendWhatsApp(to, message) {
  const client = getTwilio();
  if (!client) {
    logger.warn(`[WHATSAPP SKIP] Would send to ${to}: ${message}`);
    return;
  }
  try {
    const result = await client.messages.create({
      body: message,
      from: process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+14155238886",
      to: `whatsapp:${to}`,
    });
    logger.info(`WhatsApp sent to ${to}: ${result.sid}`);
    return result;
  } catch (err) {
    logger.error(`WhatsApp failed to ${to}: ${err.message}`);
  }
}

async function sendOrderReadySMS(phone, tableNumber, orderNumber) {
  return sendSMS(phone, `Your order ${orderNumber} for Table ${tableNumber} is ready! Please collect at the counter.`);
}

module.exports = { sendSMS, sendWhatsApp, sendOrderReadySMS };
