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
const allowedOrigins = [
  // Production frontend
  "https://cafe-system-frontend.vercel.app",
  // Support any custom FRONTEND_URL set in Render env vars
  process.env.FRONTEND_URL,
  // Local development
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
].filter(Boolean); // remove undefined if FRONTEND_URL not set

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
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
