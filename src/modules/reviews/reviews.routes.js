"use strict";

const router = require("express").Router();
const reviewsController = require("./reviews.controller");
const { authenticate, authorize } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { z } = require("zod");

// ── Validation schemas ───────────────────────────────────────────────────────
const privateFeedbackSchema = z.object({
  customerName:  z.string().min(2).max(100).trim(),
  customerPhone: z.string().regex(/^\+?[0-9]{10,15}$/).optional().nullable(),
  rating:        z.coerce.number().int().min(1).max(3),
  comment:       z.string().min(5).max(1000).trim(),
});

const templateSchema = z.object({
  rating:   z.coerce.number().int().min(1).max(5),
  comment:  z.string().min(3).max(500).trim(),
  category: z.enum(["Food", "Service", "Vibe", "Ambience", "Value", "General"]).optional().default("General"),
});

// ── PUBLIC routes (no auth needed) ───────────────────────────────────────────
router.get("/templates",  reviewsController.getTemplates.bind(reviewsController));
router.post("/private",   validate(privateFeedbackSchema), reviewsController.submitPrivateFeedback.bind(reviewsController));

// ── ADMIN routes ──────────────────────────────────────────────────────────────
router.use(authenticate);

router.get(    "/admin/feedback",              authorize("SETTINGS", "VIEW"),   reviewsController.getAllFeedback.bind(reviewsController));
router.patch(  "/admin/feedback/:id/resolve",  authorize("SETTINGS", "EDIT"),   reviewsController.resolveFeedback.bind(reviewsController));
router.get(    "/admin/templates",             authorize("SETTINGS", "VIEW"),   reviewsController.getAllTemplates.bind(reviewsController));
router.post(   "/admin/templates",             authorize("SETTINGS", "CREATE"), validate(templateSchema), reviewsController.createTemplate.bind(reviewsController));
router.put(    "/admin/templates/:id",         authorize("SETTINGS", "EDIT"),   reviewsController.updateTemplate.bind(reviewsController));
router.delete( "/admin/templates/:id",         authorize("SETTINGS", "DELETE"), reviewsController.deleteTemplate.bind(reviewsController));

module.exports = router;
