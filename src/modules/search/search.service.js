"use strict";

const { prisma } = require("../../config/database");

class SearchService {
  async globalSearch(q, type) {
    if (!q || q.trim().length < 2) return [];
    const term = q.trim();

    const searches = [];

    if (!type || type === "orders") {
      searches.push(
        prisma.order.findMany({
          where: {
            deletedAt: null,
            OR: [
              { orderNumber: { contains: term, mode: "insensitive" } },
              { customerName: { contains: term, mode: "insensitive" } },
            ],
          },
          take: 5,
          select: { id: true, orderNumber: true, status: true, total: true, createdAt: true,
                    table: { select: { number: true } } },
        }).then(r => r.map(o => ({ type: "order", ...o })))
      );
    }

    if (!type || type === "bills") {
      searches.push(
        prisma.bill.findMany({
          where: { billNumber: { contains: term, mode: "insensitive" } },
          take: 5,
          select: { id: true, billNumber: true, total: true, paymentMode: true, createdAt: true,
                    table: { select: { number: true } } },
        }).then(r => r.map(b => ({ type: "bill", ...b })))
      );
    }

    if (!type || type === "menu") {
      searches.push(
        prisma.menuItem.findMany({
          where: {
            deletedAt: null,
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { description: { contains: term, mode: "insensitive" } },
            ],
          },
          take: 5,
          select: { id: true, name: true, price: true, isAvailable: true,
                    category: { select: { name: true } } },
        }).then(r => r.map(m => ({ type: "menu", ...m })))
      );
    }

    if (!type || type === "staff") {
      searches.push(
        prisma.user.findMany({
          where: {
            deletedAt: null,
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
            ],
          },
          take: 5,
          select: { id: true, name: true, email: true, status: true,
                    role: { select: { name: true } } },
        }).then(r => r.map(u => ({ type: "staff", ...u })))
      );
    }

    const results = await Promise.all(searches);
    return results.flat().slice(0, 20);
  }
}

module.exports = new SearchService();
