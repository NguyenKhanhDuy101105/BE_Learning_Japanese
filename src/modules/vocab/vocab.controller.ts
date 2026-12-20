import { Request, Response } from "express";
import {
  getAllLessonsSummary,
  getVocabByLesson,
  getRandomVocab,
} from "./vocab.service";

export const fetchLessons = async (_req: Request, res: Response) => {
  try {
    const data = await getAllLessonsSummary();
    res.json({ success: true, data });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi lấy danh sách bài học" });
  }
};

export const fetchLessonDetail = async (req: Request, res: Response) => {
  try {
    const lesson = Number(req.params.lesson);
    if (!lesson || lesson < 1 || lesson > 50) {
      return res
        .status(400)
        .json({ success: false, message: "Số bài không hợp lệ" });
    }
    const data = await getVocabByLesson(lesson);
    res.json({ success: true, data });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi lấy từ vựng bài học" });
  }
};

export const fetchRandomVocab = async (req: Request, res: Response) => {
  try {
    const { level = "all", limit = "20" } = req.query as Record<string, string>;
    const data = await getRandomVocab(level, Number(limit) || 20);
    res.json({ success: true, data });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi lấy từ vựng ngẫu nhiên" });
  }
};
