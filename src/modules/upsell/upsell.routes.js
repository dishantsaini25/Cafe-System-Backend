"use strict";

const router     = require("express").Router();
const ctrl       = require("./upsell.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { z } = require("zod");

const createSchema = z.object({
  triggerItemId:   z.string().uuid(),
  suggestedItemId: z.string().uuid(),
  message:         z.string().max(200).optional().nullable(),
});

// Public — called by menu page when item is added
router.get("/suggest/:menuItemId", ctrl.getSuggestion.bind(ctrl));

// Admin
router.use(authenticate);
router.get(    "/",    authorize("MENU", "VIEW"),   ctrl.getAll.bind(ctrl));
router.post(   "/",    authorize("MENU", "EDIT"),   validate(createSchema), ctrl.create.bind(ctrl));
router.patch(  "/:id/toggle", authorize("MENU", "EDIT"),  ctrl.toggle.bind(ctrl));
router.delete( "/:id", authorize("MENU", "DELETE"), ctrl.delete.bind(ctrl));

module.exports = router;
