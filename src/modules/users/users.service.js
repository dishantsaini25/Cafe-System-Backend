"use strict";

const bcrypt          = require("bcryptjs");
const usersRepository = require("./users.repository");
const { prisma }      = require("../../config/database");
const { uploadImage, deleteImage } = require("../../config/cloudinary");
const { sanitizeUser } = require("../../utils/helpers");
const { NotFoundError, ConflictError, ForbiddenError } = require("../../utils/errors");
const { sendWelcomeEmail } = require("../../helpers/mailer");
const { notifyRoles, notifyUser } = require("../../helpers/notificationCreator");
const logger = require("../../config/logger");
const fs     = require("fs");

class UsersService {
  async getAll(query) {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(50, parseInt(query.limit) || 10);
    const skip  = (page - 1) * limit;
    const { users, total } = await usersRepository.findAll({
      skip, take: limit,
      search: query.search || null,
      roleId: query.roleId  || null,
      status: query.status  || null,
    });
    return { users: users.map(sanitizeUser), pagination: { page, limit, total } };
  }

  async getById(id) {
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    return sanitizeUser(user);
  }

  async create(data) {
    const existing = await usersRepository.findByEmail(data.email);
    if (existing) throw new ConflictError("Email already in use");

    const role = await prisma.role.findUnique({ where: { id: data.roleId } });
    if (!role) throw new NotFoundError("Role");

    const hashedPassword = await bcrypt.hash(data.password, parseInt(process.env.BCRYPT_ROUNDS) || 12);

    const user = await usersRepository.create({
      name:      data.name,
      email:     data.email,
      password:  hashedPassword,
      phone:     data.phone    || null,
      roleId:    data.roleId,
      dutyTime:  data.dutyTime || null,
      status:    "ACTIVE",
      isVerified: true,
    });

    // Welcome email (non-blocking)
    sendWelcomeEmail(user.email, user.name, data.password).catch((err) =>
      logger.error("Welcome email failed:", err.message)
    );

    // ── Notify admins about new staff ─────────────────────────────────────────
    notifyRoles(["Super Admin", "Manager"], {
      type:    "STAFF_CREATED",
      title:   "New Staff Member Added",
      message: `${user.name} has been added as ${role.name}.`,
      metadata: { userId: user.id, name: user.name, role: role.name, email: user.email },
    }).catch(() => {});

    logger.info(`User created: ${user.email}`);
    return sanitizeUser(user);
  }

  async update(id, data, requesterId) {
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");

    if (id === requesterId && data.roleId && data.roleId !== user.roleId)
      throw new ForbiddenError("You cannot change your own role");
    if (user.role?.isSystem && data.roleId)
      throw new ForbiddenError("Cannot modify system role assignment");
    if (data.roleId) {
      const role = await prisma.role.findUnique({ where: { id: data.roleId } });
      if (!role) throw new NotFoundError("Role");
    }

    // Hash password if provided
    const updateData = {
      name:     data.name,
      phone:    data.phone,
      dutyTime: data.dutyTime,
      ...(data.roleId && { roleId: data.roleId }),
    };
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    }

    const updated = await usersRepository.update(id, updateData);

    // ── Notify if role changed ────────────────────────────────────────────────
    if (data.roleId && data.roleId !== user.roleId) {
      const newRole = await prisma.role.findUnique({ where: { id: data.roleId } });
      notifyRoles(["Super Admin", "Manager"], {
        type:    "SYSTEM_ALERT",
        title:   "Staff Role Changed",
        message: `${user.name}'s role changed to ${newRole?.name}.`,
        metadata: { userId: id, oldRole: user.role?.name, newRole: newRole?.name },
      }).catch(() => {});
      notifyUser(id, {
        type:    "SYSTEM_ALERT",
        title:   "Your Role Has Changed",
        message: `Your role has been updated to ${newRole?.name}.`,
      }).catch(() => {});
    }

    return sanitizeUser(updated);
  }

  async delete(id, requesterId) {
    if (id === requesterId) throw new ForbiddenError("You cannot delete your own account");
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    if (user.role?.isSystem) throw new ForbiddenError("Cannot delete system user");

    await usersRepository.softDelete(id);

    // ── Notify admins about removal ───────────────────────────────────────────
    notifyRoles(["Super Admin", "Manager"], {
      type:    "SYSTEM_ALERT",
      title:   "Staff Member Removed",
      message: `${user.name} (${user.role?.name}) has been removed from the system.`,
      metadata: { userId: id, name: user.name, role: user.role?.name },
    }).catch(() => {});

    logger.info(`User soft-deleted: ${id}`);
  }

  async updateStatus(id, status, requesterId) {
    if (id === requesterId) throw new ForbiddenError("Cannot change your own status");
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError("User");
    await usersRepository.updateStatus(id, status);

    notifyRoles(["Super Admin", "Manager"], {
      type:    "SYSTEM_ALERT",
      title:   `Staff ${status === "ACTIVE" ? "Activated" : "Deactivated"}`,
      message: `${user.name}'s account has been ${status === "ACTIVE" ? "activated" : "deactivated"}.`,
      metadata: { userId: id, status },
    }).catch(() => {});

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
    if (user.avatar) {
      const oldId = user.avatar.split("/").slice(-2).join("/").replace(/\.[^/.]+$/, "");
      await deleteImage(oldId).catch(() => {});
    }
    const source = file.buffer ? file : file.path;
    const { url } = await uploadImage(source, { folder: "cafe-system/avatars" });
    if (file.path) fs.unlink(file.path, () => {});
    await usersRepository.updateAvatar(userId, url);
    return { avatarUrl: url };
  }
}

module.exports = new UsersService();
