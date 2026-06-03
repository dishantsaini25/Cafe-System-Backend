"use strict";

const rolesRepository = require("./roles.repository");
const { NotFoundError, ConflictError, ForbiddenError } = require("../../utils/errors");
const { cache } = require("../../config/redis");
const logger = require("../../config/logger");

const CACHE_KEY = "all_roles";
const CACHE_PERMISSIONS_KEY = "all_permissions";
const CACHE_TTL = 300; // 5 min

class RolesService {
  async getAll() {
    const cached = await cache.get(CACHE_KEY);
    if (cached) return cached;

    const roles = await rolesRepository.findAll();
    const result = roles.map(this._formatRole);
    await cache.set(CACHE_KEY, result, CACHE_TTL);
    return result;
  }

  async getById(id) {
    const role = await rolesRepository.findById(id);
    if (!role) throw new NotFoundError("Role");
    return this._formatRole(role);
  }

  async create(data) {
    const existing = await rolesRepository.findByName(data.name);
    if (existing) throw new ConflictError(`Role "${data.name}" already exists`);

    // Verify all permission IDs are valid
    await this._validatePermissions(data.permissionIds);

    const role = await rolesRepository.create({ name: data.name, description: data.description });
    await rolesRepository.upsertPermissions(role.id, data.permissionIds);

    await cache.del(CACHE_KEY);
    logger.info(`Role created: ${data.name}`);
    return this.getById(role.id);
  }

  async update(id, data) {
    const role = await rolesRepository.findById(id);
    if (!role) throw new NotFoundError("Role");
    if (role.isSystem) throw new ForbiddenError("System roles cannot be modified");

    if (data.name && data.name !== role.name) {
      const existing = await rolesRepository.findByName(data.name);
      if (existing) throw new ConflictError(`Role "${data.name}" already exists`);
    }

    if (data.permissionIds) {
      await this._validatePermissions(data.permissionIds);
      await rolesRepository.upsertPermissions(id, data.permissionIds);
    }

    await rolesRepository.update(id, {
      ...(data.name && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
    });

    await cache.del(CACHE_KEY);
    return this.getById(id);
  }

  async delete(id) {
    const role = await rolesRepository.findById(id);
    if (!role) throw new NotFoundError("Role");
    if (role.isSystem) throw new ForbiddenError("System roles cannot be deleted");

    const userCount = await rolesRepository.countUsersWithRole(id);
    if (userCount > 0) {
      throw new ConflictError(`Cannot delete role: ${userCount} staff member(s) are assigned to it`);
    }

    await rolesRepository.delete(id);
    await cache.del(CACHE_KEY);
    logger.info(`Role deleted: ${role.name}`);
  }

  async getAllPermissions() {
    const cached = await cache.get(CACHE_PERMISSIONS_KEY);
    if (cached) return cached;

    const permissions = await rolesRepository.getAllPermissions();
    // Group by module
    const grouped = permissions.reduce((acc, p) => {
      if (!acc[p.module]) acc[p.module] = [];
      acc[p.module].push({ id: p.id, action: p.action, description: p.description });
      return acc;
    }, {});
    await cache.set(CACHE_PERMISSIONS_KEY, grouped, CACHE_TTL);
    return grouped;
  }

  async _validatePermissions(permissionIds) {
    const all = await rolesRepository.getAllPermissions();
    const allIds = all.map((p) => p.id);
    const invalid = permissionIds.filter((id) => !allIds.includes(id));
    if (invalid.length > 0) {
      throw new NotFoundError(`Invalid permission IDs: ${invalid.join(", ")}`);
    }
  }

  _formatRole(role) {
    return {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      userCount: role._count?.users || 0,
      permissions: (role.rolePermissions || []).map((rp) => ({
        id: rp.permission.id,
        module: rp.permission.module,
        action: rp.permission.action,
      })),
      createdAt: role.createdAt,
    };
  }
}

module.exports = new RolesService();
