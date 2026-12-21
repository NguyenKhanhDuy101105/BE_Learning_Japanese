import { Router } from "express";
import { handleGetTts, handlePostTts } from "./tts.controller";

const router = Router();

/**
 * @openapi
 * /tts:
 *   get:
 *     summary: Sinh và phát audio TTS tiếng Nhật (có cache)
 *     description: Trả về file MP3 (`audio/mpeg`) cho văn bản tiếng Nhật để phát trên mobile không cần cài gói TTS hệ thống.
 *     tags:
 *       - TTS
 *     parameters:
 *       - in: query
 *         name: text
 *         required: true
 *         schema:
 *           type: string
 *           maxLength: 300
 *           example: こんにちは、元気ですか？
 *         description: Nội dung tiếng Nhật cần đọc.
 *       - in: query
 *         name: voice
 *         required: false
 *         schema:
 *           type: string
 *           enum: [nanami, ayumi, haruka, sayaka, keita, ichiro, google, default]
 *           example: nanami
 *         description: Preset giọng đọc.
 *       - in: query
 *         name: rate
 *         required: false
 *         schema:
 *           type: number
 *           minimum: 0.5
 *           maximum: 1.5
 *           example: 1
 *         description: Tốc độ đọc (0.5 - 1.5).
 *     responses:
 *       200:
 *         description: Audio MP3 tiếng Nhật
 *         headers:
 *           X-TTS-Cache:
 *             schema:
 *               type: string
 *               enum: [HIT, MISS]
 *             description: Trạng thái cache trên server
 *         content:
 *           audio/mpeg:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Thiếu text hoặc vượt quá giới hạn ký tự
 *       502:
 *         description: Lỗi gọi dịch vụ TTS phía máy chủ
 */
router.get("/", handleGetTts);

/**
 * @openapi
 * /tts:
 *   post:
 *     summary: Sinh audio TTS tiếng Nhật bằng JSON body
 *     description: Phiên bản POST của `/tts`, tiện khi gửi câu dài hơn hoặc tránh giới hạn query string.
 *     tags:
 *       - TTS
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - text
 *             properties:
 *               text:
 *                 type: string
 *                 maxLength: 300
 *                 example: 日本語を勉強しています。
 *               voice:
 *                 type: string
 *                 enum: [nanami, ayumi, haruka, sayaka, keita, ichiro, google, default]
 *                 example: google
 *               rate:
 *                 type: number
 *                 minimum: 0.5
 *                 maximum: 1.5
 *                 example: 0.9
 *     responses:
 *       200:
 *         description: Audio MP3 tiếng Nhật
 *         content:
 *           audio/mpeg:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Dữ liệu đầu vào không hợp lệ
 *       502:
 *         description: Lỗi gọi dịch vụ TTS phía máy chủ
 */
router.post("/", handlePostTts);

export default router;
