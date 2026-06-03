"use strict";

const router = require("express").Router();
const reportsController = require("./reports.controller");
const { authenticate, authorize } = require("../../middlewares/auth");

router.use(authenticate);

router.get("/dashboard", authorize("DASHBOARD", "VIEW"), reportsController.getDashboard.bind(reportsController));
router.get("/sales", authorize("REPORTS", "VIEW"), reportsController.getSales.bind(reportsController));
router.get("/items", authorize("REPORTS", "VIEW"), reportsController.getTopItems.bind(reportsController));
router.get("/categories", authorize("REPORTS", "VIEW"), reportsController.getCategories.bind(reportsController));
router.get("/tax", authorize("REPORTS", "VIEW"), reportsController.getTaxReport.bind(reportsController));
router.get("/staff", authorize("REPORTS", "VIEW"), reportsController.getStaffReport.bind(reportsController));

module.exports = router;
