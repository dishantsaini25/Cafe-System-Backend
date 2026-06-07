/**
 * Test Cloudinary connection
 * Run: node scripts/test-cloudinary.js
 */
require("dotenv").config();
const { cloudinary } = require("../src/config/cloudinary");

async function test() {
  const name  = process.env.CLOUDINARY_CLOUD_NAME;
  const key   = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;

  console.log("\n=== CLOUDINARY CONFIG CHECK ===");
  console.log("Cloud Name :", name  === "your_cloud_name" ? "❌ NOT SET" : `✅ ${name}`);
  console.log("API Key    :", key   === "your_api_key"    ? "❌ NOT SET" : `✅ ${key?.slice(0,8)}...`);
  console.log("API Secret :", secret === "your_api_secret" ? "❌ NOT SET" : "✅ Set");

  if (name === "your_cloud_name" || key === "your_api_key") {
    console.log("\n❌ Cloudinary is NOT configured.");
    console.log("\n📋 HOW TO SETUP:");
    console.log("1. Go to https://cloudinary.com → Sign up FREE");
    console.log("2. Dashboard → API Keys → Copy cloud_name, api_key, api_secret");
    console.log("3. Update .env:");
    console.log("   CLOUDINARY_CLOUD_NAME=your_actual_cloud_name");
    console.log("   CLOUDINARY_API_KEY=your_actual_api_key");
    console.log("   CLOUDINARY_API_SECRET=your_actual_api_secret");
    console.log("4. Restart server: npm run dev");
    process.exit(1);
  }

  try {
    const result = await cloudinary.api.ping();
    console.log("\n✅ Cloudinary connection SUCCESS:", result.status);
  } catch (err) {
    console.log("\n❌ Cloudinary connection FAILED:", err.message);
    process.exit(1);
  }
}

test();
