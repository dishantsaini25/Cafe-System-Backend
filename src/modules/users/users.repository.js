"use strict";

const { prisma } = require("../../config/database");

class UsersRepository {
  async findAll({ skip, take, search, roleId, status }) {
    const where = {
      deletedAt: null,
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      }),
      ...(roleId && { roleId }),
      ...(status && { status }),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { role: { select: { id: true, name: true } } },
      }),
      prisma.user.count({ where }),
    ]);

    return { users, total };
  }

  async findById(id) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { role: { select: { id: true, name: true } } },
    });
  }

  async findByEmail(email) {
    return prisma.user.findFirst({ where: { email, deletedAt: null } });
  }

  async create(data) {
    return prisma.user.create({
      data,
      include: { role: { select: { id: true, name: true } } },
    });
  }

  async update(id, data) {
    return prisma.user.update({
      where: { id },
      data,
      include: { role: { select: { id: true, name: true } } },
    });
  }

  async softDelete(id) {
    return prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), status: "INACTIVE" },
    });
  }

  async updateStatus(id, status) {
    return prisma.user.update({ where: { id }, data: { status } });
  }

  async updateRole(id, roleId) {
    return prisma.user.update({
      where: { id },
      data: { roleId },
      include: { role: { select: { id: true, name: true } } },
    });
  }

  async updateAvatar(id, avatarUrl) {
    return prisma.user.update({ where: { id }, data: { avatar: avatarUrl } });
  }
}

module.exports = new UsersRepository();
