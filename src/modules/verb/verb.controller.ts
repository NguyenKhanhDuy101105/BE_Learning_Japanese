import { Request, Response } from "express";
import { getPracticeVerbs } from "./verb.service";

export const getPracticeQuestions = async (req: Request, res: Response) => {
  try {
    const {
      sourceForm = "dictionary",
      targetForm = "masu",
      group = "all",
      level = "all",
      limit = "10",
    } = req.query as Record<string, string>;

    const data = await getPracticeVerbs({
      sourceForm,
      targetForm,
      group,
      level,
      limit: Number(limit) || 10,
    });

    res.json({ success: true, data });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi khi lấy danh sách động từ" });
  }
};
