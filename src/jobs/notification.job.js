"use strict";

const { Queue, Worker } = require("bullmq");
const { getRedis } = require("../config/redis");
const { sendSMS, sendOrderReadySMS } = require("../helpers/smsService");
const { sendInvoiceEmail } = require("../helpers/mailer");
const { prisma } = require("../config/database");
const logger = require("../config/logger");

let notificationQueue = null;
let worker = null;

function getQueue() {
  const redis = getRedis();
  if (!redis || !notificationQueue) {
    // Return a mock queue if Redis unavailable
    if (!notificationQueue) {
      notificationQueue = {
        add: async (name, data) => {
          logger.warn(`[QUEUE SKIP] ${name}:`, data);
        },
      };
    }
  }
  return notificationQueue;
}

function initNotificationQueue() {
  const redis = getRedis();
  if (!redis) {
    logger.warn("Redis unavailable — notification queue disabled");
    return;
  }

  const connection = { host: process.env.REDIS_HOST || "localhost", port: parseInt(process.env.REDIS_PORT) || 6379 };

  notificationQueue = new Queue("notifications", { connection });

  worker = new Worker(
    "notifications",
    async (job) => {
      const { type, orderId, billId } = job.data;

      try {
        if (type === "ORDER_READY" && orderId) {
          const order = await prisma.order.findUnique({
            where: { id: orderId },
            include: { table: true, user: true },
          });
          if (order?.user?.phone) {
            await sendOrderReadySMS(order.user.phone, order.table?.number, order.orderNumber);
          }
        }

        if (type === "INVOICE_GENERATED" && billId) {
          // Email notification to customer if email was captured
          // (Future: store customer email on order)
          logger.info(`Invoice notification job processed for bill: ${billId}`);
        }

        if (type === "ORDER_NEW" && orderId) {
          logger.info(`New order notification processed: ${orderId}`);
        }
      } catch (err) {
        logger.error(`Notification job failed [${type}]:`, err.message);
        throw err; // BullMQ will retry
      }
    },
    { connection, concurrency: 5 }
  );

  worker.on("completed", (job) => logger.info(`Notification job completed: ${job.id}`));
  worker.on("failed", (job, err) => logger.error(`Notification job failed: ${job.id}`, err.message));

  logger.info("Notification queue initialized");
}

async function addNotificationJob(data) {
  const q = getQueue();
  return q.add("process", data, {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: 100,
    removeOnFail: 50,
  });
}

module.exports = { initNotificationQueue, addNotificationJob };
