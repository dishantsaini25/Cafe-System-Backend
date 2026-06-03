"use strict";

const authService = require("./auth.service");
const { successResponse } = require("../../utils/response");

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  path: "/",
};

class AuthController {
  async login(req, res) {
    const { email, password, rememberMe } = req.body;
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers["user-agent"] || "";

    const result = await authService.login(email, password, ipAddress, userAgent);

    // Set refresh token as httpOnly cookie
    res.cookie("refreshToken", result.refreshToken, {
      ...COOKIE_OPTIONS,
      maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : COOKIE_OPTIONS.maxAge,
    });

    return successResponse(res, {
      accessToken: result.accessToken,
      user: result.user,
    }, "Login successful");
  }

  async refreshToken(req, res) {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ success: false, message: "No refresh token", code: "NO_TOKEN" });
    }

    const ipAddress = req.ip || req.socket.remoteAddress;
    const result = await authService.refreshToken(refreshToken, ipAddress);

    // Rotate cookie
    res.cookie("refreshToken", result.refreshToken, COOKIE_OPTIONS);

    return successResponse(res, { accessToken: result.accessToken }, "Token refreshed");
  }

  async logout(req, res) {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    await authService.logout(refreshToken);
    res.clearCookie("refreshToken", { path: "/" });
    return successResponse(res, null, "Logged out successfully");
  }

  async logoutAll(req, res) {
    await authService.logoutAll(req.user.userId);
    res.clearCookie("refreshToken", { path: "/" });
    return successResponse(res, null, "All sessions terminated");
  }

  async forgotPassword(req, res) {
    const { email } = req.body;
    await authService.forgotPassword(email);
    // Always return success to prevent email enumeration
    return successResponse(res, null, "If that email exists, a reset link has been sent");
  }

  async resetPassword(req, res) {
    const { token, password } = req.body;
    await authService.resetPassword(token, password);
    return successResponse(res, null, "Password reset successfully. Please login.");
  }

  async changePassword(req, res) {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword(req.user.userId, currentPassword, newPassword);
    res.clearCookie("refreshToken", { path: "/" });
    return successResponse(res, null, "Password changed. Please login again.");
  }

  async getMe(req, res) {
    const user = await authService.getMe(req.user.userId);
    return successResponse(res, user, "Profile retrieved");
  }
}

module.exports = new AuthController();
