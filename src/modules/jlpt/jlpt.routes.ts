import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import jwt from "jsonwebtoken";
import { PrismaClient, Role } from "@prisma/client";
import { JlptService } from "./jlpt.service";
import { JlptController } from "./jlpt.controller";

const prisma = new PrismaClient();
const service = new JlptService(prisma);
const controller = new JlptController(service);

interface JwtUserPayload {
  id?: number;
  userId?: number;
  sub?: number | string;
  role?: string;
}

interface JlptAuthUser {
  id: number;
  role?: Role;
}

type JlptAuthedRequest = Request & {
  jlptUser?: JlptAuthUser;
};

function parseRole(raw?: string): Role | undefined {
  if (raw === Role.ADMIN || raw === "ADMIN") return Role.ADMIN;
  if (raw === Role.USER || raw === "USER") return Role.USER;
  return undefined;
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ message: "Thiếu token xác thực." });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ message: "Thiếu cấu hình JWT_SECRET." });
    return;
  }

  try {
    const decoded = jwt.verify(token, secret) as JwtUserPayload;
    const rawId = decoded.id ?? decoded.userId ?? decoded.sub;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(401).json({ message: "Token không hợp lệ." });
      return;
    }

    const role = parseRole(decoded.role);
    (req as JlptAuthedRequest).jlptUser = role ? { id, role } : { id };
    next();
  } catch {
    res.status(401).json({ message: "Token hết hạn hoặc không hợp lệ." });
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authed = req as JlptAuthedRequest;
  if (!authed.jlptUser?.id) {
    res.status(401).json({ message: "Vui lòng đăng nhập." });
    return;
  }

  if (authed.jlptUser.role === Role.ADMIN) {
    next();
    return;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authed.jlptUser.id },
    select: { role: true },
  });

  if (dbUser?.role !== Role.ADMIN) {
    res
      .status(403)
      .json({ message: "Chỉ tài khoản ADMIN mới có quyền truy cập." });
    return;
  }

  next();
}

const router = Router();

/**
 * @openapi
 * tags:
 *   - name: JLPT
 *     description: Danh sách đề thi, làm bài, chấm điểm thang 180 và quản trị đề JLPT (N5–N1)
 */

/**
 * @openapi
 * /api/jlpt/exams:
 *   get:
 *     tags: [JLPT]
 *     summary: Lấy danh sách đề thi JLPT
 *     parameters:
 *       - in: query
 *         name: level
 *         schema:
 *           type: string
 *           enum: [N5, N4, N3, N2, N1]
 *         description: Lọc theo cấp độ JLPT
 *       - in: query
 *         name: includeUnpublished
 *         schema:
 *           type: boolean
 *         description: Bao gồm đề chưa xuất bản (dùng cho quản trị)
 *     responses:
 *       200:
 *         description: Danh sách đề thi kèm tổng số câu và thời gian
 */
router.get("/exams", controller.listExams);

/**
 * @openapi
 * /api/jlpt/exams/{id}:
 *   get:
 *     tags: [JLPT]
 *     summary: Lấy chi tiết đề thi để làm bài (ẩn đáp án và transcript)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Cấu trúc sections, mondais, stimuli và questions
 *       404:
 *         description: Không tìm thấy đề thi
 */
router.get("/exams/:id", controller.getExamDetail);

/**
 * @openapi
 * /api/jlpt/exams/{id}/attempts:
 *   post:
 *     tags: [JLPT]
 *     summary: Bắt đầu hoặc tiếp tục lượt làm bài JLPT
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       201:
 *         description: Thông tin lượt làm bài đang mở
 *       401:
 *         description: Chưa đăng nhập
 */
router.post("/exams/:id/attempts", requireAuth, controller.startAttempt);

/**
 * @openapi
 * /api/jlpt/attempts/{attemptId}/answers:
 *   put:
 *     tags: [JLPT]
 *     summary: Lưu nháp đáp án của người dùng
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [answers]
 *             properties:
 *               answers:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [questionId, selectedIndex]
 *                   properties:
 *                     questionId:
 *                       type: integer
 *                     selectedIndex:
 *                       type: integer
 *                       nullable: true
 *                       enum: [0, 1, 2, 3, null]
 *     responses:
 *       200:
 *         description: Đã lưu đáp án nháp
 */
router.put("/attempts/:attemptId/answers", requireAuth, controller.saveAnswers);

/**
 * @openapi
 * /api/jlpt/attempts/{attemptId}/submit:
 *   post:
 *     tags: [JLPT]
 *     summary: Nộp bài và chấm điểm theo thang 180
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               answers:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     questionId:
 *                       type: integer
 *                     selectedIndex:
 *                       type: integer
 *                       nullable: true
 *     responses:
 *       200:
 *         description: Điểm từng nhóm, tổng điểm 180, đáp án, giải thích và transcript
 */
router.post(
  "/attempts/:attemptId/submit",
  requireAuth,
  controller.submitAttempt,
);

/**
 * @openapi
 * /api/jlpt/admin/exams:
 *   post:
 *     tags: [JLPT]
 *     summary: (Admin) Tạo đề thi JLPT và tự sinh sections mặc định theo cấp độ
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code, level, title]
 *             properties:
 *               code:
 *                 type: string
 *               level:
 *                 type: string
 *                 enum: [N5, N4, N3, N2, N1]
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               totalScore:
 *                 type: integer
 *                 default: 180
 *               passTotalScore:
 *                 type: integer
 *                 default: 90
 *     responses:
 *       201:
 *         description: Tạo đề thành công
 *       403:
 *         description: Không có quyền ADMIN
 */
router.post("/admin/exams", requireAuth, requireAdmin, controller.createExam);

/**
 * @openapi
 * /api/jlpt/admin/exams/{id}/import:
 *   post:
 *     tags: [JLPT]
 *     summary: (Admin) Import hàng loạt mondais, stimuli và questions cho đề thi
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
 *             required: [mondais]
 *             properties:
 *               replaceExisting:
 *                 type: boolean
 *                 default: false
 *               mondais:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Kết quả số lượng mondai, stimulus, question đã import
 */
router.post(
  "/admin/exams/:id/import",
  requireAuth,
  requireAdmin,
  controller.importContent,
);

/**
 * @openapi
 * /api/jlpt/admin/exams/{id}/publish:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Bật hoặc tắt trạng thái xuất bản đề thi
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
 *             required: [isPublished]
 *             properties:
 *               isPublished:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Cập nhật trạng thái xuất bản thành công
 */
router.patch(
  "/admin/exams/:id/publish",
  requireAuth,
  requireAdmin,
  controller.setPublishState,
);

/**
 * @openapi
 * /api/jlpt/admin/exams/{id}:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Chỉnh sửa thông tin đề thi JLPT
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *               level:
 *                 type: string
 *                 enum: [N5, N4, N3, N2, N1]
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *                 nullable: true
 *               totalScore:
 *                 type: integer
 *               passTotalScore:
 *                 type: integer
 *               isPublished:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Cập nhật đề thi thành công
 *       404:
 *         description: Không tìm thấy đề thi
 */
router.patch(
  "/admin/exams/:id",
  requireAuth,
  requireAdmin,
  controller.updateExam,
);

/**
 * @openapi
 * /api/jlpt/admin/exams/{id}:
 *   delete:
 *     tags: [JLPT]
 *     summary: (Admin) Xóa đề thi JLPT
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Xóa đề thành công
 */
router.delete(
  "/admin/exams/:id",
  requireAuth,
  requireAdmin,
  controller.deleteExam,
);

/**
 * @openapi
 * /api/jlpt/admin/exams/{id}:
 *   get:
 *     tags: [JLPT]
 *     summary: (Admin) Lấy đầy đủ đề thi kèm đáp án đúng, giải thích và transcript
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Chi tiết đề thi đầy đủ cho quản trị
 *       404:
 *         description: Không tìm thấy đề thi
 */
router.get(
  "/admin/exams/:id",
  requireAuth,
  requireAdmin,
  controller.getExamForAdmin,
);

/**
 * @openapi
 * /api/jlpt/admin/sections/{sectionId}:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Chỉnh sửa thông tin/thời lượng phần thi (Section)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: sectionId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               durationSeconds:
 *                 type: integer
 *                 minimum: 60
 *               orderIndex:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Cập nhật phần thi thành công
 *       404:
 *         description: Không tìm thấy phần thi
 */
router.patch(
  "/admin/sections/:sectionId",
  requireAuth,
  requireAdmin,
  controller.updateSection,
);

/**
 * @openapi
 * /api/jlpt/admin/sections/{sectionId}/mondais:
 *   post:
 *     tags: [JLPT]
 *     summary: (Admin) Tạo Mondai mới trong phần thi
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: sectionId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mondaiCode, title]
 *             properties:
 *               mondaiCode:
 *                 type: string
 *               title:
 *                 type: string
 *               instruction:
 *                 type: string
 *                 nullable: true
 *               orderIndex:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Tạo Mondai thành công
 *       404:
 *         description: Không tìm thấy phần thi
 */
router.post(
  "/admin/sections/:sectionId/mondais",
  requireAuth,
  requireAdmin,
  controller.createMondai,
);

/**
 * @openapi
 * /api/jlpt/admin/mondais/{mondaiId}:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Chỉnh sửa Mondai
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: mondaiId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               mondaiCode:
 *                 type: string
 *               title:
 *                 type: string
 *               instruction:
 *                 type: string
 *                 nullable: true
 *               orderIndex:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Cập nhật Mondai thành công
 *       404:
 *         description: Không tìm thấy Mondai
 *   delete:
 *     tags: [JLPT]
 *     summary: (Admin) Xóa Mondai
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: mondaiId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Xóa Mondai thành công
 *       404:
 *         description: Không tìm thấy Mondai
 */
router.patch(
  "/admin/mondais/:mondaiId",
  requireAuth,
  requireAdmin,
  controller.updateMondai,
);
router.delete(
  "/admin/mondais/:mondaiId",
  requireAuth,
  requireAdmin,
  controller.deleteMondai,
);

/**
 * @openapi
 * /api/jlpt/admin/mondais/{mondaiId}/stimuli:
 *   post:
 *     tags: [JLPT]
 *     summary: (Admin) Tạo đoạn văn / audio / ảnh / transcript cho Mondai
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: mondaiId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *                 nullable: true
 *               passageText:
 *                 type: string
 *                 nullable: true
 *               passageTextB:
 *                 type: string
 *                 nullable: true
 *               audioUrl:
 *                 type: string
 *                 nullable: true
 *               imageUrl:
 *                 type: string
 *                 nullable: true
 *               transcript:
 *                 type: string
 *                 nullable: true
 *               orderIndex:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Tạo stimulus thành công
 *       404:
 *         description: Không tìm thấy Mondai
 */
router.post(
  "/admin/mondais/:mondaiId/stimuli",
  requireAuth,
  requireAdmin,
  controller.createStimulus,
);

/**
 * @openapi
 * /api/jlpt/admin/stimuli/{stimulusId}:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Chỉnh sửa đoạn văn / audio / ảnh / transcript
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: stimulusId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *                 nullable: true
 *               passageText:
 *                 type: string
 *                 nullable: true
 *               passageTextB:
 *                 type: string
 *                 nullable: true
 *               audioUrl:
 *                 type: string
 *                 nullable: true
 *               imageUrl:
 *                 type: string
 *                 nullable: true
 *               transcript:
 *                 type: string
 *                 nullable: true
 *               orderIndex:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Cập nhật stimulus thành công
 *       404:
 *         description: Không tìm thấy stimulus
 *   delete:
 *     tags: [JLPT]
 *     summary: (Admin) Xóa đoạn văn / audio / stimulus
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: stimulusId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Xóa stimulus thành công
 *       404:
 *         description: Không tìm thấy stimulus
 */
router.patch(
  "/admin/stimuli/:stimulusId",
  requireAuth,
  requireAdmin,
  controller.updateStimulus,
);
router.delete(
  "/admin/stimuli/:stimulusId",
  requireAuth,
  requireAdmin,
  controller.deleteStimulus,
);

/**
 * @openapi
 * /api/jlpt/admin/mondais/{mondaiId}/questions:
 *   post:
 *     tags: [JLPT]
 *     summary: (Admin) Tạo câu hỏi mới (4 đáp án và đáp án đúng) trong Mondai
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: mondaiId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [questionNumber, prompt, option1, option2, option3, option4, correctIndex]
 *             properties:
 *               stimulusGroupId:
 *                 type: integer
 *                 nullable: true
 *               questionNumber:
 *                 type: integer
 *               prompt:
 *                 type: string
 *               option1:
 *                 type: string
 *               option2:
 *                 type: string
 *               option3:
 *                 type: string
 *               option4:
 *                 type: string
 *               correctIndex:
 *                 type: integer
 *                 enum: [0, 1, 2, 3]
 *               points:
 *                 type: number
 *                 default: 1
 *               explanation:
 *                 type: string
 *                 nullable: true
 *     responses:
 *       201:
 *         description: Tạo câu hỏi thành công
 *       400:
 *         description: Dữ liệu câu hỏi không hợp lệ
 */
router.post(
  "/admin/mondais/:mondaiId/questions",
  requireAuth,
  requireAdmin,
  controller.createQuestion,
);

/**
 * @openapi
 * /api/jlpt/admin/questions/{questionId}:
 *   patch:
 *     tags: [JLPT]
 *     summary: (Admin) Chỉnh sửa câu hỏi, 4 đáp án, đáp án đúng hoặc giải thích
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               stimulusGroupId:
 *                 type: integer
 *                 nullable: true
 *               questionNumber:
 *                 type: integer
 *               prompt:
 *                 type: string
 *               option1:
 *                 type: string
 *               option2:
 *                 type: string
 *               option3:
 *                 type: string
 *               option4:
 *                 type: string
 *               correctIndex:
 *                 type: integer
 *                 enum: [0, 1, 2, 3]
 *               points:
 *                 type: number
 *               explanation:
 *                 type: string
 *                 nullable: true
 *     responses:
 *       200:
 *         description: Cập nhật câu hỏi thành công
 *       404:
 *         description: Không tìm thấy câu hỏi
 *   delete:
 *     tags: [JLPT]
 *     summary: (Admin) Xóa câu hỏi
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Xóa câu hỏi thành công
 *       404:
 *         description: Không tìm thấy câu hỏi
 */
router.patch(
  "/admin/questions/:questionId",
  requireAuth,
  requireAdmin,
  controller.updateQuestion,
);
router.delete(
  "/admin/questions/:questionId",
  requireAuth,
  requireAdmin,
  controller.deleteQuestion,
);

export default router;
