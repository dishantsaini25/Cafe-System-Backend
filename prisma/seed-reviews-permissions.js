/**
 * One-time script: add REVIEWS permissions to DB + assign to roles
 * Run: node prisma/seed-reviews-permissions.js
 */
"use strict";

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const REVIEWS_PERMISSIONS = [
  { module: "REVIEWS", action: "VIEW" },
  { module: "REVIEWS", action: "CREATE" },
  { module: "REVIEWS", action: "EDIT" },
  { module: "REVIEWS", action: "DELETE" },
];

// Roles that should get REVIEWS access (those that have SETTINGS:VIEW)
const ROLES_WITH_REVIEWS = ["Super Admin", "Manager"];

async function main() {
  console.log("Adding REVIEWS permissions...");

  // 1. Upsert each permission
  const permIds = [];
  for (const p of REVIEWS_PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where:  { module_action: { module: p.module, action: p.action } },
      update: {},
      create: { module: p.module, action: p.action, description: `${p.action} reviews` },
    });
    permIds.push(perm.id);
    console.log(`  ✅ Permission: ${p.module}:${p.action} (${perm.id})`);
  }

  // 2. Assign all REVIEWS permissions to matching roles
  for (const roleName of ROLES_WITH_REVIEWS) {
    const role = await prisma.role.findFirst({ where: { name: roleName } });
    if (!role) { console.log(`  ⚠️  Role not found: ${roleName}`); continue; }

    for (const permId of permIds) {
      await prisma.rolePermission.upsert({
        where:  { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
    console.log(`  ✅ Assigned REVIEWS permissions to role: ${roleName}`);
  }

  // 3. Also add VIEW to Cashier and Waiter so they can access /feedback public
  // (no admin permissions needed — /feedback is public, no auth required)

  console.log("\n✅ REVIEWS permissions setup complete!");

  // Show summary
  const total = await prisma.permission.count({ where: { module: "REVIEWS" } });
  console.log(`   Total REVIEWS permissions in DB: ${total}`);
}

main()
  .catch((err) => { console.error("❌ Failed:", err.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
