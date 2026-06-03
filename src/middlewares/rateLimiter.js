"use strict";

const rateLimit = require("express-rate-limit");
const { errorResponse } = require("../utils/response");

const isDev = process.env.NODE_ENV !== "production";

const rateLimitHandler = (req, res) => {
  errorResponse(
    res,
    "Too many requests. Please slow down and try again later.",
    429,
    "RATE_LIMIT_EXCEEDED"
  );
};

// ── In DEVELOPMENT: skip all rate limiting completely ─────────────────────────
// ── In PRODUCTION: enforce strict limits ──────────────────────────────────────

const generalRateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: () => isDev, // completely skip in dev
});

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: () => isDev, // completely skip in dev
  keyGenerator: (req) => {
    const ip = req.ip || "unknown";
    const email = req.body?.email || "";
    return `${ip}:${email}`;
  },
});

const exportRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: () => isDev,
});

module.exports = { generalRateLimiter, authRateLimiter, exportRateLimiter };
