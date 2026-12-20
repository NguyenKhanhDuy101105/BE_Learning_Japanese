import type { Request, Response } from "express";
import {
  getLessonWordProgress,
  getSavedVocabularies,
  getUserLevelSummary,
  toggleSavedVocabSchema,
  toggleSavedVocabulary,
  updateLessonProgressSchema,
  updateSavedVocabStatusSchema,
  updateSavedVocabularyStatus,
  updateWordMemoryProgress,
  updateWordProgressSchema,
  upsertLessonProgress,
} from "./user.service.js";

export async function getSavedVocabController(req: Request, res: Response) {
  const items = await getSavedVocabularies(req.user!.id);
  return res.json({ total: items.length, items });
}

export async function toggleSavedVocabController(req: Request, res: Response) {
  const parsed = toggleSavedVocabSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Dữ liệu từ vựng không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const result = await toggleSavedVocabulary(req.user!.id, parsed.data);
  return res.json(result);
}

export async function updateSavedVocabStatusController(
  req: Request,
  res: Response,
) {
  const parsed = updateSavedVocabStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Trạng thái từ vựng không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const item = await updateSavedVocabularyStatus(req.user!.id, parsed.data);
  if (!item) {
    return res.status(404).json({
      message: "Không tìm thấy từ vựng trong kho đã lưu.",
    });
  }

  return res.json({ item });
}

export async function getLessonProgressController(req: Request, res: Response) {
  const lesson = Number(req.params.lesson);
  if (!Number.isInteger(lesson) || lesson < 1 || lesson > 50) {
    return res.status(400).json({
      message: "Số bài học phải nằm trong khoảng từ 1 đến 50.",
    });
  }

  const data = await getLessonWordProgress(req.user!.id, lesson);
  return res.json(data);
}

export async function updateWordProgressController(
  req: Request,
  res: Response,
) {
  const vocabularyId = Number(req.params.vocabularyId);
  if (!Number.isInteger(vocabularyId) || vocabularyId < 1) {
    return res.status(400).json({
      message: "ID từ vựng không hợp lệ.",
    });
  }

  const parsed = updateWordProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Trạng thái từ vựng không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const result = await updateWordMemoryProgress(
    req.user!.id,
    vocabularyId,
    parsed.data.status,
  );
  if (!result) {
    return res.status(404).json({
      message: "Không tìm thấy từ vựng.",
    });
  }

  return res.json(result);
}

export async function getProgressController(req: Request, res: Response) {
  const summary = await getUserLevelSummary(req.user!.id);
  return res.json(summary);
}

export async function updateProgressController(req: Request, res: Response) {
  const parsed = updateLessonProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Dữ liệu tiến độ không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const item = await upsertLessonProgress(req.user!.id, parsed.data);
  return res.json({ item });
}
