"use strict";

const rolesService = require("./roles.service");
const { successResponse } = require("../../utils/response");

class RolesController {
  async getAll(req, res) {
    const roles = await rolesService.getAll();
    return successResponse(res, roles, "Roles retrieved");
  }
  async getById(req, res) {
    const role = await rolesService.getById(req.params.id);
    return successResponse(res, role, "Role retrieved");
  }
  async create(req, res) {
    const role = await rolesService.create(req.body);
    return successResponse(res, role, "Role created", 201);
  }
  async update(req, res) {
    const role = await rolesService.update(req.params.id, req.body);
    return successResponse(res, role, "Role updated");
  }
  async delete(req, res) {
    await rolesService.delete(req.params.id);
    return successResponse(res, null, "Role deleted");
  }
  async getPermissions(req, res) {
    const permissions = await rolesService.getAllPermissions();
    return successResponse(res, permissions, "Permissions retrieved");
  }
}

module.exports = new RolesController();
