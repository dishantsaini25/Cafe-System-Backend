"use strict";

const router = require("express").Router();
const printController = require("./print.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { z } = require("zod");

const addJobSchema = z.object({
  type:          z.enum(["KOT", "BILL", "INVOICE", "QR"]),
  referenceId:   z.string().min(1),
  referenceType: z.string().min(1),
  copies:        z.number().int().min(1).max(5).optional().default(1),
  orderId:       z.string().uuid().optional().nullable(),
  billId:        z.string().uuid().optional().nullable(),
  invoiceId:     z.string().uuid().optional().nullable(),
});

router.use(authenticate);

router.get("/queue",            authorize("PRINT", "VIEW"),   printController.getQueue.bind(printController));
router.post("/job",             authorize("PRINT", "CREATE"), validate(addJobSchema), printController.addJob.bind(printController));
router.patch("/job/:id/execute",authorize("PRINT", "EDIT"),   printController.executeJob.bind(printController));
router.delete("/job/:id",       authorize("PRINT", "EDIT"),   printController.cancelJob.bind(printController));

module.exports = router;
