"use strict";

const router = require("express").Router();
const searchService = require("./search.service");
const { authenticate } = require("../../middlewares/auth");
const { successResponse } = require("../../utils/response");

router.use(authenticate);

router.get("/", async (req, res) => {
  const results = await searchService.globalSearch(req.query.q, req.query.type);
  return successResponse(res, results, "Search results");
});

module.exports = router;
