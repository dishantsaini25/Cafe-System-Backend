"use strict";

const usersService = require("./users.service");
const { successResponse, paginatedResponse } = require("../../utils/response");

class UsersController {
  async getAll(req, res) {
    const result = await usersService.getAll(req.query);
    return paginatedResponse(res, result.users, result.pagination, "Staff list retrieved");
  }

  async getById(req, res) {
    const user = await usersService.getById(req.params.id);
    return successResponse(res, user, "User retrieved");
  }

  async create(req, res) {
    const user = await usersService.create(req.body);
    return successResponse(res, user, "Staff member created successfully", 201);
  }

  async update(req, res) {
    const user = await usersService.update(req.params.id, req.body, req.user.userId);
    return successResponse(res, user, "Staff member updated");
  }

  async delete(req, res) {
    await usersService.delete(req.params.id, req.user.userId);
    return successResponse(res, null, "Staff member removed");
  }

  async updateStatus(req, res) {
    const result = await usersService.updateStatus(
      req.params.id,
      req.body.status,
      req.user.userId
    );
    return successResponse(res, result, "Status updated");
  }

  async updateRole(req, res) {
    const user = await usersService.updateRole(
      req.params.id,
      req.body.roleId,
      req.user.userId
    );
    return successResponse(res, user, "Role updated");
  }

  async uploadAvatar(req, res) {
    const result = await usersService.uploadAvatar(req.params.id, req.file);
    return successResponse(res, result, "Avatar uploaded");
  }
}

module.exports = new UsersController();
