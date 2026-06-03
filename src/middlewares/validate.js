"use strict";

const { ValidationError } = require("../utils/errors");

/**
 * Zod validation middleware factory
 * Usage: validate(myZodSchema)
 * Source: body (default), query, params, or all
 */
function validate(schema, source = "body") {
  return (req, res, next) => {
    try {
      const data = source === "query" ? req.query
        : source === "params" ? req.params
        : source === "all" ? { ...req.body, ...req.query, ...req.params }
        : req.body;

      const result = schema.safeParse(data);

      if (!result.success) {
        const details = result.error.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
          code: e.code,
        }));
        throw new ValidationError("Validation failed", details);
      }

      // Attach parsed+transformed data
      if (source === "body" || source === "all") req.body = result.data;
      if (source === "query") req.query = result.data;
      if (source === "params") req.params = result.data;

      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { validate };
