"use strict";

const { prisma } = require("../../config/database");
const { NotFoundError, AppError } = require("../../utils/errors");

// ── Configurable thresholds (can be moved to Settings later) ─────────────────
const STAMP_THRESHOLD     = 1000;  // min order total to earn a stamp
const REWARD_5_STAMPS     = { type: "DISCOUNT_10_PCT",  label: "10% Off your next bill!" };
const REWARD_10_STAMPS    = { type: "FREE_DESSERT",     label: "1 Free Dessert!" };

function getNextReward(stamps) {
  if (stamps < 5)  return { stampsNeeded: 5 - stamps,  reward: REWARD_5_STAMPS };
  if (stamps < 10) return { stampsNeeded: 10 - stamps, reward: REWARD_10_STAMPS };
  return { stampsNeeded: 0, reward: null, message: "You've unlocked all rewards! 🎉" };
}

function getUnlockedRewards(stamps) {
  const rewards = [];
  if (stamps >= 5)  rewards.push({ ...REWARD_5_STAMPS,  stamps: 5  });
  if (stamps >= 10) rewards.push({ ...REWARD_10_STAMPS, stamps: 10 });
  return rewards;
}

class LoyaltyService {
  // ── Public: lookup by phone ───────────────────────────────────────────────
  async getCard(phone) {
    const card = await prisma.loyaltyCard.findUnique({ where: { phone } });
    if (!card) return null;
    return this._format(card);
  }

  // ── Internal: called after billing — award stamp if eligible ─────────────
  async processOrder(phone, customerName, orderTotal) {
    if (!phone) return null;
    const total = parseFloat(orderTotal);

    let card = await prisma.loyaltyCard.findUnique({ where: { phone } });

    if (!card) {
      card = await prisma.loyaltyCard.create({
        data: { phone, customerName: customerName || null, stampsCount: 0, totalSpent: 0 },
      });
    }

    const earnedStamp = total >= STAMP_THRESHOLD;
    const newStamps   = earnedStamp ? card.stampsCount + 1 : card.stampsCount;
    const newSpent    = parseFloat(card.totalSpent) + total;

    const updated = await prisma.loyaltyCard.update({
      where: { phone },
      data: {
        stampsCount:  newStamps,
        totalSpent:   newSpent,
        customerName: customerName || card.customerName,
      },
    });

    return { card: this._format(updated), earnedStamp, orderTotal: total };
  }

  // ── Admin: get all cards ──────────────────────────────────────────────────
  async getAll({ page = 1, limit = 20, search } = {}) {
    const p    = Math.max(1, parseInt(page) || 1);
    const l    = Math.min(100, parseInt(limit) || 20);
    const where = search
      ? { OR: [
          { phone: { contains: search } },
          { customerName: { contains: search, mode: "insensitive" } },
        ]}
      : {};
    const [cards, total] = await Promise.all([
      prisma.loyaltyCard.findMany({
        where, skip: (p - 1) * l, take: l,
        orderBy: { stampsCount: "desc" },
      }),
      prisma.loyaltyCard.count({ where }),
    ]);
    return { cards: cards.map(c => this._format(c)), pagination: { page: p, limit: l, total } };
  }

  // ── Admin: manually adjust stamps ────────────────────────────────────────
  async adjustStamps(id, delta, reason) {
    const card = await prisma.loyaltyCard.findUnique({ where: { id } });
    if (!card) throw new NotFoundError("Loyalty card");
    const newCount = Math.max(0, card.stampsCount + parseInt(delta));
    const updated  = await prisma.loyaltyCard.update({
      where: { id }, data: { stampsCount: newCount },
    });
    return this._format(updated);
  }

  // ── Admin: create/upsert card manually ────────────────────────────────────
  async upsertCard({ phone, customerName }) {
    const card = await prisma.loyaltyCard.upsert({
      where:  { phone },
      update: { customerName: customerName || undefined },
      create: { phone, customerName: customerName || null },
    });
    return this._format(card);
  }

  // ── Format helper ─────────────────────────────────────────────────────────
  _format(card) {
    return {
      id:           card.id,
      phone:        card.phone,
      customerName: card.customerName,
      stampsCount:  card.stampsCount,
      totalSpent:   parseFloat(card.totalSpent),
      unlockedRewards: getUnlockedRewards(card.stampsCount),
      nextReward:      getNextReward(card.stampsCount),
      stampThreshold:  STAMP_THRESHOLD,
      isActive:     card.isActive,
      createdAt:    card.createdAt,
      updatedAt:    card.updatedAt,
    };
  }
}

module.exports = new LoyaltyService();
module.exports.LoyaltyService = LoyaltyService;
