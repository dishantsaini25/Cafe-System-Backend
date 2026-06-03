"use strict";

const { prisma } = require("../../config/database");
const dayjs = require("dayjs");
const { cache } = require("../../config/redis");

class ReportsService {
  async getDashboardStats() {
    const cached = await cache.get("dashboard:stats");
    if (cached) return cached;

    const today = dayjs().startOf("day").toDate();
    const todayEnd = dayjs().endOf("day").toDate();

    const [
      todayRevenue,
      totalOrders,
      pendingOrders,
      completedOrders,
      tableStats,
    ] = await Promise.all([
      prisma.bill.aggregate({
        where: { createdAt: { gte: today, lte: todayEnd } },
        _sum: { total: true },
      }),
      prisma.order.count({ where: { createdAt: { gte: today }, deletedAt: null } }),
      prisma.order.count({
        where: { status: { in: ["PENDING", "CONFIRMED", "IN_KITCHEN", "READY"] }, deletedAt: null },
      }),
      prisma.order.count({ where: { status: "SERVED", createdAt: { gte: today }, deletedAt: null } }),
      prisma.table.groupBy({ by: ["status"], _count: { id: true } }),
    ]);

    const stats = {
      todayRevenue: parseFloat(todayRevenue._sum?.total || 0).toFixed(2),
      totalOrders,
      pendingOrders,
      completedOrders,
      tables: tableStats.reduce((acc, t) => {
        acc[t.status.toLowerCase()] = t._count.id;
        return acc;
      }, {}),
    };

    await cache.set("dashboard:stats", stats, 30); // 30s cache
    return stats;
  }

  async getSalesReport(range) {
    const now = dayjs();
    let startDate, groupFormat, labels;

    if (range === "daily") {
      startDate = now.subtract(7, "day").startOf("day").toDate();
      groupFormat = "YYYY-MM-DD";
    } else if (range === "weekly") {
      startDate = now.subtract(4, "week").startOf("week").toDate();
      groupFormat = "YYYY-[W]WW";
    } else {
      startDate = now.subtract(6, "month").startOf("month").toDate();
      groupFormat = "YYYY-MM";
    }

    const bills = await prisma.bill.findMany({
      where: { createdAt: { gte: startDate } },
      select: { total: true, createdAt: true },
    });

    // Group by period
    const grouped = bills.reduce((acc, bill) => {
      const key = dayjs(bill.createdAt).format(groupFormat);
      if (!acc[key]) acc[key] = { period: key, sales: 0, count: 0 };
      acc[key].sales += parseFloat(bill.total);
      acc[key].count += 1;
      return acc;
    }, {});

    return Object.values(grouped).sort((a, b) => a.period.localeCompare(b.period));
  }

  async getTopItems(limit = 10) {
    const items = await prisma.orderItem.groupBy({
      by: ["itemName"],
      _sum: { quantity: true },
      _count: { id: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: limit,
    });
    return items.map((i) => ({
      name: i.itemName,
      totalSold: i._sum.quantity,
      orderCount: i._count.id,
    }));
  }

  async getCategoryReport() {
    const items = await prisma.orderItem.findMany({
      include: { menuItem: { include: { category: { select: { name: true } } } } },
    });

    const grouped = items.reduce((acc, item) => {
      const cat = item.menuItem?.category?.name || "Unknown";
      if (!acc[cat]) acc[cat] = { category: cat, totalSold: 0, revenue: 0 };
      acc[cat].totalSold += item.quantity;
      acc[cat].revenue += parseFloat(item.subtotal);
      return acc;
    }, {});

    return Object.values(grouped).sort((a, b) => b.revenue - a.revenue);
  }

  async getTaxReport(range) {
    const startDate = range === "monthly"
      ? dayjs().subtract(1, "month").toDate()
      : range === "weekly"
      ? dayjs().subtract(7, "day").toDate()
      : dayjs().startOf("day").toDate();

    const result = await prisma.bill.aggregate({
      where: { createdAt: { gte: startDate } },
      _sum: { subtotal: true, cgst: true, sgst: true, tax: true, total: true, discount: true },
      _count: { id: true },
    });

    return {
      billCount: result._count.id,
      subtotal: parseFloat(result._sum.subtotal || 0).toFixed(2),
      cgst: parseFloat(result._sum.cgst || 0).toFixed(2),
      sgst: parseFloat(result._sum.sgst || 0).toFixed(2),
      totalTax: parseFloat(result._sum.tax || 0).toFixed(2),
      discount: parseFloat(result._sum.discount || 0).toFixed(2),
      grandTotal: parseFloat(result._sum.total || 0).toFixed(2),
    };
  }

  async getStaffReport() {
    const staff = await prisma.user.findMany({
      where: { deletedAt: null },
      include: {
        orders: {
          where: { deletedAt: null },
          select: { id: true, total: true, status: true },
        },
        role: { select: { name: true } },
      },
    });

    return staff.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role.name,
      totalOrders: s.orders.length,
      completedOrders: s.orders.filter((o) => o.status === "SERVED").length,
      totalRevenue: s.orders
        .filter((o) => o.status === "SERVED")
        .reduce((sum, o) => sum + parseFloat(o.total), 0)
        .toFixed(2),
    }));
  }
}

module.exports = new ReportsService();
