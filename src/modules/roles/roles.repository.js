"use strict";

const { prisma } = require("../../config/database");

class RolesRepository {
  async findAll() {
    return prisma.role.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
  }

  async findById(id) {
    return prisma.role.findUnique({
      where: { id },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
  }

  async findByName(name) {
    return prisma.role.findUnique({ where: { name } });
  }

  async create(data) {
    return prisma.role.create({ data });
  }

  async update(id, data) {
    return prisma.role.update({ where: { id }, data });
  }

  async delete(id) {
    return prisma.role.delete({ where: { id } });
  }

  async upsertPermissions(roleId, permissionIds) {
    // Delete existing and re-create
    await prisma.rolePermission.deleteMany({ where: { roleId } });
    if (permissionIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        skipDuplicates: true,
      });
    }
  }

  async getAllPermissions() {
    return prisma.permission.findMany({ orderBy: [{ module: "asc" }, { action: "asc" }] });
  }

  async countUsersWithRole(roleId) {
    return prisma.user.count({ where: { roleId, deletedAt: null } });
  }
}

module.exports = new RolesRepository();
