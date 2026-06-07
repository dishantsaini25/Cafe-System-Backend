"use strict";

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");

const { globalErrorHandler } = require("./middlewares/errorHandler");
const { notFoundHandler } = require("./middlewares/notFound");
const { requestLogger } = require("./middlewares/requestLogger");
const { generalRateLimiter } = require("./middlewares/rateLimiter");
const apiRouter = require("./routes");
const logger = require("./config/logger");

const app = express();

// ── Trust Render/Vercel/any reverse proxy (MUST be before rate limiter) ───────
// Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR
// and crashes the server on Render/Railway/Heroku deployments.
app.set("trust proxy", 1);

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https://res.cloudinary.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || "http://localhost:3000",
    "http://localhost:3001", "https://cafe-system-frontend.vercel.app"
  ],
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
}));

// ==========================================
// GENERAL MIDDLEWARE
// ==========================================
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// HTTP Request logging
if (process.env.NODE_ENV !== "test") {
  app.use(morgan("combined", {
    stream: { write: (message) => logger.http(message.trim()) },
  }));
}

// Custom request logger (Winston)
app.use(requestLogger);

// Rate limiter (general)
app.use("/api", generalRateLimiter);

// ==========================================
// ROUTES
// ==========================================
app.use("/api/v1", apiRouter);

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    version: "1.0.0",
  });
});

// ==========================================
// ERROR HANDLING
// ==========================================
app.use(notFoundHandler);
app.use(globalErrorHandler);

module.exports = app;
