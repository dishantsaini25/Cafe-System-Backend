"use strict";

const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const authRepository = require("./auth.repository");
const { generateTokenPair, verifyRefreshToken } = require("../../config/jwt");
const { generateSecureToken, sanitizeUser, buildTimelineEntry } = require("../../utils/helpers");
const { AuthError, NotFoundError, AppError } = require("../../utils/errors");
const { sendPasswordResetEmail, sendWelcomeEmail } = require("../../helpers/mailer");
const { notifyAll, notifyRoles, notifyUser, logActivity } = require("../../helpers/notificationCreator");
const { prisma } = require("../../config/database");
const logger = require("../../config/logger");

const MAX_LOGIN_ATTEMPTS = parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5;
const LOCK_TIME_MINUTES = parseInt(process.env.LOCK_TIME_MINUTES) || 15;

class AuthService {
  /**
   * Login user, handle lockout, return token pair
   */
  async login(email, password, ipAddress, userAgent) {
    const user = await authRepository.findUserByEmail(email);

    if (!user) {
      // Timing-safe: don't reveal if email exists
      await bcrypt.compare(password, "$2a$12$dummy.hash.to.prevent.timing.attacks.xxxxx");
      // Log failed attempt
      logActivity(null, "LOGIN_FAILED",
        `Failed login attempt for email: ${email} from ${ipAddress}`,
        ipAddress
      ).catch(() => {});
      throw new AuthError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    // Check if account is deleted or suspended
    if (user.deletedAt) {
      throw new AuthError("Account not found", "ACCOUNT_NOT_FOUND");
    }
    if (user.status === "SUSPENDED") {
      throw new AuthError("Account suspended. Contact administrator.", "ACCOUNT_SUSPENDED");
    }

    // Check if account is locked
    if (user.status === "LOCKED" && user.lockedUntil) {
      if (new Date() < user.lockedUntil) {
        const minutesLeft = Math.ceil((user.lockedUntil - new Date()) / 60000);
        throw new AuthError(
          `Account locked. Try again in ${minutesLeft} minute(s).`,
          "ACCOUNT_LOCKED"
        );
      } else {
        // Lock period expired — unlock
        await authRepository.updateLoginAttempts(user.id, 0);
        await authRepository.updateStatus(user.id, "ACTIVE");
      }
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      const attempts = user.loginAttempts + 1;
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        const lockUntil = new Date(Date.now() + LOCK_TIME_MINUTES * 60 * 1000);
        await authRepository.updateLoginAttempts(user.id, attempts, lockUntil);
        await authRepository.updateStatus(user.id, "LOCKED");
        logger.warn(`Account locked: ${email} after ${attempts} failed attempts from ${ipAddress}`);

        // Notify the user + admins about lockout
        notifyUser(user.id, {
          type: "ACCOUNT_LOCKED", title: "Account Locked",
          message: `Your account was locked after ${attempts} failed login attempts. Try again in ${LOCK_TIME_MINUTES} minutes.`,
          metadata: { ipAddress },
        }).catch(() => {});
        notifyRoles(["Super Admin", "Manager"], {
          type: "ACCOUNT_LOCKED", title: "Account Locked — Security Alert",
          message: `${user.name} (${user.role.name}) account locked after ${attempts} failed attempts from ${ipAddress}`,
          metadata: { userId: user.id, email: user.email, ipAddress },
        }).catch(() => {});
        throw new AuthError(
          `Too many failed attempts. Account locked for ${LOCK_TIME_MINUTES} minutes.`,
          "ACCOUNT_LOCKED"
        );
      }
      await authRepository.updateLoginAttempts(user.id, attempts);
      throw new AuthError(
        `Invalid email or password. ${MAX_LOGIN_ATTEMPTS - attempts} attempt(s) remaining.`,
        "INVALID_CREDENTIALS"
      );
    }

    // Check if inactive
    if (user.status === "INACTIVE") {
      throw new AuthError("Account is inactive. Contact administrator.", "ACCOUNT_INACTIVE");
    }

    // Reset login attempts on success
    await authRepository.resetLoginAttempts(user.id);

    // ── Activity log + Notification ──────────────────────────────────────────
    logActivity(user.id, "LOGIN",
      `${user.name} (${user.role.name}) logged in`,
      ipAddress
    ).catch(() => {});

    // Notify admins/managers about any login (for security audit)
    notifyRoles(["Super Admin", "Manager"], {
      type:    "SYSTEM_ALERT",
      title:   "Staff Login",
      message: `${user.name} (${user.role.name}) logged in from ${ipAddress}`,
      metadata: { userId: user.id, email: user.email, role: user.role.name, ipAddress },
    }).catch(() => {});

    // Build token payload
    const permissions = {};
    for (const rp of user.role.rolePermissions) {
      const { module, action } = rp.permission;
      if (!permissions[module]) permissions[module] = [];
      permissions[module].push(action);
    }

    const tokenPayload = {
      userId: user.id,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.name,
      isSystem: user.role.isSystem,
    };

    const { accessToken, refreshToken } = generateTokenPair(tokenPayload);

    // Store hashed refresh token
    const hashedRefresh = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await authRepository.saveRefreshToken({
      userId: user.id,
      token: hashedRefresh,
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    logger.info(`User logged in: ${email} from ${ipAddress}`);

    return {
      accessToken,
      refreshToken,
      user: {
        ...sanitizeUser(user),
        role: user.role.name,
        permissions,
      },
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken, ipAddress) {
    // Verify JWT signature first
    const decoded = verifyRefreshToken(refreshToken);

    // Look up hashed token in DB
    const hashedToken = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const stored = await authRepository.findRefreshToken(hashedToken);

    if (!stored) {
      throw new AuthError("Invalid or expired refresh token", "INVALID_REFRESH_TOKEN");
    }

    const user = await authRepository.findUserById(stored.userId);
    if (!user || user.status !== "ACTIVE") {
      await authRepository.revokeRefreshToken(hashedToken);
      throw new AuthError("User inactive or not found", "USER_INACTIVE");
    }

    // Rotate: revoke old token, issue new pair
    await authRepository.revokeRefreshToken(hashedToken);

    const permissions = {};
    for (const rp of user.role.rolePermissions) {
      const { module, action } = rp.permission;
      if (!permissions[module]) permissions[module] = [];
      permissions[module].push(action);
    }

    const tokenPayload = {
      userId: user.id,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.name,
      isSystem: user.role.isSystem,
    };

    const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(tokenPayload);
    const hashedNew = crypto.createHash("sha256").update(newRefreshToken).digest("hex");

    await authRepository.saveRefreshToken({
      userId: user.id,
      token: hashedNew,
      ipAddress,
      userAgent: stored.userAgent,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    return { accessToken, refreshToken: newRefreshToken };
  }

  /**
   * Logout — revoke refresh token
   */
  async logout(refreshToken) {
    if (!refreshToken) return;
    const hashed = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const stored = await authRepository.findRefreshToken(hashed);
    await authRepository.revokeRefreshToken(hashed);

    // Log logout activity
    if (stored?.userId) {
      const user = await prisma.user.findUnique({
        where: { id: stored.userId },
        include: { role: { select: { name: true } } },
      });
      if (user) {
        logActivity(user.id, "LOGOUT",
          `${user.name} (${user.role.name}) logged out`,
          null
        ).catch(() => {});
        notifyRoles(["Super Admin", "Manager"], {
          type:    "SYSTEM_ALERT",
          title:   "Staff Logout",
          message: `${user.name} (${user.role.name}) logged out`,
          metadata: { userId: user.id, role: user.role.name },
        }).catch(() => {});
      }
    }
  }

  /**
   * Logout all sessions
   */
  async logoutAll(userId) {
    await authRepository.revokeAllUserTokens(userId);
  }

  /**
   * Forgot password — generate reset token + send email
   */
  async forgotPassword(email) {
    const user = await authRepository.findUserByEmail(email);
    // Don't reveal if user exists
    if (!user || user.deletedAt) return;

    const resetToken = generateSecureToken();
    const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");
    await authRepository.savePasswordResetToken(user.id, hashedToken, expiry);

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    await sendPasswordResetEmail(user.email, user.name, resetUrl);

    logger.info(`Password reset requested for: ${email}`);
  }

  /**
   * Reset password using token
   */
  async resetPassword(token, newPassword) {
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
    const user = await authRepository.findUserByResetToken(hashedToken);

    if (!user) {
      throw new AppError("Invalid or expired reset token", 400, "INVALID_RESET_TOKEN");
    }

    const hashedPassword = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    await authRepository.updatePassword(user.id, hashedPassword);

    // Revoke all sessions after password reset
    await authRepository.revokeAllUserTokens(user.id);

    logger.info(`Password reset for user: ${user.email}`);
  }

  /**
   * Change password (authenticated)
   */
  async changePassword(userId, currentPassword, newPassword) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError("User");

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      throw new AuthError("Current password is incorrect", "WRONG_PASSWORD");
    }

    const hashed = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    await authRepository.updatePassword(userId, hashed);

    // Revoke all other sessions
    await authRepository.revokeAllUserTokens(userId);
    logger.info(`Password changed for user: ${userId}`);
  }

  /**
   * Get current user profile
   */
  async getMe(userId) {
    const user = await authRepository.findUserById(userId);
    if (!user) throw new NotFoundError("User");

    const permissions = {};
    for (const rp of user.role.rolePermissions) {
      const { module, action } = rp.permission;
      if (!permissions[module]) permissions[module] = [];
      permissions[module].push(action);
    }

    return {
      ...sanitizeUser(user),
      role: user.role.name,
      roleName: user.role.name,
      permissions,
    };
  }
}

module.exports = new AuthService();
