"use strict";

const router         = require("express").Router();
const printController = require("./print.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate }   = require("../../middlewares/validate");
const { z }          = require("zod");

const addJobSchema = z.object({
  type:          z.enum(["KOT", "BILL", "INVOICE", "QR"]),
  referenceId:   z.string().min(1),
  referenceType: z.string().min(1),
  copies:        z.number().int().min(1).max(5).optional().default(1),
  orderId:       z.string().uuid().optional().nullable(),
  billId:        z.string().uuid().optional().nullable(),
  invoiceId:     z.string().uuid().optional().nullable(),
});

const printerSettingsSchema = z.object({
  printerIp:     z.string().optional().nullable(),
  printerName:   z.string().max(100).optional().nullable(),
  defaultCopies: z.number().int().min(1).max(10).optional(),
  autoPrintKOT:  z.boolean().optional(),
  autoPrintBill: z.boolean().optional(),
  paperWidth:    z.enum(["58mm", "80mm"]).optional(),
});

router.use(authenticate);

// Queue
router.get ("/queue",              authorize("PRINT", "VIEW"),   printController.getQueue.bind(printController));
router.get ("/stats",              authorize("PRINT", "VIEW"),   printController.getStats.bind(printController));
router.post("/job",                authorize("PRINT", "CREATE"), validate(addJobSchema),          printController.addJob.bind(printController));
router.patch("/job/:id/execute",   authorize("PRINT", "EDIT"),   printController.executeJob.bind(printController));
router.patch("/job/:id/retry",     authorize("PRINT", "EDIT"),   printController.retryJob.bind(printController));
router.delete("/job/:id",          authorize("PRINT", "EDIT"),   printController.cancelJob.bind(printController));
router.delete("/clear-completed",  authorize("PRINT", "EDIT"),   printController.clearCompleted.bind(printController));

// Printer settings
router.get ("/settings",           authorize("PRINT", "VIEW"),   printController.getPrinterSettings.bind(printController));
router.put ("/settings",           authorize("SETTINGS", "EDIT"),validate(printerSettingsSchema),  printController.updatePrinterSettings.bind(printController));

module.exports = router;
