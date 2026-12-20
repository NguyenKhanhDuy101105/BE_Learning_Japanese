import { Router } from "express";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import {
  listUsersAdminController,
  patchUserStatusController,
} from "../modules/admin/admin.controller.js";

const router = Router();
router.use(requireAuth, requireRole("ADMIN"));

/**
 * @swagger
 * tags:
 *   name: Admin
 *   description: Quản lý tài khoản (Yêu cầu quyền ADMIN)
 */

/**
 * @swagger
 * /admin/users:
 *   get:
 *     summary: Thống kê và danh sách toàn bộ user kèm % N5/N4
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dữ liệu tổng quan và danh sách user
 */
router.get("/users", listUsersAdminController);

/**
 * @swagger
 * /admin/users/{id}/status:
 *   patch:
 *     summary: Khóa hoặc mở khóa tài khoản
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, LOCKED]
 *     responses:
 *       200:
 *         description: Cập nhật trạng thái thành công
 */
router.patch("/users/:id/status", patchUserStatusController);

export default router;
