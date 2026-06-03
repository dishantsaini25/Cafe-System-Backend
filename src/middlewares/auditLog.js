"use strict";

const { prisma } = require("../config/database");
const logger = require("../config/logger");

/**
 * Audit log middleware factory
 * Usage: auditLog("CREATE", "MENU")
 */
function auditLog(action, module) {
  return async (req, res, next) => {
    // Store original json method to intercept response
    const originalJson = res.json.bind(res);
    let responseBody = null;

    res.json = (body) => {
      responseBody = body;
      return originalJson(body);
    };

    res.on("finish", async () => {
      // Only log successful write operations
      if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
        try {
          await prisma.auditLog.create({
            data: {
              userId: req.user.userId,
              action,
              module,
              targetId: req.params?.id || responseBody?.data?.id || null,
              targetType: module,
              changes: req.method !== "GET" ? {
                method: req.method,
                body: sanitizeBody(req.body),
                params: req.params,
              } : null,
              ipAddress: req.ip,
              userAgent: req.headers["user-agent"] || null,
            },
          });
        } catch (err) {
          logger.error("Audit log failed:", err.message);
        }
      }
    });

    next();
  };
}

// Remove sensitive fields from audit logs
function sanitizeBody(body) {
  if (!body) return null;
  const { password, token, ...safe } = body;
  return safe;
}

module.exports = { auditLog };
