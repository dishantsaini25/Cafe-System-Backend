"use strict";

require("dotenv").config();
require("express-async-errors");

const http = require("http");
const app = require("./src/app");
const { initializeSocket } = require("./src/sockets");
const { connectRedis } = require("./src/config/redis");
const { connectDatabase } = require("./src/config/database");
const { initNotificationQueue } = require("./src/jobs/notification.job");
const { startCronJobs } = require("./src/jobs/cron.job");
const logger = require("./src/config/logger");

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Connect to database
    await connectDatabase();
    logger.info("✅ Database connected successfully");

    // Connect to Redis
    await connectRedis();
    logger.info("✅ Redis connected successfully");

    // Create HTTP server
    const server = http.createServer(app);

    // Initialize Socket.io
    initializeSocket(server);
    logger.info("✅ Socket.io initialized");

    // Initialize background jobs
    initNotificationQueue();
    startCronJobs();

    // Start listening
    server.listen(PORT, () => {
      logger.info(`✅ Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
      logger.info(`📡 API: http://localhost:${PORT}/api/v1`);
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
      logger.info(`\n${signal} received. Starting graceful shutdown...`);
      server.close(async () => {
        logger.info("HTTP server closed");
        const { prisma } = require("./src/config/database");
        await prisma.$disconnect();
        logger.info("Database disconnected");
        process.exit(0);
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));

    // Unhandled rejection / exception handlers
    process.on("unhandledRejection", (reason, promise) => {
      logger.error("Unhandled Rejection at:", promise, "reason:", reason);
    });

    process.on("uncaughtException", (error) => {
      logger.error("Uncaught Exception:", error);
      process.exit(1);
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();
