/**
 * Seed starter upsell pairs using menu item names
 * Run: node prisma/seed-upsell.js
 */
"use strict";
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

// Name-based pairs — works regardless of IDs
const PAIRS = [
  { trigger: "Cappuccino",       suggested: "Brownie",          message: "Cappuccino aur Brownie — ek perfect combo! 🍫" },
  { trigger: "Latte",            suggested: "Brownie",          message: "Latte ke saath warm brownie try karo! ☕" },
  { trigger: "Cold Coffee",      suggested: "French Fries",     message: "Cold coffee aur fries — snack time hai! 🍟" },
  { trigger: "Pasta Alfredo",    suggested: "Cold Drink",       message: "Pasta ke saath ek cold drink le lo! 🥤" },
  { trigger: "Margherita Pizza", suggested: "Cold Drink",       message: "Pizza aur cold drink — classic combo! 🍕" },
  { trigger: "Veg Burger",       suggested: "French Fries",     message: "Burger ke saath fries toh banti hai! 🍔🍟" },
  { trigger: "Masala Chai",      suggested: "Caesar Salad",     message: "Chai ke saath kuch healthy bhi kha lo! 🥗" },
  { trigger: "Green Tea",        suggested: "Caesar Salad",     message: "Green tea aur salad — healthy combo! 💚" },
];

async function main() {
  let seeded = 0;
  for (const p of PAIRS) {
    const [t, s] = await Promise.all([
      prisma.menuItem.findFirst({ where: { name: { contains: p.trigger,   mode: "insensitive" }, deletedAt: null } }),
      prisma.menuItem.findFirst({ where: { name: { contains: p.suggested, mode: "insensitive" }, deletedAt: null } }),
    ]);
    if (!t || !s) { console.log(`  ⚠️  Skipped: ${p.trigger} → ${p.suggested} (item not found)`); continue; }
    if (t.id === s.id) continue;
    await prisma.upsellPair.upsert({
      where:  { triggerItemId_suggestedItemId: { triggerItemId: t.id, suggestedItemId: s.id } },
      update: { message: p.message, isActive: true },
      create: { triggerItemId: t.id, suggestedItemId: s.id, message: p.message, isActive: true },
    });
    console.log(`  ✅ ${p.trigger} → ${p.suggested}`);
    seeded++;
  }
  console.log(`\nSeeded ${seeded} upsell pairs.`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
