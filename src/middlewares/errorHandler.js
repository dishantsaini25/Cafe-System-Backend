"use strict";

const { Prisma } = require("@prisma/client");
const logger = require("../config/logger");
const { errorResponse } = require("../utils/response");

function globalErrorHandler(err, req, res, next) {
  logger.error({
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?.userId || null,
  });

  // Operational errors (our custom errors)
  if (err.isOperational) {
    return errorResponse(res, err.message, err.statusCode, err.code, err.details);
  }

  // Prisma Known Request Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const field = err.meta?.target?.[0] || "field";
      return errorResponse(res, `${field} already exists`, 409, "CONFLICT");
    }
    if (err.code === "P2025") {
      return errorResponse(res, "Record not found", 404, "NOT_FOUND");
    }
    if (err.code === "P2003") {
      return errorResponse(res, "Related record not found", 400, "FOREIGN_KEY_ERROR");
    }
    if (err.code === "P2016") {
      return errorResponse(res, "Record not found", 404, "NOT_FOUND");
    }
    return errorResponse(res, "Database error", 500, "DATABASE_ERROR");
  }

  // Prisma Validation Error
  if (err instanceof Prisma.PrismaClientValidationError) {
    return errorResponse(res, "Invalid data provided", 422, "VALIDATION_ERROR");
  }

  // JWT Errors (handled in middleware, but catch here too)
  if (err.name === "JsonWebTokenError") {
    return errorResponse(res, "Invalid token", 401, "INVALID_TOKEN");
  }
  if (err.name === "TokenExpiredError") {
    return errorResponse(res, "Token expired", 401, "TOKEN_EXPIRED");
  }

  // Multer errors
  if (err.code === "LIMIT_FILE_SIZE") {
    return errorResponse(res, "File too large (max 10MB)", 400, "FILE_TOO_LARGE");
  }

  // Zod validation errors
  if (err.name === "ZodError") {
    const details = err.errors.map((e) => ({
      field: e.path.join("."),
      message: e.message,
    }));
    return errorResponse(res, "Validation failed", 422, "VALIDATION_ERROR", details);
  }

  // Unknown/unexpected errors — don't expose details in production
  const message = process.env.NODE_ENV === "production"
    ? "Something went wrong"
    : err.message;

  return errorResponse(res, message, 500, "INTERNAL_SERVER_ERROR");
}

module.exports = { globalErrorHandler };
