"use strict";

const { errorResponse } = require("../utils/response");

function notFoundHandler(req, res) {
  errorResponse(res, `Route ${req.method} ${req.originalUrl} not found`, 404, "NOT_FOUND");
}

module.exports = { notFoundHandler };
