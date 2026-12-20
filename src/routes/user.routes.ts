import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware";
import {
  getLessonProgressController,
  getProgressController,
  getSavedVocabController,
  toggleSavedVocabController,
  updateProgressController,
  updateSavedVocabStatusController,
  updateWordProgressController,
} from "../modules/user/user.controller";

const router = Router();
router.use(requireAuth);

/**
 * @swagger
 * tags:
 *   name: User
 *   description: Kho từ vựng đã lưu và tiến độ học tập
 */

/**
 * @swagger
 * /me/saved-vocab:
 *   get:
 *     summary: Lấy danh sách từ vựng đã lưu của user
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách từ vựng đã lưu
 */
router.get("/saved-vocab", getSavedVocabController);

/**
 * @swagger
 * /me/saved-vocab/toggle:
 *   post:
 *     summary: Lưu hoặc bỏ lưu một từ vựng
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vocabKey, level, lesson, word, reading, meaning]
 *             properties:
 *               vocabularyId:
 *                 type: integer
 *                 example: 1
 *               vocabKey:
 *                 type: string
 *                 example: minna_01_001
 *               level:
 *                 type: string
 *                 enum: [N5, N4]
 *               lesson:
 *                 type: integer
 *                 example: 1
 *               word:
 *                 type: string
 *                 example: 私
 *               reading:
 *                 type: string
 *                 example: わたし
 *               meaning:
 *                 type: string
 *                 example: Tôi
 *     responses:
 *       200:
 *         description: Trạng thái đã lưu (true/false)
 */
router.post("/saved-vocab/toggle", toggleSavedVocabController);

/**
 * @swagger
 * /me/saved-vocab/status:
 *   patch:
 *     summary: Cập nhật trạng thái ghi nhớ của từ vựng đã lưu
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vocabKey, status]
 *             properties:
 *               vocabKey:
 *                 type: string
 *                 example: minna_01_001
 *               status:
 *                 type: string
 *                 enum: [UNLEARNED, LEARNING, MASTERED]
 *                 example: MASTERED
 *     responses:
 *       200:
 *         description: Từ vựng đã được cập nhật trạng thái
 *       404:
 *         description: Không tìm thấy từ vựng trong kho đã lưu
 */
router.patch("/saved-vocab/status", updateSavedVocabStatusController);

/**
 * @swagger
 * /me/lessons/{lesson}/progress:
 *   get:
 *     summary: Lấy tiến độ và trạng thái ghi nhớ từng từ vựng trong một bài học
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lesson
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *         example: 1
 *     responses:
 *       200:
 *         description: Tiến độ bài học và bản đồ trạng thái từ vựng
 */
router.get("/lessons/:lesson/progress", getLessonProgressController);

/**
 * @swagger
 * /me/vocab-progress/{vocabularyId}:
 *   patch:
 *     summary: Cập nhật trạng thái ghi nhớ của một từ vựng trong bài học và tự động tính lại % hoàn thành bài
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: vocabularyId
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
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
 *                 enum: [UNLEARNED, LEARNING, MASTERED]
 *                 example: MASTERED
 *     responses:
 *       200:
 *         description: Trạng thái từ và tiến độ bài học mới nhất
 *       404:
 *         description: Không tìm thấy từ vựng
 */
router.patch("/vocab-progress/:vocabularyId", updateWordProgressController);

/**
 * @swagger
 * /me/progress:
 *   get:
 *     summary: Xem phần trăm hoàn thành N5 và N4
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tiến độ N5, N4
 */
router.get("/progress", getProgressController);

router.post("/progress", updateProgressController);

export default router;
