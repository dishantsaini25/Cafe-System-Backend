"use strict";

const { Server } = require("socket.io");
const { verifyAccessToken } = require("../config/jwt");
const logger = require("../config/logger");

let io = null;

function initializeSocket(server) {
  io = new Server(server, {
    cors: {
      origin: [
        process.env.FRONTEND_URL || "http://localhost:3000",
        "http://localhost:3001",
      ],
      credentials: true,
    },
    pingTimeout:  60000,
    pingInterval: 25000,
  });

  // ── Auth middleware ──────────────────────────────────────
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token
        || socket.handshake.headers?.authorization?.split(" ")[1];

      if (!token) {
        // Allow unauthenticated for public menu QR scanning
        socket.user = null;
        return next();
      }

      const decoded = verifyAccessToken(token);
      socket.user = decoded;
      next();
    } catch (err) {
      // Don't block connection — some namespaces are public
      socket.user = null;
      next();
    }
  });

  // ── Admin namespace ──────────────────────────────────────
  const adminNS = io.of("/admin");

  adminNS.use((socket, next) => {
    if (!socket.user) {
      return next(new Error("Authentication required for admin namespace"));
    }
    next();
  });

  adminNS.on("connection", (socket) => {
    const { userId, roleName } = socket.user;
    logger.info(`[Socket] Admin connected: ${userId} (${roleName})`);

    socket.join("admin");
    socket.join(`user:${userId}`);

    // ── Client → Server events ────────────────────────────
    socket.on("join:admin", () => {
      socket.join("admin");
      socket.emit("joined", { room: "admin" });
    });

    socket.on("join:kitchen", () => {
      socket.join("kitchen");
      socket.emit("joined", { room: "kitchen" });
    });

    socket.on("disconnect", () => {
      logger.info(`[Socket] Admin disconnected: ${userId}`);
    });
  });

  // ── Kitchen namespace ─────────────────────────────────────
  const kitchenNS = io.of("/kitchen");

  kitchenNS.use((socket, next) => {
    if (!socket.user) {
      return next(new Error("Authentication required for kitchen namespace"));
    }
    next();
  });

  kitchenNS.on("connection", (socket) => {
    const { userId, roleName } = socket.user;
    logger.info(`[Socket] Kitchen connected: ${userId} (${roleName})`);

    socket.join("kitchen");
    socket.join("admin"); // Kitchen also gets admin events

    socket.on("disconnect", () => {
      logger.info(`[Socket] Kitchen disconnected: ${userId}`);
    });
  });

  // ── Default namespace (public / customer QR) ──────────────
  io.on("connection", (socket) => {
    // Customer scanning QR — join their table room
    socket.on("join:table", ({ tableNumber }) => {
      if (tableNumber) {
        socket.join(`table:${tableNumber}`);
        socket.emit("joined", { room: `table:${tableNumber}` });
      }
    });

    socket.on("disconnect", () => {});
  });

  logger.info("[Socket] Socket.io initialized with /admin and /kitchen namespaces");
  return io;
}

function getSocketInstance() {
  return io;
}

/**
 * Broadcast to admin room (helper used by services)
 */
function emitToAdmin(event, data) {
  if (!io) return;
  io.of("/admin").to("admin").emit(event, data);
}

/**
 * Broadcast to kitchen room
 */
function emitToKitchen(event, data) {
  if (!io) return;
  io.of("/admin").to("kitchen").emit(event, data);
  io.of("/kitchen").to("kitchen").emit(event, data);
}

/**
 * Emit to a specific user
 */
function emitToUser(userId, event, data) {
  if (!io) return;
  io.of("/admin").to(`user:${userId}`).emit(event, data);
}

module.exports = { initializeSocket, getSocketInstance, emitToAdmin, emitToKitchen, emitToUser };
