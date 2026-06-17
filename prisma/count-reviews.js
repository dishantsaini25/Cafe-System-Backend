const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
async function run() {
  const total = await p.reviewTemplate.count();
  const by = await p.reviewTemplate.groupBy({ by: ["rating"], _count: { rating: true }, orderBy: { rating: "asc" } });
  console.log("Total templates in DB:", total);
  by.forEach(r => console.log(`  ${r.rating}-star: ${r._count.rating}`));
  await p.$disconnect();
}
run().catch(console.error);
