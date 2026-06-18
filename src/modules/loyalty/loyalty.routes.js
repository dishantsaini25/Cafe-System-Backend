"use strict";

const router = require("express").Router();
const ctrl   = require("./loyalty.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { z } = require("zod");

const upsertSchema  = z.object({ phone: z.string().min(10), customerName: z.string().optional().nullable() });
const adjustSchema  = z.object({ delta: z.coerce.number().int(), reason: z.string().optional() });

// Public — customer looks up their card by phone
router.get("/card/:phone", ctrl.getCard.bind(ctrl));

// Admin
router.use(authenticate);
router.get(   "/",           authorize("BILLING", "VIEW"),   ctrl.getAll.bind(ctrl));
router.post(  "/",           authorize("BILLING", "EDIT"),   validate(upsertSchema), ctrl.upsertCard.bind(ctrl));
router.patch( "/:id/stamps", authorize("BILLING", "EDIT"),   validate(adjustSchema), ctrl.adjustStamps.bind(ctrl));

module.exports = router;
