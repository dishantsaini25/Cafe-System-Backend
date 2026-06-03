"use strict";

const { prisma } = require("../../config/database");

class AuthRepository {
  async findUserByEmail(email) {
    return prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    });
  }

  async findUserById(id) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
      },
    });
  }

  async updateLoginAttempts(userId, attempts, lockedUntil = null) {
    return prisma.user.update({
      where: { id: userId },
      data: { loginAttempts: attempts, lockedUntil },
    });
  }

  async resetLoginAttempts(userId) {
    return prisma.user.update({
      where: { id: userId },
      data: { loginAttempts: 0, lockedUntil: null, lastLogin: new Date() },
    });
  }

  async updateStatus(userId, status) {
    return prisma.user.update({
      where: { id: userId },
      data: { status },
    });
  }

  async saveRefreshToken(data) {
    return prisma.refreshToken.create({ data });
  }

  async findRefreshToken(token) {
    return prisma.refreshToken.findFirst({
      where: { token, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
  }

  async revokeRefreshToken(token) {
    return prisma.refreshToken.updateMany({
      where: { token },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserTokens(userId) {
    return prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async savePasswordResetToken(userId, token, expiry) {
    return prisma.user.update({
      where: { id: userId },
      data: { passwordResetToken: token, passwordResetExpiry: expiry },
    });
  }

  async findUserByResetToken(token) {
    return prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpiry: { gt: new Date() },
        deletedAt: null,
      },
    });
  }

  async updatePassword(userId, hashedPassword) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpiry: null,
        loginAttempts: 0,
        lockedUntil: null,
        status: "ACTIVE",
      },
    });
  }

  async cleanupExpiredTokens() {
    return prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}

module.exports = new AuthRepository();
