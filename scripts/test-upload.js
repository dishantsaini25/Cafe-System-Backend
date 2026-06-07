/**
 * Test image upload end-to-end
 * Run: node scripts/test-upload.js
 */
require("dotenv").config();
const axios  = require("axios");
const FormData = require("form-data");
const fs     = require("fs");
const path   = require("path");
const https  = require("https");

const BASE = "http://localhost:5000/api/v1";

async function main() {
  // 1. Login
  const lr = await axios.post(`${BASE}/auth/login`, {
    email: "admin@cafesystem.com", password: "Admin@1234"
  });
  const token = lr.data.data.accessToken;
  const headers = { Authorization: `Bearer ${token}` };
  console.log("✅ Login OK");

  // 2. Get first category
  const cats = await axios.get(`${BASE}/menu/categories`, { headers });
  const catId = cats.data.data[0].id;
  console.log("✅ Category:", cats.data.data[0].name, catId);

  // 3. Download a small test image
  const imgPath = path.join(__dirname, "test-image.jpg");
  await new Promise((res, rej) => {
    const file = fs.createWriteStream(imgPath);
    https.get("https://res.cloudinary.com/demo/image/upload/w_200/sample.jpg", (r) => {
      r.pipe(file);
      file.on("finish", () => { file.close(); res(); });
    }).on("error", rej);
  });
  console.log("✅ Test image downloaded");

  // 4. Upload menu item WITH image
  const fd = new FormData();
  fd.append("name",        "Test Upload Item");
  fd.append("categoryId",  catId);
  fd.append("price",       "99");
  fd.append("description", "Testing image upload");
  fd.append("image",       fs.createReadStream(imgPath), { filename: "test.jpg", contentType: "image/jpeg" });

  const res = await axios.post(`${BASE}/menu/items`, fd, {
    headers: { ...headers, ...fd.getHeaders() },
  });

  console.log("✅ Item created:", res.data.data.name);
  console.log("✅ imageUrl:", res.data.data.imageUrl || "NULL — Cloudinary issue");
  console.log("✅ imagePublicId:", res.data.data.imagePublicId || "NULL");

  // Cleanup
  fs.unlinkSync(imgPath);
  // Delete test item
  await axios.delete(`${BASE}/menu/items/${res.data.data.id}`, { headers });
  console.log("✅ Test item cleaned up");
}

main().catch((e) => {
  console.error("❌ Test failed:", e.response?.data || e.message);
  process.exit(1);
});
