"use strict";

const router = require("express").Router();

// ── Module Routes ────────────────────────────────────────────────────────────
const authRoutes          = require("../modules/auth/auth.routes");
const usersRoutes         = require("../modules/users/users.routes");
const rolesRoutes         = require("../modules/roles/roles.routes");
const menuRoutes          = require("../modules/menu/menu.routes");
const tablesRoutes        = require("../modules/tables/tables.routes");
const ordersRoutes        = require("../modules/orders/orders.routes");
const kitchenRoutes       = require("../modules/kitchen/kitchen.routes");
const billingRoutes       = require("../modules/billing/billing.routes");
const invoicesRoutes      = require("../modules/invoices/invoices.routes");
const reportsRoutes       = require("../modules/reports/reports.routes");
const notificationsRoutes = require("../modules/notifications/notifications.routes");
const settingsRoutes      = require("../modules/settings/settings.routes");
const printRoutes         = require("../modules/print/print.routes");
const searchRoutes        = require("../modules/search/search.routes");
const reviewsRoutes       = require("../modules/reviews/reviews.routes");
const upsellRoutes        = require("../modules/upsell/upsell.routes");
const loyaltyRoutes       = require("../modules/loyalty/loyalty.routes");

// ── Mount ─────────────────────────────────────────────────────────────────────
router.use("/auth",          authRoutes);
router.use("/users",         usersRoutes);
router.use("/roles",         rolesRoutes);
router.use("/menu",          menuRoutes);
router.use("/tables",        tablesRoutes);
router.use("/orders",        ordersRoutes);
router.use("/kitchen",       kitchenRoutes);
router.use("/billing",       billingRoutes);
router.use("/invoices",      invoicesRoutes);
router.use("/reports",       reportsRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/settings",      settingsRoutes);
router.use("/print",         printRoutes);
router.use("/search",        searchRoutes);
router.use("/reviews",       reviewsRoutes);
router.use("/upsell",        upsellRoutes);
router.use("/loyalty",       loyaltyRoutes);

module.exports = router;
