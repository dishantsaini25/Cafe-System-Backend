"use strict";

const QRCode = require("qrcode");
const tablesRepository = require("./tables.repository");
const { NotFoundError, ConflictError, AppError } = require("../../utils/errors");
const { cache } = require("../../config/redis");
const { getSocketInstance } = require("../../sockets");
const { notifyAll, notifyRoles } = require("../../helpers/notificationCreator");
const logger = require("../../config/logger");

const CACHE_KEY = "all_tables";
const CACHE_TTL = 60;

class TablesService {
  async getAll() {
    const cached = await cache.get(CACHE_KEY);
    if (cached) return cached;

    const tables = await tablesRepository.findAll();
    const result = tables.map((t) => ({
      ...t,
      activeOrders: t._count?.orders || 0,
      currentOrder: t.orders?.[0] || null,
      _count: undefined,
    }));
    await cache.set(CACHE_KEY, result, CACHE_TTL);
    return result;
  }

  async getById(id) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");
    return table;
  }

  async create(data) {
    const existing = await tablesRepository.findByNumber(data.number);
    if (existing) throw new ConflictError(`Table ${data.number} already exists`);

    const table = await tablesRepository.create({
      number: data.number,
      capacity: data.capacity,
      area: data.area || "INDOOR",
    });

    // Auto-generate QR
    const qrData = await this._generateQrData(table);
    await tablesRepository.updateQr(table.id, qrData.dataUrl, qrData.qrCodeId);

    await cache.del(CACHE_KEY);
    logger.info(`Table ${data.number} created`);

    // Notify admins
    notifyRoles(["Super Admin", "Manager"], {
      type:    "SYSTEM_ALERT",
      title:   "New Table Added",
      message: `Table ${data.number} (${data.area || "INDOOR"}, ${data.capacity} persons) has been added.`,
      metadata: { tableId: table.id, number: data.number },
    }).catch(() => {});

    return tablesRepository.findById(table.id);
  }

  async update(id, data) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");

    if (data.number && data.number !== table.number) {
      const existing = await tablesRepository.findByNumber(data.number);
      if (existing) throw new ConflictError(`Table ${data.number} already exists`);
    }

    const updated = await tablesRepository.update(id, {
      ...(data.number && { number: data.number }),
      ...(data.capacity && { capacity: data.capacity }),
      ...(data.area && { area: data.area }),
    });
    await cache.del(CACHE_KEY);
    return updated;
  }

  async delete(id) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");
    if (table.status === "OCCUPIED") throw new ConflictError("Cannot delete an occupied table");
    await tablesRepository.delete(id);
    await cache.del(CACHE_KEY);

    // Notify admins
    notifyRoles(["Super Admin", "Manager"], {
      type:    "SYSTEM_ALERT",
      title:   "Table Deleted",
      message: `Table ${table.number} (${table.area}) has been deleted.`,
      metadata: { tableId: id, number: table.number },
    }).catch(() => {});
  }

  async updateStatus(id, status) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");
    await tablesRepository.updateStatus(id, status);
    await cache.del(CACHE_KEY);

    // Emit real-time table status update
    const io = getSocketInstance();
    if (io) {
      io.to("admin").emit("table:status", { tableId: id, tableNumber: table.number, status });
    }
    return { id, status };
  }

  async regenerateQr(id) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");

    const qrData = await this._generateQrData(table);
    await tablesRepository.updateQr(table.id, qrData.dataUrl, qrData.qrCodeId);
    await cache.del(CACHE_KEY);
    logger.info(`QR regenerated for Table ${table.number}`);
    return { id, qrCode: qrData.dataUrl, qrCodeId: qrData.qrCodeId };
  }

  async linkQr(tableId, qrCodeId) {
    const table = await tablesRepository.findById(tableId);
    if (!table) throw new NotFoundError("Table");
    await tablesRepository.linkQr(tableId, qrCodeId);
    await cache.del(CACHE_KEY);
    return { tableId, qrCodeId };
  }

  async validateQr(qrCodeId) {
    const table = await tablesRepository.findByQrCodeId(qrCodeId);
    if (!table) throw new NotFoundError("QR Code is invalid or table not found");
    // Return session info so frontend can check occupancy
    return {
      id:         table.id,
      number:     table.number,
      capacity:   table.capacity,
      area:       table.area,
      status:     table.status,
      qrCodeId:   table.qrCodeId,
      isOccupied: table.status === "OCCUPIED",
      hasSession: !!table.sessionId,
    };
  }

  /**
   * Smart check-in:
   * 1. If customer sends their existing sessionId AND it matches DB → reconnect (return same sessionId)
   * 2. If table is FREE → new session
   * 3. If table is OCCUPIED by someone else → 409
   */
  async checkIn(qrCodeId, tableId, existingSessionId = null) {
    const table = await tablesRepository.findByQrCodeId(qrCodeId);
    if (!table)               throw new NotFoundError("Invalid QR code.");
    if (table.id !== tableId) throw new AppError("QR/table mismatch.", 400, "QR_TABLE_MISMATCH");
    if (!table.isActive)      throw new AppError("Table is not in service.", 400, "TABLE_INACTIVE");

    // Case 1: Customer already has a valid session for THIS table → reconnect
    if (existingSessionId && table.sessionId === existingSessionId) {
      logger.info(`[CheckIn] Table ${table.number} reconnect, session=${existingSessionId.slice(0,8)}…`);
      return {
        sessionId:   existingSessionId,
        tableId:     table.id,
        tableNumber: table.number,
        reconnected: true,
      };
    }

    // Case 2: Table occupied by a DIFFERENT session → block
    if (table.status === "OCCUPIED" && table.sessionId) {
      throw new AppError(
        "This table is currently occupied by another guest. Please ask a staff member for assistance.",
        409,
        "TABLE_OCCUPIED"
      );
    }

    // Case 3: Table is free → create new session
    const { randomBytes } = require("crypto");
    const sessionId = randomBytes(24).toString("hex");

    await tablesRepository.checkIn(table.id, sessionId);
    await cache.del(CACHE_KEY);

    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("table:status", {
        tableId: table.id, tableNumber: table.number, status: "OCCUPIED",
      });
    }

    logger.info(`[CheckIn] Table ${table.number} new session=${sessionId.slice(0,8)}…`);
    return { sessionId, tableId: table.id, tableNumber: table.number, reconnected: false };
  }

  /**
   * Admin check-out / clear table: reset session + mark FREE
   */
  async checkOut(id) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");

    await tablesRepository.checkOut(id);
    await cache.del(CACHE_KEY);

    const io = getSocketInstance();
    if (io) {
      io.of("/admin").to("admin").emit("table:status", {
        tableId: id, tableNumber: table.number, status: "FREE",
      });
      // Notify customer devices on this table that session is cleared
      io.to(`table:${table.number}`).emit("table:cleared", {
        tableNumber: table.number,
        message: "Table has been cleared. Please rescan QR to order again.",
      });
    }

    logger.info(`[CheckOut] Table ${table.number} cleared by admin`);
    return { id, tableNumber: table.number, status: "FREE" };
  }

  /**
   * Validate sessionId — used by order placement to prevent spoofing
   */
  async validateSession(tableId, sessionId) {
    const table = await tablesRepository.findById(tableId);
    if (!table)                       throw new NotFoundError("Table not found.");
    if (table.sessionId !== sessionId) throw new AppError("Invalid session. Please rescan QR.", 403, "INVALID_SESSION");
    return true;
  }

  async getQrPdf(id) {
    const table = await tablesRepository.findById(id);
    if (!table) throw new NotFoundError("Table");
    if (!table.qrCode) {
      const qrData = await this._generateQrData(table);
      await tablesRepository.updateQr(id, qrData.dataUrl, qrData.qrCodeId);
      return { table: { ...table }, qrCode: qrData.dataUrl };
    }
    return { table, qrCode: table.qrCode };
  }

  async _generateQrData(table) {
    const qrCodeId = `QR-TBL-${table.number}-${Date.now()}`;
    // URL that customers land on when they scan the QR code:
    //   /menu?table=<tableNumber>&qr=<qrCodeId>
    const menuUrl = `${process.env.FRONTEND_URL}/menu?table=${table.number}&qr=${qrCodeId}`;
    const dataUrl = await QRCode.toDataURL(menuUrl, { width: 400, margin: 2 });
    return { dataUrl, qrCodeId };
  }
}

module.exports = new TablesService();
