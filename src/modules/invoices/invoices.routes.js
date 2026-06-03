"use strict";

const router = require("express").Router();
const invoicesController = require("./invoices.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { z } = require("zod");

router.use(authenticate);

router.get("/", authorize("INVOICES", "VIEW"), invoicesController.getAll.bind(invoicesController));
router.get("/:id", authorize("INVOICES", "VIEW"), invoicesController.getById.bind(invoicesController));
router.get("/:id/pdf", authorize("INVOICES", "VIEW"), invoicesController.downloadPdf.bind(invoicesController));
router.post("/:id/email", authorize("INVOICES", "VIEW"), validate(z.object({ email: z.string().email() })), invoicesController.emailInvoice.bind(invoicesController));

module.exports = router;
