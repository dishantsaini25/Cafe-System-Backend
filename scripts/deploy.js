#!/usr/bin/env node
/**
 * PRODUCTION DEPLOYMENT SCRIPT
 * Run: node scripts/deploy.js
 *
 * This script safely:
 * 1. Generates the Prisma client
 * 2. Runs pending migrations (safe, never drops data)
 * 3. Optionally seeds if DB is empty
 */

"use strict";

const { execSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");

const path  = require("path");
const PRISMA = path.join(process.cwd(), "node_modules", ".bin", "prisma");

const run = (cmd, label) => {
  console.log(`\n▶  ${label}...`);
  try {
    execSync(cmd.replace("node_modules/.bin/prisma", `"${PRISMA}"`), { stdio: "inherit", cwd: process.cwd() });
    console.log(`✅  ${label} — done`);
  } catch (err) {
    console.error(`❌  ${label} — FAILED`);
    console.error(err.message);
    process.exit(1);
  }
};

async function main() {
  console.log("═══════════════════════════════════════");
  console.log("  CAFE SYSTEM — DEPLOYMENT STARTED");
  console.log("═══════════════════════════════════════");
  console.log(`  NODE_ENV : ${process.env.NODE_ENV || "not set"}`);
  console.log(`  DATABASE : ${(process.env.DATABASE_URL || "").replace(/:([^:@]+)@/, ":***@")}`);
  console.log("═══════════════════════════════════════\n");

  // Step 1: Generate Prisma client
  run("node_modules/.bin/prisma generate", "Prisma Client Generate");

  // Step 2: Run migrations (safe — only applies pending ones)
  run("node_modules/.bin/prisma migrate deploy", "Database Migrations");

  // Step 2b: Ensure REVIEWS permissions exist (idempotent)
  run("node prisma/seed-reviews-permissions.js", "Reviews Permissions Sync");

  // Step 3: Seed if DB is empty (check user count)
  const prisma = new PrismaClient();
  try {
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      console.log("\n▶  Database is empty — running seeder...");
      run("node prisma/seed.js", "Database Seed");
    } else {
      console.log(`\nℹ️  Database has ${userCount} user(s) — skipping seed`);
    }
  } catch (err) {
    console.warn("⚠️  Could not check user count — skipping seed:", err.message);
  } finally {
    await prisma.$disconnect();
  }

  console.log("\n═══════════════════════════════════════");
  console.log("  ✅ DEPLOYMENT COMPLETE — Server ready");
  console.log("═══════════════════════════════════════\n");
}

main().catch((err) => {
  console.error("Deployment script failed:", err);
  process.exit(1);
});
