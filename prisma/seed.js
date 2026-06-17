"use strict";

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

// ── All permissions (module × action combinations) ───────────────────────────
const PERMISSIONS = [
  // Dashboard
  { module: "DASHBOARD",     action: "VIEW" },
  // Orders
  { module: "ORDERS",        action: "VIEW" },
  { module: "ORDERS",        action: "CREATE" },
  { module: "ORDERS",        action: "EDIT" },
  { module: "ORDERS",        action: "DELETE" },
  { module: "ORDERS",        action: "EXPORT" },
  // Menu
  { module: "MENU",          action: "VIEW" },
  { module: "MENU",          action: "CREATE" },
  { module: "MENU",          action: "EDIT" },
  { module: "MENU",          action: "DELETE" },
  { module: "MENU",          action: "EXPORT" },
  // Tables
  { module: "TABLES",        action: "VIEW" },
  { module: "TABLES",        action: "CREATE" },
  { module: "TABLES",        action: "EDIT" },
  { module: "TABLES",        action: "DELETE" },
  // Billing
  { module: "BILLING",       action: "VIEW" },
  { module: "BILLING",       action: "CREATE" },
  { module: "BILLING",       action: "EXPORT" },
  // Invoices
  { module: "INVOICES",      action: "VIEW" },
  { module: "INVOICES",      action: "EXPORT" },
  // Kitchen
  { module: "KITCHEN",       action: "VIEW" },
  { module: "KITCHEN",       action: "EDIT" },
  // Staff
  { module: "STAFF",         action: "VIEW" },
  { module: "STAFF",         action: "CREATE" },
  { module: "STAFF",         action: "EDIT" },
  { module: "STAFF",         action: "DELETE" },
  // Reports
  { module: "REPORTS",       action: "VIEW" },
  { module: "REPORTS",       action: "EXPORT" },
  // Notifications
  { module: "NOTIFICATIONS", action: "VIEW" },
  // Settings
  { module: "SETTINGS",      action: "VIEW" },
  { module: "SETTINGS",      action: "EDIT" },
  // Roles
  { module: "ROLES",         action: "VIEW" },
  { module: "ROLES",         action: "CREATE" },
  { module: "ROLES",         action: "EDIT" },
  { module: "ROLES",         action: "DELETE" },
  // Audit
  { module: "AUDIT",         action: "VIEW" },
  // Print
  { module: "PRINT",         action: "VIEW" },
  { module: "PRINT",         action: "CREATE" },
  { module: "PRINT",         action: "EDIT" },
  // Reviews
  { module: "REVIEWS",       action: "VIEW" },
  { module: "REVIEWS",       action: "CREATE" },
  { module: "REVIEWS",       action: "EDIT" },
  { module: "REVIEWS",       action: "DELETE" },
];

// ── Role → permission sets ────────────────────────────────────────────────────
function allPerms(permissions) {
  return permissions.map((p) => `${p.module}:${p.action}`);
}

const ROLE_PERMISSIONS = {
  "Super Admin": allPerms(PERMISSIONS), // All

  "Manager": [
    "DASHBOARD:VIEW",
    "ORDERS:VIEW", "ORDERS:CREATE", "ORDERS:EDIT", "ORDERS:DELETE", "ORDERS:EXPORT",
    "MENU:VIEW", "MENU:CREATE", "MENU:EDIT", "MENU:DELETE", "MENU:EXPORT",
    "TABLES:VIEW", "TABLES:CREATE", "TABLES:EDIT", "TABLES:DELETE",
    "BILLING:VIEW", "BILLING:CREATE", "BILLING:EXPORT",
    "INVOICES:VIEW", "INVOICES:EXPORT",
    "KITCHEN:VIEW", "KITCHEN:EDIT",
    "STAFF:VIEW", "STAFF:CREATE", "STAFF:EDIT",
    "REPORTS:VIEW", "REPORTS:EXPORT",
    "NOTIFICATIONS:VIEW",
    "SETTINGS:VIEW",
    "PRINT:VIEW", "PRINT:CREATE", "PRINT:EDIT",
    "REVIEWS:VIEW", "REVIEWS:CREATE", "REVIEWS:EDIT", "REVIEWS:DELETE",
  ],

  "Cashier": [
    "DASHBOARD:VIEW",
    "ORDERS:VIEW", "ORDERS:CREATE", "ORDERS:EDIT",
    "BILLING:VIEW", "BILLING:CREATE",
    "INVOICES:VIEW",
    "TABLES:VIEW",
    "PRINT:VIEW", "PRINT:CREATE", "PRINT:EDIT",
  ],

  "Waiter": [
    "DASHBOARD:VIEW",
    "ORDERS:VIEW", "ORDERS:CREATE", "ORDERS:EDIT",
    "TABLES:VIEW",
    "KITCHEN:VIEW",
  ],

  "Kitchen Staff": [
    "DASHBOARD:VIEW",
    "ORDERS:VIEW",
    "KITCHEN:VIEW", "KITCHEN:EDIT",
  ],
};

// ── Default settings ─────────────────────────────────────────────────────────
const DEFAULT_SETTINGS = [
  {
    key:      "cafe.general",
    value:    { name: "Cafe Delight", gstin: "22AAAAA0000A1Z5", email: "contact@cafedelight.com", phone: "9876543210", address: "123 Cafe Street, Food City", openTime: "08:00", closeTime: "22:00" },
    category: "cafe",
  },
  {
    key:      "cafe.billing",
    value:    { gstPercentage: 5, currency: "INR", serviceChargePercentage: 0, discountEnabled: true },
    category: "cafe",
  },
  {
    key:      "cafe.printer",
    value:    { printerIp: "192.168.1.100", defaultCopies: 1, autoPrintKOT: true, paperWidth: "80mm" },
    category: "cafe",
  },
  {
    key:      "cafe.notifications",
    value:    { smsEnabled: false, emailEnabled: true, whatsappEnabled: false },
    category: "cafe",
  },
];

// ── Default categories and menu items ─────────────────────────────────────────
const DEFAULT_CATEGORIES = [
  { name: "Coffee",   description: "Hot & Cold Coffee",    sortOrder: 1 },
  { name: "Tea",      description: "Assorted Teas",         sortOrder: 2 },
  { name: "Food",     description: "Main Course",           sortOrder: 3 },
  { name: "Snacks",   description: "Light Bites",           sortOrder: 4 },
  { name: "Desserts", description: "Sweet Delights",        sortOrder: 5 },
  { name: "Beverages",description: "Cold Beverages & Juices",sortOrder: 6 },
];

const DEFAULT_MENU_ITEMS = [
  { name: "Cappuccino",       category: "Coffee",    price: 180, description: "Rich espresso with steamed milk foam" },
  { name: "Latte",            category: "Coffee",    price: 190, description: "Espresso with creamy steamed milk" },
  { name: "Cold Coffee",      category: "Coffee",    price: 160, description: "Chilled blended coffee" },
  { name: "Masala Chai",      category: "Tea",       price: 80,  description: "Indian spiced tea" },
  { name: "Green Tea",        category: "Tea",       price: 90,  description: "Refreshing green tea" },
  { name: "Margherita Pizza", category: "Food",      price: 350, description: "Classic tomato and mozzarella" },
  { name: "Pasta Alfredo",    category: "Food",      price: 280, description: "Creamy white sauce pasta" },
  { name: "Veg Burger",       category: "Food",      price: 220, description: "Crispy veggie patty burger" },
  { name: "Caesar Salad",     category: "Snacks",    price: 220, description: "Romaine lettuce with caesar dressing" },
  { name: "French Fries",     category: "Snacks",    price: 130, description: "Crispy golden fries" },
  { name: "Brownie",          category: "Desserts",  price: 120, description: "Warm chocolate brownie" },
  { name: "Cold Drink",       category: "Beverages", price: 80,  description: "Assorted cold beverages" },
];

// ── Default tables ────────────────────────────────────────────────────────────
const DEFAULT_TABLES = [
  { number: 1, capacity: 2, area: "WINDOW" },
  { number: 2, capacity: 4, area: "INDOOR" },
  { number: 3, capacity: 4, area: "INDOOR" },
  { number: 4, capacity: 6, area: "INDOOR" },
  { number: 5, capacity: 2, area: "OUTDOOR" },
  { number: 6, capacity: 4, area: "OUTDOOR" },
  { number: 7, capacity: 8, area: "INDOOR" },
  { number: 8, capacity: 2, area: "WINDOW" },
];

async function main() {
  console.log("🌱 Seeding database...\n");

  // ── 1. Permissions ───────────────────────────────────────────────────────────
  console.log("Creating permissions...");
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { module_action: { module: perm.module, action: perm.action } },
      update: {},
      create: perm,
    });
  }
  const allPermsDB = await prisma.permission.findMany();
  const permMap = {};
  allPermsDB.forEach((p) => { permMap[`${p.module}:${p.action}`] = p.id; });
  console.log(`✅ ${allPermsDB.length} permissions created`);

  // ── 2. Roles ─────────────────────────────────────────────────────────────────
  console.log("Creating roles...");
  for (const [roleName, permKeys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where:  { name: roleName },
      update: {},
      create: { name: roleName, isSystem: roleName === "Super Admin" },
    });

    // Set permissions
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const permIds = permKeys.map((k) => permMap[k]).filter(Boolean);
    if (permIds.length > 0) {
      await prisma.rolePermission.createMany({
        data:            permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates:  true,
      });
    }
  }
  console.log(`✅ ${Object.keys(ROLE_PERMISSIONS).length} roles created`);

  // ── 3. Super Admin User ───────────────────────────────────────────────────────
  console.log("Creating Super Admin user...");
  const superAdminRole = await prisma.role.findUnique({ where: { name: "Super Admin" } });
  const hashedPassword = await bcrypt.hash("Admin@1234", 12);

  await prisma.user.upsert({
    where:  { email: "admin@cafesystem.com" },
    update: {},
    create: {
      name:       "Super Admin",
      email:      "admin@cafesystem.com",
      password:   hashedPassword,
      roleId:     superAdminRole.id,
      status:     "ACTIVE",
      isVerified: true,
    },
  });
  console.log("✅ Super Admin created — email: admin@cafesystem.com | pass: Admin@1234");

  // ── 4. Demo Staff Users ───────────────────────────────────────────────────────
  const managerRole       = await prisma.role.findUnique({ where: { name: "Manager" } });
  const cashierRole       = await prisma.role.findUnique({ where: { name: "Cashier" } });
  const kitchenRole       = await prisma.role.findUnique({ where: { name: "Kitchen Staff" } });
  const waiterRole        = await prisma.role.findUnique({ where: { name: "Waiter" } });

  const demoStaff = [
    { name: "Rahul Sharma", email: "manager@cafe.com",  roleId: managerRole.id,  dutyTime: "09:00 AM - 05:00 PM" },
    { name: "Priya Singh",  email: "cashier@cafe.com",  roleId: cashierRole.id,  dutyTime: "11:00 AM - 07:00 PM" },
    { name: "Ramu Kumar",   email: "kitchen@cafe.com",  roleId: kitchenRole.id,  dutyTime: "08:00 AM - 04:00 PM" },
    { name: "Aisha Khan",   email: "waiter@cafe.com",   roleId: waiterRole.id,   dutyTime: "12:00 PM - 08:00 PM" },
  ];

  const staffPwd = await bcrypt.hash("Staff@1234", 12);
  for (const staff of demoStaff) {
    await prisma.user.upsert({
      where:  { email: staff.email },
      update: {},
      create: { ...staff, password: staffPwd, status: "ACTIVE", isVerified: true },
    });
  }
  console.log("✅ Demo staff created (password: Staff@1234 for all)");

  // ── 5. Categories ─────────────────────────────────────────────────────────────
  console.log("Creating menu categories...");
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where:  { name: cat.name },
      update: {},
      create: cat,
    });
  }
  console.log(`✅ ${DEFAULT_CATEGORIES.length} categories created`);

  // ── 6. Menu Items ─────────────────────────────────────────────────────────────
  console.log("Creating menu items...");
  const categories = await prisma.category.findMany();
  const catMap = {};
  categories.forEach((c) => { catMap[c.name] = c.id; });

  for (const item of DEFAULT_MENU_ITEMS) {
    const existing = await prisma.menuItem.findFirst({
      where: { name: item.name, deletedAt: null },
    });
    if (!existing) {
      await prisma.menuItem.create({
        data: {
          name:        item.name,
          categoryId:  catMap[item.category],
          price:       item.price,
          description: item.description,
          isAvailable: true,
        },
      });
    }
  }
  console.log(`✅ ${DEFAULT_MENU_ITEMS.length} menu items created`);

  // ── 7. Tables ─────────────────────────────────────────────────────────────────
  console.log("Creating tables...");
  const QRCode = require("qrcode");
  for (const t of DEFAULT_TABLES) {
    const existing = await prisma.table.findFirst({ where: { number: t.number, isActive: true } });
    if (!existing) {
      const qrCodeId = `QR-TBL-${t.number}-SEED`;
      const menuUrl  = `http://localhost:3000/menu?table=${t.number}&qr=${qrCodeId}`;
      const dataUrl  = await QRCode.toDataURL(menuUrl, { width: 300, margin: 2 });
      await prisma.table.create({
        data: { ...t, qrCode: dataUrl, qrCodeId, qrGeneratedAt: new Date() },
      });
    }
  }
  console.log(`✅ ${DEFAULT_TABLES.length} tables created`);

  // ── 8. Default Settings ───────────────────────────────────────────────────────
  console.log("Seeding default settings...");
  for (const setting of DEFAULT_SETTINGS) {
    await prisma.settings.upsert({
      where:  { key: setting.key },
      update: {},
      create: setting,
    });
  }
  console.log("✅ Default settings seeded");

  // ── Done ──────────────────────────────────────────────────────────────────────
  console.log("\n🎉 Database seeded successfully!\n");
  console.log("┌─────────────────────────────────────────────┐");
  console.log("│         LOGIN CREDENTIALS                   │");
  console.log("├─────────────────────────────────────────────┤");
  console.log("│ Super Admin  admin@cafesystem.com           │");
  console.log("│ Manager      manager@cafe.com               │");
  console.log("│ Cashier      cashier@cafe.com               │");
  console.log("│ Kitchen      kitchen@cafe.com               │");
  console.log("│ Waiter       waiter@cafe.com                │");
  console.log("│ Password     Admin@1234 / Staff@1234        │");
  console.log("└─────────────────────────────────────────────┘\n");
}

main()
  .catch((e) => { console.error("Seed failed:", e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
