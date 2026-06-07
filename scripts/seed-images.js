"use strict";
require("dotenv").config();

const axios    = require("axios");
const FormData = require("form-data");
const fs       = require("fs");
const path     = require("path");

const BASE = "http://localhost:5000/api/v1";

// Pexels free images — stable direct URLs, no auth needed
const IMAGE_MAP = [
  { keys: ["chai","adrak","ginger tea"],         url: "https://images.pexels.com/photos/1581484/pexels-photo-1581484.jpeg?w=400" },
  { keys: ["tea","green tea","masala"],           url: "https://images.pexels.com/photos/1493080/pexels-photo-1493080.jpeg?w=400" },
  { keys: ["coffee","cappuccino","latte","espresso"], url: "https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?w=400" },
  { keys: ["cold coffee","iced coffee"],          url: "https://images.pexels.com/photos/2074122/pexels-photo-2074122.jpeg?w=400" },
  { keys: ["shake","smoothie","milkshake"],       url: "https://images.pexels.com/photos/3727250/pexels-photo-3727250.jpeg?w=400" },
  { keys: ["juice","lassi"],                      url: "https://images.pexels.com/photos/1059905/pexels-photo-1059905.jpeg?w=400" },
  { keys: ["cold drink","soda","soft drink"],     url: "https://images.pexels.com/photos/3671089/pexels-photo-3671089.jpeg?w=400" },
  { keys: ["burger","patty"],                     url: "https://images.pexels.com/photos/1639557/pexels-photo-1639557.jpeg?w=400" },
  { keys: ["pizza"],                              url: "https://images.pexels.com/photos/2619970/pexels-photo-2619970.jpeg?w=400" },
  { keys: ["sandwich","sub"],                     url: "https://images.pexels.com/photos/2955819/pexels-photo-2955819.jpeg?w=400" },
  { keys: ["bread","butter","toast","bun"],       url: "https://images.pexels.com/photos/1775043/pexels-photo-1775043.jpeg?w=400" },
  { keys: ["egg","omelette","omelette"],          url: "https://images.pexels.com/photos/2103949/pexels-photo-2103949.jpeg?w=400" },
  { keys: ["pasta","noodle","spaghetti"],         url: "https://images.pexels.com/photos/1279330/pexels-photo-1279330.jpeg?w=400" },
  { keys: ["biryani","rice","pulao"],             url: "https://images.pexels.com/photos/1624487/pexels-photo-1624487.jpeg?w=400" },
  { keys: ["curry","gravy","dal"],                url: "https://images.pexels.com/photos/2338407/pexels-photo-2338407.jpeg?w=400" },
  { keys: ["dosa","idli","uttapam"],              url: "https://images.pexels.com/photos/5560763/pexels-photo-5560763.jpeg?w=400" },
  { keys: ["paratha","roti","chapati","naan"],    url: "https://images.pexels.com/photos/6261/food-plate-eating-breakfast.jpg?w=400" },
  { keys: ["samosa","tikki","kachori"],           url: "https://images.pexels.com/photos/2116094/pexels-photo-2116094.jpeg?w=400" },
  { keys: ["momos","dumpling"],                   url: "https://images.pexels.com/photos/955137/pexels-photo-955137.jpeg?w=400" },
  { keys: ["fries","chips","potato"],             url: "https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?w=400" },
  { keys: ["nuggets","wing"],                     url: "https://images.pexels.com/photos/2338407/pexels-photo-2338407.jpeg?w=400" },
  { keys: ["garlic bread","garlic"],              url: "https://images.pexels.com/photos/1775043/pexels-photo-1775043.jpeg?w=400" },
  { keys: ["brownie","chocolate","dessert"],      url: "https://images.pexels.com/photos/2067396/pexels-photo-2067396.jpeg?w=400" },
  { keys: ["cake","pastry","muffin"],             url: "https://images.pexels.com/photos/1126359/pexels-photo-1126359.jpeg?w=400" },
  { keys: ["ice cream","kulfi","sundae"],         url: "https://images.pexels.com/photos/1352278/pexels-photo-1352278.jpeg?w=400" },
  { keys: ["waffle","pancake"],                   url: "https://images.pexels.com/photos/376464/pexels-photo-376464.jpeg?w=400" },
  { keys: ["salad","veg salad"],                  url: "https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?w=400" },
];

const DEFAULT_URL = "https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?w=400";

function pickImage(name) {
  const lower = name.toLowerCase();
  for (const entry of IMAGE_MAP) {
    if (entry.keys.some((k) => lower.includes(k))) return entry.url;
  }
  return DEFAULT_URL;
}

async function downloadToBuffer(url) {
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 15000,
    maxRedirects: 5,
    headers: { "User-Agent": "Mozilla/5.0 CafeSystem/1.0" },
  });
  return Buffer.from(res.data);
}

async function main() {
  console.log("\n🌱 SEEDING MENU ITEM IMAGES\n");

  // ── Login ──────────────────────────────────────────────────────────────────
  const lr = await axios.post(`${BASE}/auth/login`, {
    email: "admin@cafesystem.com",
    password: "Admin@1234",
  });
  const token   = lr.data.data.accessToken;
  const headers = { Authorization: `Bearer ${token}` };
  console.log("✅ Logged in as", lr.data.data.user.name, "\n");

  // ── Fetch all items ────────────────────────────────────────────────────────
  let page = 1;
  const allItems = [];
  while (true) {
    const r = await axios.get(`${BASE}/menu/items`, { headers, params: { page, limit: 50 } });
    allItems.push(...(r.data.data || []));
    if (page >= r.data.pagination.totalPages) break;
    page++;
  }
  console.log(`📋 Found ${allItems.length} menu items\n`);

  let updated = 0, skipped = 0, failed = 0;

  for (const item of allItems) {
    if (item.imageUrl) {
      console.log(`⏭  "${item.name}" — already has image`);
      skipped++;
      continue;
    }

    const imgUrl = pickImage(item.name);
    console.log(`📷  "${item.name}" ← ${imgUrl.split("?")[0].split("/").pop()}`);

    try {
      // Download to memory buffer
      const imgBuffer = await downloadToBuffer(imgUrl);

      // Build multipart FormData from buffer
      const fd = new FormData();
      fd.append("name",       item.name);
      fd.append("categoryId", item.categoryId);
      fd.append("price",      String(parseFloat(item.price)));
      if (item.description) fd.append("description", item.description);
      // Append buffer as file
      fd.append("image", imgBuffer, {
        filename:    `${item.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}.jpg`,
        contentType: "image/jpeg",
        knownLength: imgBuffer.length,
      });

      const res = await axios.put(`${BASE}/menu/items/${item.id}`, fd, {
        headers: { ...headers, ...fd.getHeaders() },
        maxBodyLength: 15 * 1024 * 1024,
        timeout: 30000,
      });

      const saved = res.data.data;
      if (saved.imageUrl) {
        console.log(`   ✅ Saved: ${saved.imageUrl.substring(0, 70)}...`);
        updated++;
      } else {
        console.log(`   ⚠️  No imageUrl returned — Cloudinary may not be configured`);
        failed++;
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      console.log(`   ❌ Failed: ${msg}`);
      failed++;
    }

    // Small delay between requests
    await new Promise((r) => setTimeout(r, 200));
  }

  console.log(`\n${"═".repeat(40)}`);
  console.log(`✅ Updated : ${updated}`);
  console.log(`⏭  Skipped : ${skipped} (already had images)`);
  console.log(`❌ Failed  : ${failed}`);
  console.log(`${"═".repeat(40)}\n`);
}

main().catch((err) => {
  console.error("\n❌ Script error:", err.response?.data || err.message);
  process.exit(1);
});
