"use strict";

const { prisma } = require("../../config/database");

class BillingRepository {
  async findAll({ skip, take, dateFilter }) {
    const where = { ...(dateFilter && { createdAt: dateFilter }) };
    const [bills, total] = await Promise.all([
      prisma.bill.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          order: {
            include: {
              orderItems: { include: { menuItem: { select: { id: true, name: true } } } },
            },
          },
          table: { select: { id: true, number: true } },
          processedBy: { select: { id: true, name: true } },
        },
      }),
      prisma.bill.count({ where }),
    ]);
    return { bills, total };
  }

  async findById(id) {
    return prisma.bill.findUnique({
      where: { id },
      include: {
        order: {
          include: {
            orderItems: { include: { menuItem: { select: { id: true, name: true } } } },
          },
        },
        table: { select: { id: true, number: true } },
        processedBy: { select: { id: true, name: true } },
        invoice: true,
      },
    });
  }

  async findByOrderId(orderId) {
    return prisma.bill.findUnique({ where: { orderId } });
  }

  async create(data) {
    return prisma.bill.create({
      data,
      include: {
        order: {
          include: {
            orderItems: true,
            table: { select: { id: true, number: true } },
          },
        },
        table: { select: { id: true, number: true } },
        processedBy: { select: { id: true, name: true } },
      },
    });
  }
}

module.exports = new BillingRepository();
