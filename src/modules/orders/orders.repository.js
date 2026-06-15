"use strict";

const { prisma } = require("../../config/database");

class OrdersRepository {
  async findAll({ skip, take, status, tableId, userId, dateFilter }) {
    const where = {
      deletedAt: null,
      ...(status && Array.isArray(status) ? { status: { in: status } } : status ? { status } : {}),
      ...(tableId && { tableId }),
      ...(userId && { userId }),
      ...(dateFilter && { createdAt: dateFilter }),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          table: { select: { id: true, number: true, area: true } },
          user: { select: { id: true, name: true } },
          orderItems: {
            include: { menuItem: { select: { id: true, name: true, imageUrl: true } } },
          },
        },
      }),
      prisma.order.count({ where }),
    ]);

    return { orders, total };
  }

  async findById(id) {
    return prisma.order.findFirst({
      where: { id, deletedAt: null },
      include: {
        table: { select: { id: true, number: true, area: true } },
        user: { select: { id: true, name: true } },
        orderItems: {
          include: { menuItem: { select: { id: true, name: true, imageUrl: true, category: { select: { name: true } } } } },
        },
        bill: true,
      },
    });
  }

  async findByOrderNumber(orderNumber) {
    return prisma.order.findUnique({ where: { orderNumber } });
  }

  /**
   * Find orders by customer phone number stored in notes field.
   * Phone is stored as "Phone: +91XXXXXXXXXX" in the notes column.
   */
  async findByPhone(phone, limit = 20) {
    return prisma.order.findMany({
      where: {
        deletedAt: null,
        notes: { contains: `Phone: ${phone}`, mode: "insensitive" },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        table:      { select: { id: true, number: true, area: true } },
        orderItems: { select: { itemName: true, quantity: true, itemPrice: true, subtotal: true } },
        bill:       { select: { id: true, billNumber: true, total: true, paymentMode: true, paidAt: true } },
      },
    });
  }

  async create(data, items) {
    return prisma.order.create({
      data: {
        ...data,
        orderItems: { create: items },
      },
      include: {
        table: { select: { id: true, number: true, area: true } },
        orderItems: { include: { menuItem: { select: { id: true, name: true } } } },
      },
    });
  }

  async updateStatus(id, status) {
    return prisma.order.update({ where: { id }, data: { status } });
  }

  async updateTimeline(id, timeline) {
    return prisma.order.update({ where: { id }, data: { timeline } });
  }

  async updateTotals(id, totals) {
    return prisma.order.update({ where: { id }, data: totals });
  }

  async softDelete(id) {
    return prisma.order.update({ where: { id }, data: { deletedAt: new Date(), status: "CANCELLED" } });
  }

  async findLiveOrders() {
    return prisma.order.findMany({
      where: {
        deletedAt: null,
        status: { notIn: ["SERVED", "CLOSED", "CANCELLED"] },
      },
      orderBy: { createdAt: "asc" },
      include: {
        table: { select: { id: true, number: true, area: true } },
        orderItems: {
          include: { menuItem: { select: { id: true, name: true, category: { select: { name: true } } } } },
        },
      },
    });
  }

  async findKitchenOrders() {
    return prisma.order.findMany({
      where: {
        deletedAt: null,
        status: { in: ["CONFIRMED", "IN_KITCHEN"] },
      },
      orderBy: { createdAt: "asc" },
      include: {
        table: { select: { id: true, number: true } },
        orderItems: {
          include: { menuItem: { select: { id: true, name: true, category: { select: { name: true } } } } },
        },
      },
    });
  }
}

module.exports = new OrdersRepository();
