"use strict";

/**
 * reseed-users.js
 * Recreates only the 3 deleted users:
 *   1. Super Admin  — admin@cafesystem.com  / Admin@1234
 *   2. Kitchen Staff (Chef) — kitchen@cafe.com  / Staff@1234
 *   3. Waiter (Server)      — waiter@cafe.com   / Staff@1234
 *
 * Uses upsert so running it multiple times is safe.
 * Does NOT touch any other data.
 */

require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  console.log("\n🔧 Re-seeding deleted users...\n");

  /* ── 1. Hash passwords ──────────────────────────────────────────────── */
  const adminHash = await bcrypt.hash("Admin@1234", 12);
  const staffHash = await bcrypt.hash("Staff@1234", 12);

  /* ── 2. Fetch roles ─────────────────────────────────────────────────── */
  const superAdminRole  = await prisma.role.findUnique({ where: { name: "Super Admin"  } });
  const kitchenRole     = await prisma.role.findUnique({ where: { name: "Kitchen Staff"} });
  const waiterRole      = await prisma.role.findUnique({ where: { name: "Waiter"       } });

  if (!superAdminRole || !kitchenRole || !waiterRole) {
    console.error("❌ One or more roles not found. Run the full seed first:");
    console.error("   node prisma/seed.js");
    process.exit(1);
  }

  /* ── 3. Upsert users ────────────────────────────────────────────────── */
  const users = [
    {
      label:    "Super Admin",
      email:    "admin@cafesystem.com",
      name:     "Super Admin",
      password: adminHash,
      roleId:   superAdminRole.id,
    },
    {
      label:    "Chef (Kitchen Staff)",
      email:    "kitchen@cafe.com",
      name:     "Ramu Kumar",
      password: staffHash,
      roleId:   kitchenRole.id,
      dutyTime: "08:00 AM - 04:00 PM",
    },
    {
      label:    "Server (Waiter)",
      email:    "waiter@cafe.com",
      name:     "Aisha Khan",
      password: staffHash,
      roleId:   waiterRole.id,
      dutyTime: "12:00 PM - 08:00 PM",
    },
  ];

  for (const u of users) {
    const { label, ...data } = u;

    // If user was hard-deleted (not just soft-deleted), upsert creates fresh
    const result = await prisma.user.upsert({
      where:  { email: data.email },
      update: {
        // If it exists but is inactive/locked, restore it
        password:   data.password,
        status:     "ACTIVE",
        isVerified: true,
        deletedAt:  null,
        loginAttempts: 0,
        lockedUntil:   null,
      },
      create: {
        name:       data.name,
        email:      data.email,
        password:   data.password,
        roleId:     data.roleId,
        dutyTime:   data.dutyTime || null,
        status:     "ACTIVE",
        isVerified: true,
      },
    });

    console.log(`✅ ${label}`);
    console.log(`   Email : ${result.email}`);
    console.log(`   Role  : ${label}`);
    console.log(`   Status: ${result.status}\n`);
  }

  /* ── 4. Print credentials summary ──────────────────────────────────── */
  console.log("┌──────────────────────────────────────────────────────────┐");
  console.log("│                  LOGIN CREDENTIALS                       │");
  console.log("├──────────────────────────────────────────────────────────┤");
  console.log("│  Role          Email                  Password           │");
  console.log("├──────────────────────────────────────────────────────────┤");
  console.log("│  Super Admin   admin@cafesystem.com   Admin@1234         │");
  console.log("│  Chef          kitchen@cafe.com       Staff@1234         │");
  console.log("│  Server        waiter@cafe.com        Staff@1234         │");
  console.log("└──────────────────────────────────────────────────────────┘\n");
}

main()
  .catch((e) => {
    console.error("❌ Reseed failed:", e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
