"use strict";

const { verifyAccessToken } = require("../config/jwt");
const { prisma } = require("../config/database");
const { AuthError, ForbiddenError } = require("../utils/errors");
const logger = require("../config/logger");

/**
 * Authenticate: Verify JWT and attach user to request
 */
async function authenticate(req, res, next) {
  try {
    // 1. Authorization header (normal API calls)
    // 2. ?token= query param  (file downloads opened directly in browser tab)
    const authHeader = req.headers.authorization;
    let token = null;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.query?.token) {
      token = req.query.token;
    }

    if (!token) {
      throw new AuthError("No token provided", "NO_TOKEN");
    }
    const decoded = verifyAccessToken(token);

    // Fetch user from DB to ensure still active
    const user = await prisma.user.findFirst({
      where: {
        id: decoded.userId,
        deletedAt: null,
        status: "ACTIVE",
      },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw new AuthError("User not found or inactive", "USER_INACTIVE");
    }

    // Build permissions map: { MODULE: [ACTIONS] }
    const permissions = {};
    for (const rp of user.role.rolePermissions) {
      const { module, action } = rp.permission;
      if (!permissions[module]) permissions[module] = [];
      permissions[module].push(action);
    }

    req.user = {
      userId: user.id,
      name: user.name,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.name,
      isSystem: user.role.isSystem,
      permissions,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * RBAC: Check if user has required permission on a module
 * Usage: authorize("MENU", "CREATE")
 */
function authorize(module, action) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthError("Authentication required"));
    }

    // Super admin (system roles) bypass all permission checks
    if (req.user.isSystem) {
      return next();
    }

    const userPermissions = req.user.permissions[module] || [];
    if (!userPermissions.includes(action)) {
      logger.warn(`Authorization failed: User ${req.user.userId} tried ${action} on ${module}`);
      return next(new ForbiddenError(`You do not have permission to ${action.toLowerCase()} ${module.toLowerCase()}`));
    }

    next();
  };
}

/**
 * ABAC: Check ownership (user can only access their own resources)
 * Usage: checkOwnership((req) => req.params.id === req.user.userId)
 */
function checkOwnership(getResourceOwnerId) {
  return async (req, res, next) => {
    try {
      // Super admin bypasses ownership
      if (req.user?.isSystem) return next();

      const ownerId = await getResourceOwnerId(req);
      if (ownerId && ownerId !== req.user.userId) {
        return next(new ForbiddenError("You can only access your own resources"));
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Optional authenticate — attaches user if token present, but doesn't block
 */
async function optionalAuthenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next();
    }
    const token = authHeader.split(" ")[1];
    const decoded = verifyAccessToken(token);
    const user = await prisma.user.findFirst({
      where: { id: decoded.userId, deletedAt: null, status: "ACTIVE" },
      include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
    });
    if (user) {
      const permissions = {};
      for (const rp of user.role.rolePermissions) {
        const { module, action } = rp.permission;
        if (!permissions[module]) permissions[module] = [];
        permissions[module].push(action);
      }
      req.user = {
        userId: user.id,
        name: user.name,
        email: user.email,
        roleId: user.roleId,
        roleName: user.role.name,
        isSystem: user.role.isSystem,
        permissions,
      };
    }
    next();
  } catch {
    next(); // Ignore auth errors for optional routes
  }
}

module.exports = { authenticate, authorize, checkOwnership, optionalAuthenticate };
