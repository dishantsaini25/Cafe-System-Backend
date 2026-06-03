# CAFE MANAGEMENT SYSTEM — COMPLETE BACKEND ANALYSIS REPORT
## Phase 1: Frontend Analysis → Backend Requirements

---

## SECTION 1: FRONTEND OVERVIEW

**Project:** Cafe Management System  
**Frontend Stack:** Next.js 16 (App Router), React 19, Tailwind CSS v4, Recharts  
**Frontend Base Path:** All admin routes under `/admin/**`  
**Current State:** Complete UI shell with 100% mock data — NO backend calls exist yet

---

## SECTION 2: ALL PAGES & MODULES

| Route | Module | Sub-Modules |
|-------|--------|-------------|
| `/admin` | Dashboard | Stats Cards, Weekly Sales Chart, Top Items Pie, Live Orders Feed |
| `/admin/orders` | Order Management | Live Orders, Order History, Order Status Pipeline |
| `/admin/menu` | Menu Management | Menu Items CRUD, Categories CRUD |
| `/admin/tables` | Table Management | Table CRUD, QR Code Grid, Link QR |
| `/admin/billing` | Billing | Bill History, Bill Detail View, Thermal Print, Time Filters |
| `/admin/invoices` | Invoices | Invoice List, Thermal Receipt Preview, PDF Download, Time Filters |
| `/admin/kitchen` | Kitchen Display | KDS Cards, Accept/Serve Workflow, Priority Orders, Beep Alert |
| `/admin/staff` | Staff Management | Staff CRUD, Role Assignment, Password Management |
| `/admin/reports` | Reports | Sales Bar Chart, Inventory Line Chart, CSV Export |
| `/admin/notifications` | Notifications | System Alerts, Login Activity Log, Channel Settings |
| `/admin/roles` | RBAC | Role CRUD, Permission Checkboxes |
| `/admin/settings` | Settings | General Cafe Settings, Billing/Tax Settings |
| `/admin/print` | Print Queue | Job Queue, Printer Configuration |

---

## SECTION 3: ALL FORMS & VALIDATION REQUIREMENTS

### 3.1 Authentication Forms (MISSING — needs to be built)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Email | email | required, valid email, exists in DB |
| Password | password | required, min 8 chars |
| Remember Me | checkbox | optional |

### 3.2 Staff Form (`/admin/staff`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Full Name | text | required, min 2, max 100 |
| Email Address | email | required, unique, valid email |
| Password | password | required (create), optional (edit), min 8, bcrypt hash |
| Assign Role | select | required, must exist in roles table |
| Duty Time | text | required, format validation |

### 3.3 Menu Item Form (`/admin/menu`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Item Name | text | required, min 2, max 200 |
| Category | select | required, FK to categories |
| Price | number | required, positive decimal |
| Category Info / Description | textarea | optional, max 500 |
| Image | file | optional, jpg/png, max 2MB (Cloudinary) |
| Available | boolean | default true |

### 3.4 Category Form (`/admin/menu`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Category Name | text | required, unique, min 2, max 100 |
| Description | text | optional |

### 3.5 Table Form (`/admin/tables`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Table Number | number | required, unique, positive integer |
| Capacity | number | required, 1–20 |
| Area | select | required, enum: Indoor/Outdoor/Window |

### 3.6 Link QR Form (`/admin/tables`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Table ID | select | required, FK |
| QR Code ID | text | required, unique identifier |

### 3.7 Role Form (`/admin/roles`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Role Name | text | required, unique, min 2 |
| Permissions | checkbox array | at least one required |

### 3.8 Settings — General (`/admin/settings`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Cafe Name | text | required, min 2, max 200 |
| GSTIN | text | required, GST format (15 alphanumeric) |
| Email | email | required, valid email |
| Phone | text | required, Indian mobile format |
| Address | textarea | required |
| Opening Time | time | required, HH:MM |
| Closing Time | time | required, HH:MM, after opening |

### 3.9 Settings — Billing (`/admin/settings`)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| GST Percentage | number | required, 0–28 |
| Currency | select | required, enum: INR/USD |

### 3.10 Order Form (Create Order — needs to be built)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Table ID | FK | required, table must exist, status=Free |
| Items Array | array | min 1 item |
| Item ID | FK | required, must exist, must be available |
| Quantity | number | required, min 1 |
| Notes | text | optional per item |
| Customer Name | text | optional |

### 3.11 Bill Form (Generate Bill)
| Field | Type | Backend Validation |
|-------|------|--------------------|
| Order ID | FK | required, order must be served |
| Payment Mode | select | required, enum: cash/card/upi/wallet |
| Discount | number | optional, 0–100% |
| Service Charge | number | optional |

---

## SECTION 4: DETECTED DATA MODELS

### 4.1 User (Staff)
```
id, name, email, password (hashed), roleId (FK), phone, dutyTime,
avatar, isActive, isVerified, lastLogin, loginAttempts,
lockedUntil, passwordResetToken, passwordResetExpiry,
emailVerificationToken, createdAt, updatedAt, deletedAt
```

### 4.2 Role
```
id, name (unique), description, isSystem (bool), createdAt, updatedAt
```

### 4.3 Permission
```
id, module (string), action (enum: VIEW/CREATE/EDIT/DELETE/EXPORT),
description, createdAt
```

### 4.4 RolePermission (Junction)
```
id, roleId (FK), permissionId (FK), createdAt
```

### 4.5 Table
```
id, number (unique), capacity, area (enum), status (enum: FREE/OCCUPIED/RESERVED),
qrCode, qrCodeId (unique), qrGeneratedAt, isActive, createdAt, updatedAt
```

### 4.6 Category
```
id, name (unique), description, sortOrder, isActive, createdAt, updatedAt
```

### 4.7 MenuItem
```
id, name, categoryId (FK), price, description, imageUrl, imagePublicId,
isAvailable, tags (json array), variants (json), addons (json),
sortOrder, createdAt, updatedAt, deletedAt
```

### 4.8 Order
```
id, orderNumber (unique), tableId (FK), userId (created by, FK),
customerName, status (enum), notes, subtotal, tax, discount,
serviceCharge, total, paymentMode (nullable), isPaid,
timeline (json array of status changes), createdAt, updatedAt, deletedAt
```

### 4.9 OrderItem
```
id, orderId (FK), menuItemId (FK), itemName (snapshot), itemPrice (snapshot),
quantity, notes, createdAt
```

### 4.10 Bill
```
id, billNumber (unique), orderId (FK, unique), tableId (FK),
subtotal, tax, cgst, sgst, discount, serviceCharge, total,
paymentMode (enum), isPaid, paidAt, processedBy (FK User),
createdAt, updatedAt
```

### 4.11 Invoice
```
id, invoiceNumber (unique), billId (FK, unique), orderId (FK),
subtotal, cgst, sgst, totalTax, total, pdfUrl,
emailSentAt, createdAt
```

### 4.12 Notification
```
id, userId (FK nullable), type (enum), title, message, isRead,
channel (enum: IN_APP/EMAIL/SMS/WHATSAPP), metadata (json), createdAt
```

### 4.13 AuditLog
```
id, userId (FK nullable), action, module, targetId, targetType,
changes (json), ipAddress, userAgent, createdAt
```

### 4.14 Settings (Key-Value Store)
```
id, key (unique), value (json), category, updatedBy (FK), updatedAt
```

### 4.15 RefreshToken
```
id, userId (FK), token (hashed), ipAddress, userAgent,
expiresAt, revokedAt, createdAt
```

### 4.16 ActivityLog
```
id, userId (FK), action, description, ipAddress, createdAt
```

### 4.17 FileUpload
```
id, filename, originalName, mimeType, size, url, publicId (Cloudinary),
uploadedBy (FK), entityType, entityId, createdAt
```

### 4.18 PrintJob
```
id, type (enum: KOT/BILL/INVOICE), referenceId, referenceType,
status (enum: PENDING/PRINTING/DONE/FAILED), copies, createdAt, updatedAt
```

---

## SECTION 5: ENTITY RELATIONSHIPS

```
User ──────────── Role (M:1)
Role ──────────── Permission (M:N via RolePermission)
Table ─────────── Order (1:N)
Order ─────────── OrderItem (1:N)
Order ─────────── Bill (1:1)
Bill ──────────── Invoice (1:1)
MenuItem ──────── OrderItem (1:N)
MenuItem ──────── Category (M:1)
User ──────────── AuditLog (1:N)
User ──────────── Notification (1:N)
User ──────────── RefreshToken (1:N)
Order ─────────── PrintJob (1:N)
Bill ──────────── PrintJob (1:N)
```

---

## SECTION 6: ORDER STATUS PIPELINE

```
PENDING → CONFIRMED → IN_KITCHEN → READY → SERVED → CLOSED
                                         → CANCELLED (any stage before SERVED)
```

**Frontend Maps:**
- `pending` = PENDING
- `confirmed` = CONFIRMED
- `preparing` = IN_KITCHEN
- `ready` = READY
- `served` = SERVED

**Backend needs to enforce:**
- Status can only move FORWARD (no downgrade except CANCELLED)
- Table status auto-updates: PENDING → Table=OCCUPIED, CLOSED → Table=FREE
- On SERVED: auto-generate Bill and Invoice
- Kitchen staff can only update: CONFIRMED → IN_KITCHEN → READY
- Manager/Cashier can do full pipeline

---

## SECTION 7: REAL-TIME SOCKET.IO EVENTS REQUIRED

### Namespaces:
- `/admin` — for admin dashboard users
- `/kitchen` — for kitchen display terminals

### Events to Emit (Server → Client):
| Event | Payload | Trigger |
|-------|---------|---------|
| `order:new` | full order object | New order created |
| `order:confirmed` | {orderId, status} | Order accepted |
| `order:kitchen` | full order with items | Order sent to kitchen |
| `order:ready` | {orderId, tableId} | Kitchen marks ready |
| `order:served` | {orderId, tableId} | Order served |
| `order:cancelled` | {orderId, tableId} | Order cancelled |
| `table:status` | {tableId, status} | Table free/occupied |
| `notification:new` | notification object | Any alert triggered |
| `dashboard:update` | stats object | On any order/bill change |
| `billing:created` | bill object | Bill generated |
| `invoice:generated` | invoice object | Invoice created |
| `kitchen:beep` | {orderId} | New order for kitchen |

### Events to Listen (Client → Server):
| Event | Action |
|-------|--------|
| `join:admin` | Join admin room |
| `join:kitchen` | Join kitchen room |
| `order:accept` | Change status to CONFIRMED |
| `order:serve` | Change status to SERVED |

---

## SECTION 8: API REQUIREMENTS MAPPING

### AUTH MODULE
```
POST   /api/v1/auth/login              → Login, get JWT + refresh token
POST   /api/v1/auth/logout             → Revoke refresh token
POST   /api/v1/auth/refresh            → Get new access token
POST   /api/v1/auth/forgot-password    → Send reset email
POST   /api/v1/auth/reset-password     → Reset with token
POST   /api/v1/auth/change-password    → Change password (authenticated)
GET    /api/v1/auth/me                 → Get current user profile
POST   /api/v1/auth/verify-email       → Verify email token
```

### USERS / STAFF MODULE
```
GET    /api/v1/users                   → List staff (paginated, filterable)
POST   /api/v1/users                   → Create staff member
GET    /api/v1/users/:id               → Get staff detail
PUT    /api/v1/users/:id               → Update staff
DELETE /api/v1/users/:id               → Soft delete staff
PATCH  /api/v1/users/:id/status        → Toggle active/inactive
PATCH  /api/v1/users/:id/role          → Change role assignment
```

### ROLES MODULE
```
GET    /api/v1/roles                   → List all roles
POST   /api/v1/roles                   → Create role
GET    /api/v1/roles/:id               → Get role with permissions
PUT    /api/v1/roles/:id               → Update role + permissions
DELETE /api/v1/roles/:id               → Delete role (if not in use)
GET    /api/v1/permissions             → List all permissions
```

### TABLES MODULE
```
GET    /api/v1/tables                  → List all tables (+ status)
POST   /api/v1/tables                  → Create table
GET    /api/v1/tables/:id              → Get table detail + QR
PUT    /api/v1/tables/:id              → Update table
DELETE /api/v1/tables/:id              → Delete table
PATCH  /api/v1/tables/:id/status       → Update table status
POST   /api/v1/tables/:id/qr           → Generate/regenerate QR
GET    /api/v1/tables/:id/qr/download  → Download QR as PDF
POST   /api/v1/tables/link-qr          → Link QR code ID to table
GET    /api/v1/tables/qr/:qrCodeId     → Validate QR (customer scan)
```

### MENU MODULE
```
GET    /api/v1/menu/categories         → List categories
POST   /api/v1/menu/categories         → Create category
PUT    /api/v1/menu/categories/:id     → Update category
DELETE /api/v1/menu/categories/:id     → Delete category
GET    /api/v1/menu/items              → List items (paginated, by category)
POST   /api/v1/menu/items              → Create item (with image upload)
GET    /api/v1/menu/items/:id          → Get item detail
PUT    /api/v1/menu/items/:id          → Update item (with image)
DELETE /api/v1/menu/items/:id          → Soft delete item
PATCH  /api/v1/menu/items/:id/toggle   → Toggle availability
GET    /api/v1/menu/public             → Public menu for QR scan customers
```

### ORDERS MODULE
```
GET    /api/v1/orders                  → List orders (paginated, filterable by status/date)
POST   /api/v1/orders                  → Create new order
GET    /api/v1/orders/:id              → Get order detail + items
PATCH  /api/v1/orders/:id/status       → Update order status
PUT    /api/v1/orders/:id              → Update order items (only if PENDING)
DELETE /api/v1/orders/:id              → Cancel order (soft delete)
GET    /api/v1/orders/live             → Get only active (non-served) orders
GET    /api/v1/orders/history          → Get served/completed orders
GET    /api/v1/orders/:id/timeline     → Get order status timeline
```

### KITCHEN MODULE
```
GET    /api/v1/kitchen/orders          → Get CONFIRMED/IN_KITCHEN orders for KDS
PATCH  /api/v1/kitchen/:id/accept      → Mark IN_KITCHEN (CONFIRMED → IN_KITCHEN)
PATCH  /api/v1/kitchen/:id/ready       → Mark READY (IN_KITCHEN → READY)
```

### BILLING MODULE
```
GET    /api/v1/billing                 → List bills (paginated, time filter)
POST   /api/v1/billing                 → Generate bill from order
GET    /api/v1/billing/:id             → Get bill detail
GET    /api/v1/billing/:id/print       → Get printable bill data
POST   /api/v1/billing/split           → Split bill (advanced)
```

### INVOICES MODULE
```
GET    /api/v1/invoices                → List invoices (paginated, time filter)
GET    /api/v1/invoices/:id            → Get invoice detail
GET    /api/v1/invoices/:id/pdf        → Generate/download invoice PDF
POST   /api/v1/invoices/:id/email      → Email invoice to customer
```

### REPORTS MODULE
```
GET    /api/v1/reports/dashboard       → Dashboard stats (revenue, orders, pending, completed)
GET    /api/v1/reports/sales           → Sales report (range: daily/weekly/monthly)
GET    /api/v1/reports/items           → Top selling items
GET    /api/v1/reports/categories      → Sales by category
GET    /api/v1/reports/staff           → Staff performance
GET    /api/v1/reports/tax             → Tax/GST report
GET    /api/v1/reports/export          → Export (CSV/Excel/PDF) with ?type=sales|items
```

### NOTIFICATIONS MODULE
```
GET    /api/v1/notifications           → Get user notifications (paginated)
PATCH  /api/v1/notifications/:id/read  → Mark as read
PATCH  /api/v1/notifications/read-all  → Mark all as read
GET    /api/v1/notifications/settings  → Get notification channel settings
PUT    /api/v1/notifications/settings  → Update notification channel settings
POST   /api/v1/notifications/test      → Send test notification
GET    /api/v1/notifications/login-logs→ Get login activity log
```

### SETTINGS MODULE
```
GET    /api/v1/settings/cafe           → Get cafe general settings
PUT    /api/v1/settings/cafe           → Update cafe settings
GET    /api/v1/settings/billing        → Get billing/tax settings
PUT    /api/v1/settings/billing        → Update billing settings
GET    /api/v1/settings/printer        → Get printer config
PUT    /api/v1/settings/printer        → Update printer config
```

### PRINT MODULE
```
GET    /api/v1/print/queue             → Get print queue
POST   /api/v1/print/job               → Add job to queue
PATCH  /api/v1/print/job/:id/execute   → Execute print job
DELETE /api/v1/print/job/:id           → Remove job from queue
```

### SEARCH
```
GET    /api/v1/search?q=&type=         → Global search (orders, bills, menu items)
```

### AUDIT LOGS
```
GET    /api/v1/audit                   → Get audit logs (paginated, filterable)
```

---

## SECTION 9: RBAC PERMISSION MATRIX

### Modules (8 Frontend Permissions mapped to backend modules):

| Frontend Permission | Backend Module | Actions |
|--------------------|----------------|---------|
| View Dashboard | dashboard | VIEW |
| Manage Menu | menu | VIEW, CREATE, EDIT, DELETE, EXPORT |
| Manage Tables | tables | VIEW, CREATE, EDIT, DELETE |
| Process Orders | orders, kitchen | VIEW, CREATE, EDIT |
| View Billing | billing, invoices | VIEW, EXPORT |
| Manage Staff | users | VIEW, CREATE, EDIT, DELETE |
| View Reports | reports | VIEW, EXPORT |
| Configure System | settings, roles, audit | VIEW, CREATE, EDIT, DELETE |

### Default Role → Permission Mapping:

| Role | Permissions |
|------|-------------|
| Super Admin | ALL permissions on ALL modules |
| Manager | All except Configure System (partial) |
| Cashier | Process Orders + View Billing |
| Waiter | Process Orders (VIEW + CREATE only) |
| Kitchen Staff | Process Orders (IN_KITCHEN → READY only) |

---

## SECTION 10: SECURITY REQUIREMENTS

### JWT Auth Flow
```
Login → access_token (15 min) + refresh_token (7 days, httpOnly cookie)
Every API request → Bearer token in Authorization header
Token expiry → Use refresh endpoint to get new access_token
Logout → Revoke refresh token in DB
```

### ABAC (Attribute-Based Access Control)
Beyond RBAC, these attribute checks are required:
- A waiter can only VIEW/UPDATE orders they created (ownership check)
- Kitchen staff can only update orders assigned to kitchen (status check)
- A cashier can only generate bills for SERVED orders (state check)
- Staff cannot modify their own role or permissions (self-modification protection)
- Super admin cannot be deleted by another admin

### Account Lockout
- 5 failed login attempts → lock account for 15 minutes
- Log all failed attempts with IP address

### Rate Limiting
- Auth endpoints: 10 req/15min per IP
- API endpoints: 100 req/min per user
- Export endpoints: 5 req/min per user

---

## SECTION 11: BACKGROUND JOBS (BullMQ)

| Job | Queue | Trigger |
|-----|-------|---------|
| Send invoice email | `email-queue` | On invoice creation |
| Send SMS notification | `sms-queue` | On order ready |
| Generate PDF invoice | `pdf-queue` | On bill creation |
| Generate QR code | `qr-queue` | On table creation/regenerate |
| Clean up expired refresh tokens | `cleanup-queue` | Cron: daily |
| Generate daily reports | `reports-queue` | Cron: midnight |
| Unlock locked accounts | `auth-queue` | Cron: every 15 min |

---

## SECTION 12: WEBSOCKET ROOM STRUCTURE

```
Rooms:
  admin          → All admin dashboard users
  kitchen        → Kitchen display terminals
  table:{id}     → Per-table customer session
  user:{id}      → Per-user notifications

Flow:
  New Order Created:
    → emit to 'kitchen' (order:new + kitchen:beep)
    → emit to 'admin' (dashboard:update, order:new)
    → emit to 'table:{tableId}' (table:status → OCCUPIED)

  Kitchen Ready:
    → emit to 'admin' (order:ready)
    → emit to 'table:{tableId}' (notification:orderReady for customer)

  Bill Created:
    → emit to 'admin' (billing:created, dashboard:update)
    → emit to 'table:{tableId}' (table:status → FREE)
```

---

## SECTION 13: NOTIFICATION TRIGGERS

| Event | Channel | Recipients |
|-------|---------|------------|
| Order Created | In-App + SMS/WhatsApp | Kitchen Staff + Manager |
| Order Ready | In-App + SMS | Waiter assigned to table |
| Invoice Generated | Email (PDF attached) | Customer (if email provided) |
| Password Reset | Email | Staff member |
| Email Verification | Email | Staff member |
| Account Locked | Email | Staff member |
| Low Stock (future) | Email + SMS | Manager |

---

## SECTION 14: SUMMARY — WHAT NEEDS TO BE BUILT

### Frontend Additions Needed:
1. **Login Page** (`/login`) — email + password form, JWT storage
2. **Auth Guard** in `admin/layout.jsx` — redirect to login if no valid token
3. **Dynamic user in Header** — show name/role from JWT payload
4. **API Service Layer** — axios/fetch wrapper with token refresh interceptor
5. **Permission-aware rendering** — hide nav items based on user role
6. **Real-time integration** — Socket.io client in layout + per-page handlers
7. **Image upload UI** — in menu item form (drag/drop or file input)

### Backend Architecture:
- **13 REST modules** with full CRUD
- **2 Socket.io namespaces** (admin, kitchen)
- **7 BullMQ job queues**
- **Complete Prisma schema** with 18 models
- **5 cron jobs**
- **JWT + Refresh Token auth**
- **Full RBAC + ABAC**
- **Winston logging**
- **Redis caching** for settings, menu, dashboard stats

---

*End of Phase 1 Analysis Report*
*Next: Phase 2 — Backend Architecture + Prisma Schema Generation*
