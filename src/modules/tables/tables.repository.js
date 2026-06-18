"use strict";

const { prisma } = require("../../config/database");

class TablesRepository {
  async findAll() {
    return prisma.table.findMany({
      where: { isActive: true },
      orderBy: { number: "asc" },
      include: {
        _count: { select: { orders: { where: { status: { notIn: ["SERVED", "CLOSED", "CANCELLED"] } } } } },
        orders: {
          where:   { status: { notIn: ["CLOSED", "CANCELLED"] } },
          orderBy: { createdAt: "desc" },
          take:    1,
          select: {
            id: true, orderNumber: true, status: true,
            total: true, customerName: true, createdAt: true,
            orderItems: { select: { itemName: true, quantity: true }, take: 5 },
          },
        },
      },
    });
  }

  async findById(id) {
    return prisma.table.findFirst({ where: { id, isActive: true } });
  }

  async findByNumber(number) {
    return prisma.table.findFirst({ where: { number, isActive: true } });
  }

  async findByQrCodeId(qrCodeId) {
    return prisma.table.findFirst({ where: { qrCodeId, isActive: true } });
  }

  async create(data) {
    return prisma.table.create({ data });
  }

  async update(id, data) {
    return prisma.table.update({ where: { id }, data });
  }

  async delete(id) {
    // Soft delete: mark inactive AND clear the qrCodeId so it can be reused
    return prisma.table.update({
      where: { id },
      data: { isActive: false, status: "FREE", qrCodeId: null, qrCode: null },
    });
  }

  async updateStatus(id, status) {
    return prisma.table.update({ where: { id }, data: { status } });
  }

  async updateQr(id, qrCode, qrCodeId) {
    return prisma.table.update({
      where: { id },
      data: { qrCode, qrCodeId, qrGeneratedAt: new Date() },
    });
  }

  /* ── Session management ── */

  /** Set sessionId + mark OCCUPIED on guest check-in */
  async checkIn(id, sessionId) {
    return prisma.table.update({
      where: { id },
      data:  { sessionId, sessionAt: new Date(), status: "OCCUPIED" },
    });
  }

  /** Clear sessionId + mark FREE on guest check-out / admin clear */
  async checkOut(id) {
    return prisma.table.update({
      where: { id },
      data:  { sessionId: null, sessionAt: null, status: "FREE", currentOrderId: null },
    });
  }

  /** Find by sessionId (for order placement validation) */
  async findBySessionId(sessionId) {
    return prisma.table.findFirst({ where: { sessionId, isActive: true } });
  }

  async linkQr(tableId, qrCodeId) {
    // Make sure no other table has this QR
    await prisma.table.updateMany({
      where: { qrCodeId, id: { not: tableId } },
      data: { qrCodeId: null, qrCode: null },
    });
    return prisma.table.update({ where: { id: tableId }, data: { qrCodeId } });
  }
}

module.exports = new TablesRepository();
