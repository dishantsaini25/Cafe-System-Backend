"use strict";

/**
 * Standard API success response
 */
function successResponse(res, data = null, message = "Success", statusCode = 200) {
  const response = {
    success: true,
    message,
    timestamp: new Date().toISOString(),
  };
  if (data !== null) response.data = data;
  return res.status(statusCode).json(response);
}

/**
 * Standard API paginated response
 */
function paginatedResponse(res, data, pagination, message = "Success") {
  return res.status(200).json({
    success: true,
    message,
    timestamp: new Date().toISOString(),
    data,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: Math.ceil(pagination.total / pagination.limit),
      hasNext: pagination.page < Math.ceil(pagination.total / pagination.limit),
      hasPrev: pagination.page > 1,
    },
  });
}

/**
 * Standard API error response
 */
function errorResponse(res, message, statusCode = 500, code = "ERROR", details = null) {
  const response = {
    success: false,
    message,
    code,
    timestamp: new Date().toISOString(),
  };
  if (details) response.details = details;
  return res.status(statusCode).json(response);
}

/**
 * Get pagination params from query
 */
function getPaginationParams(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

module.exports = {
  successResponse,
  paginatedResponse,
  errorResponse,
  getPaginationParams,
};
