"use strict";
require("dotenv").config();
const axios = require("axios");
const BASE = "http://localhost:5000/api/v1";

async function main() {
  // Login
  const lr = await axios.post(BASE + "/auth/login", { email: "admin@cafesystem.com", password: "Admin@1234" });
  const h  = { Authorization: "Bearer " + lr.data.data.accessToken, "Content-Type": "application/json" };
  console.log("✅ Logged in\n");

  // Reset any OCCUPIED tables back to FREE first
  const tables = await axios.get(BASE + "/tables", { headers: h });
  for (const t of tables.data.data) {
    if (t.status === "OCCUPIED") {
      await axios.patch(BASE + "/tables/" + t.id + "/status", { status: "FREE" }, { headers: h });
      console.log(`Reset Table ${t.number} → FREE`);
    }
  }

  // Get a FREE table
  const tList = await axios.get(BASE + "/tables", { headers: h });
  const freeTable = tList.data.data.find(t => t.status === "FREE");
  if (!freeTable) { console.log("No free tables!"); return; }
  console.log(`Using Table ${freeTable.number} | current status: ${freeTable.status}`);

  // Get a menu item
  const items = await axios.get(BASE + "/menu/items?limit=1&available=true", { headers: h });
  const menuId = items.data.data[0].id;

  // STEP 1: Create order → table should become OCCUPIED
  const ord = await axios.post(BASE + "/orders", {
    tableId: freeTable.id,
    items: [{ menuItemId: menuId, quantity: 1 }],
  }, { headers: h });
  const orderId = ord.data.data.id;
  console.log(`\nOrder created: ${ord.data.data.orderNumber}`);

  await new Promise(r => setTimeout(r, 200));
  const t1 = await axios.get(BASE + "/tables/" + freeTable.id, { headers: h });
  console.log(`Table ${freeTable.number} after CREATE : ${t1.data.data.status} ${t1.data.data.status === "OCCUPIED" ? "✅" : "❌"}`);

  // STEP 2: Cancel order → table should become FREE
  await axios.delete(BASE + "/orders/" + orderId, { headers: h });
  console.log(`Order ${ord.data.data.orderNumber} CANCELLED`);

  await new Promise(r => setTimeout(r, 300));
  const t2 = await axios.get(BASE + "/tables/" + freeTable.id, { headers: h });
  const finalStatus = t2.data.data.status;
  console.log(`Table ${freeTable.number} after CANCEL: ${finalStatus} ${finalStatus === "FREE" ? "✅ FIX WORKS!" : "❌ Still occupied"}`);

  console.log("\n" + "═".repeat(40));
  if (finalStatus === "FREE") {
    console.log("✅ PASS: Cancel order → table FREE");
  } else {
    console.log("❌ FAIL: Table still occupied after cancel");
    process.exit(1);
  }
}

main().catch(e => {
  console.error("❌ Error:", e.response?.data?.message || e.message);
  process.exit(1);
});
