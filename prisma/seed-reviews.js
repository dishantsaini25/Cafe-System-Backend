/**
 * Seed starter review templates
 * Run: node prisma/seed-reviews.js
 */
"use strict";

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const TEMPLATES = [
  // 5-star
  { rating: 5, comment: "Absolutely loved the cozy ambience and the cats were adorable!", category: "Vibe" },
  { rating: 5, comment: "The coffee was exceptional — best latte I've had in the city.", category: "Food" },
  { rating: 5, comment: "Staff was incredibly warm and attentive throughout our visit.", category: "Service" },
  { rating: 5, comment: "Perfect place to unwind with friends. The vibe is unmatched!", category: "Vibe" },
  { rating: 5, comment: "Every dish was fresh and delicious. The cat cafe experience is unique!", category: "Food" },
  { rating: 5, comment: "Great value for money. Will definitely visit again!", category: "Value" },

  // 4-star
  { rating: 4, comment: "Really enjoyed the visit! The cats were friendly and the food was tasty.", category: "General" },
  { rating: 4, comment: "Good coffee and great atmosphere. A lovely afternoon well spent.", category: "Ambience" },
  { rating: 4, comment: "Friendly staff and beautiful space. Would love to come back.", category: "Service" },
  { rating: 4, comment: "Enjoyed our time here — the menu variety is impressive.", category: "Food" },
  { rating: 4, comment: "Nice concept, well executed. The cats are a wonderful touch.", category: "Vibe" },

  // 3-star (negative — internally captured)
  { rating: 3, comment: "Service was slow", category: "Service" },
  { rating: 3, comment: "Food took too long to arrive", category: "Food" },
  { rating: 3, comment: "The place was too crowded", category: "Ambience" },
  { rating: 3, comment: "Overpriced for the portion size", category: "Value" },

  // 2-star (negative)
  { rating: 2, comment: "Staff was rude or inattentive", category: "Service" },
  { rating: 2, comment: "Food quality was disappointing", category: "Food" },
  { rating: 2, comment: "Place was not clean", category: "Ambience" },

  // 1-star (negative)
  { rating: 1, comment: "Very poor experience overall", category: "General" },
  { rating: 1, comment: "Wrong order delivered", category: "Service" },
  { rating: 1, comment: "Food was cold and stale", category: "Food" },
];

async function main() {
  console.log("Seeding review templates...");
  let count = 0;
  for (const t of TEMPLATES) {
    await prisma.reviewTemplate.upsert({
      where: { id: `seed-${t.rating}-${t.comment.slice(0,20).replace(/\s/g,"-")}` },
      // upsert by synthetic id won't match so always creates — use create directly
      create: t,
      update: t,
    }).catch(async () => {
      // If upsert fails, just create
      await prisma.reviewTemplate.create({ data: t }).catch(() => {});
    });
    count++;
  }
  console.log(`Seeded ${count} review templates.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
