"use strict";

const bcrypt = require("bcryptjs");
const usersRepository = require("./users.repository");
const { prisma } = require("../../config/database");
const { uploadImage, deleteImage } = require("../../config/cloudinary");
const { sanitizeUser } = require("../../utils/helpers");
const { NotFoundError, ConflictError, ForbiddenError } = require("../../utils/errors");
const { sendWelcomeEmail } = require("../../helpers/mailer");
const logger = require("../../config/logger");
const fs = require("fs");

class UsersService {
  async getAll(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip = (page - 1) * limit;

    const { users, total } = await usersRepository.findAll({
      skip,
      take: limit,
      search: query.search || null,
      roleId: query.roleId || null,
      status: query.status || null,
    });

    return {
      users: users.map(sanitizeUser),
      pagination: { page, limit, total },
    };
  }

  async getById(id) {
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    return sanitizeUser(user);
  }

  async create(data) {
    // Check email uniqueness
    const existing = await usersRepository.findByEmail(data.email);
    if (existing) throw new ConflictError("Email already in use");

    // Verify role exists
    const role = await prisma.role.findUnique({ where: { id: data.roleId } });
    if (!role) throw new NotFoundError("Role");

    const hashedPassword = await bcrypt.hash(
      data.password,
      parseInt(process.env.BCRYPT_ROUNDS) || 12
    );

    const user = await usersRepository.create({
      name: data.name,
      email: data.email,
      password: hashedPassword,
      phone: data.phone || null,
      roleId: data.roleId,
      dutyTime: data.dutyTime || null,
      status: "ACTIVE",
      isVerified: true, // Admin-created users are pre-verified
    });

    // Send welcome email (non-blocking)
    sendWelcomeEmail(user.email, user.name, data.password).catch((err) =>
      logger.error("Welcome email failed:", err.message)
    );

    logger.info(`User created: ${user.email}`);
    return sanitizeUser(user);
  }

  async update(id, data, requesterId) {
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");

    // Prevent changing own role (ABAC check)
    if (id === requesterId && data.roleId && data.roleId !== user.roleId) {
      throw new ForbiddenError("You cannot change your own role");
    }

    // Prevent modifying system user roles
    if (user.role?.isSystem && data.roleId) {
      throw new ForbiddenError("Cannot modify system role assignment");
    }

    if (data.roleId) {
      const role = await prisma.role.findUnique({ where: { id: data.roleId } });
      if (!role) throw new NotFoundError("Role");
    }

    const updated = await usersRepository.update(id, {
      name: data.name,
      phone: data.phone,
      dutyTime: data.dutyTime,
      ...(data.roleId && { roleId: data.roleId }),
    });

    return sanitizeUser(updated);
  }

  async delete(id, requesterId) {
    if (id === requesterId) throw new ForbiddenError("You cannot delete your own account");
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    if (user.role?.isSystem) throw new ForbiddenError("Cannot delete system user");
    await usersRepository.softDelete(id);
    logger.info(`User soft-deleted: ${id}`);
  }

  async updateStatus(id, status, requesterId) {
    if (id === requesterId) throw new ForbiddenError("Cannot change your own status");
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    await usersRepository.updateStatus(id, status);
    return { id, status };
  }

  async updateRole(id, roleId, requesterId) {
    if (id === requesterId) throw new ForbiddenError("Cannot change your own role");
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundError("Role");
    const updated = await usersRepository.updateRole(id, roleId);
    return sanitizeUser(updated);
  }

  async uploadAvatar(userId, file) {
    const user = await usersRepository.findById(userId);
    if (!user) throw new NotFoundError("User");

    // Delete old avatar from Cloudinary
    if (user.avatar) {
      const oldPublicId = user.avatar.split("/").slice(-2).join("/").replace(/\.[^/.]+$/, "");
      await deleteImage(oldPublicId).catch(() => {});
    }

    const { url } = await uploadImage(file.path, { folder: "cafe-system/avatars" });

    // Clean up temp file
    fs.unlink(file.path, () => {});

    await usersRepository.updateAvatar(userId, url);
    return { avatarUrl: url };
  }
}

module.exports = new UsersService();
