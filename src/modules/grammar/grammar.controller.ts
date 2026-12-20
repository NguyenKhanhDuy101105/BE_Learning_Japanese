import { Request, Response, NextFunction } from "express";
import * as grammarService from "./grammar.service";

export async function listLessons(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await grammarService.getGrammarLessonsSummary();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getLessonDetail(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const lesson = Number(req.params.lesson);
    if (Number.isNaN(lesson) || lesson < 1 || lesson > 50) {
      res.status(400).json({ success: false, message: "Số bài không hợp lệ" });
      return;
    }

    const data = await grammarService.getLessonGrammarDetail(lesson);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function gradeAnswer(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { exerciseId, userAnswer } = req.body;
    if (!exerciseId || typeof userAnswer !== "string") {
      res
        .status(400)
        .json({ success: false, message: "Thiếu exerciseId hoặc userAnswer" });
      return;
    }

    const result = await grammarService.checkExerciseAnswer(
      Number(exerciseId),
      userAnswer,
    );
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
