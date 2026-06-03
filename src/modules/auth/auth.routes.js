"use strict";

const router = require("express").Router();
const authController = require("./auth.controller");
const { authenticate } = require("../../middlewares/auth");
const { validate } = require("../../middlewares/validate");
const { authRateLimiter } = require("../../middlewares/rateLimiter");
const {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require("../../validators/auth.validator");

// Public routes (rate limited)
router.post("/login", authRateLimiter, validate(loginSchema), authController.login.bind(authController));
router.post("/refresh", authController.refreshToken.bind(authController));
router.post("/forgot-password", authRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword.bind(authController));
router.post("/reset-password", authRateLimiter, validate(resetPasswordSchema), authController.resetPassword.bind(authController));

// Protected routes
router.post("/logout", authController.logout.bind(authController));
router.post("/logout-all", authenticate, authController.logoutAll.bind(authController));
router.post("/change-password", authenticate, validate(changePasswordSchema), authController.changePassword.bind(authController));
router.get("/me", authenticate, authController.getMe.bind(authController));

module.exports = router;
