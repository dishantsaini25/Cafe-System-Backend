"use strict";

const logger = require("../config/logger");

function requestLogger(req, res, next) {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userId: req.user?.userId || "anonymous",
    };

    if (res.statusCode >= 500) {
      logger.error("Request error", logData);
    } else if (res.statusCode >= 400) {
      logger.warn("Request warning", logData);
    } else {
      logger.info("Request completed", logData);
    }
  });
  next();
}

module.exports = { requestLogger };
