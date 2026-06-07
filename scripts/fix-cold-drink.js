"use strict";
require("dotenv").config();
const axios = require("axios");
const FormData = require("form-data");
const BASE = "http://localhost:5000/api/v1";

async function main() {
  const lr = await axios.post(`${BASE}/auth/login`, { email:"admin@cafesystem.com", password:"Admin@1234" });
  const token = lr.data.data.accessToken;
  const h = { Authorization: `Bearer ${token}` };

  // Get Cold Drink
  const items = await axios.get(`${BASE}/menu/items?limit=50`, { headers: h });
  const item = items.data.data.find(i => i.name === "Cold Drink");
  if (!item) { console.log("Cold Drink not found"); return; }
  if (item.imageUrl) { console.log("Cold Drink already has image:", item.imageUrl); return; }

  // Download a working image
  const imgRes = await axios.get("https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?w=400", {
    responseType: "arraybuffer", headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000
  });
  const buf = Buffer.from(imgRes.data);
  console.log("Downloaded:", buf.length, "bytes");

  const fd = new FormData();
  fd.append("name", item.name);
  fd.append("categoryId", item.categoryId);
  fd.append("price", String(parseFloat(item.price)));
  fd.append("image", buf, { filename:"cold-drink.jpg", contentType:"image/jpeg", knownLength: buf.length });

  const res = await axios.put(`${BASE}/menu/items/${item.id}`, fd, {
    headers: { ...h, ...fd.getHeaders() }, maxBodyLength: 15*1024*1024, timeout:30000
  });
  console.log("✅ Cold Drink imageUrl:", res.data.data.imageUrl);
}

main().catch(e => console.error("❌", e.response?.data || e.message));
