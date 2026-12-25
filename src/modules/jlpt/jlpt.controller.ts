import type { Request, Response, NextFunction } from "express";
import type { JlptLevel } from "@prisma/client";
import { JlptService } from "./jlpt.service";
import {
  JlptHttpError,
  type CreateJlptExamInput,
  type ImportExamContentInput,
  type SaveAnswerInput,
} from "./jlpt.types";

const VALID_LEVELS = new Set<JlptLevel>(["N5", "N4", "N3", "N2", "N1"]);

function getParamValue(raw: string | string[] | undefined): string | undefined {
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

function parsePositiveInt(
  raw: string | string[] | undefined,
  fieldName: string,
): number {
  const value = getParamValue(raw);
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new JlptHttpError(400, `${fieldName} không hợp lệ.`);
  }
  return num;
}

function getUserId(req: Request): number {
  const authReq = req as Request & {
    jlptUser?: { id?: number };
    user?: { id?: number; userId?: number };
  };
  const userId =
    authReq.jlptUser?.id ?? authReq.user?.id ?? authReq.user?.userId;
  if (!userId) {
    throw new JlptHttpError(401, "Vui lòng đăng nhập để thực hiện thao tác.");
  }
  return userId;
}

export class JlptController {
  constructor(private readonly service: JlptService) {}

  listExams = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawQueryLevel = getParamValue(
        req.query.level as string | string[] | undefined,
      );
      const rawLevel =
        typeof rawQueryLevel === "string"
          ? rawQueryLevel.toUpperCase()
          : undefined;

      if (rawLevel && !VALID_LEVELS.has(rawLevel as JlptLevel)) {
        throw new JlptHttpError(400, "Cấp độ JLPT chỉ hỗ trợ N5 đến N1.");
      }

      const includeUnpublished = req.query.includeUnpublished === "true";
      const data = await this.service.listExams({
        level: rawLevel as JlptLevel | undefined,
        includeUnpublished,
      });
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  getExamDetail = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const includeUnpublished = req.query.includeUnpublished === "true";
      const data = await this.service.getExamForTaking(
        examId,
        includeUnpublished,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  createExam = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as Partial<CreateJlptExamInput>;
      if (!body.code || !body.title || !body.level) {
        throw new JlptHttpError(400, "Thiếu code, level hoặc title.");
      }
      const level = String(body.level).toUpperCase() as JlptLevel;
      if (!VALID_LEVELS.has(level)) {
        throw new JlptHttpError(400, "Cấp độ JLPT chỉ hỗ trợ N5 đến N1.");
      }

      const data = await this.service.createExamWithDefaults({
        code: body.code,
        level,
        title: body.title,
        description: body.description,
        totalScore: body.totalScore,
        passTotalScore: body.passTotalScore,
        isPublished: body.isPublished,
      });
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  importContent = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const body = req.body as ImportExamContentInput;
      if (!Array.isArray(body?.mondais)) {
        throw new JlptHttpError(400, "Payload import phải có mảng mondais.");
      }

      const data = await this.service.importExamContent(examId, body);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  setPublishState = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const isPublished = Boolean(req.body?.isPublished);
      const data = await this.service.setPublishState(examId, isPublished);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteExam = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const data = await this.service.deleteExam(examId);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  startAttempt = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const userId = getUserId(req);
      const data = await this.service.startAttempt(examId, userId);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  saveAnswers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const attemptId = parsePositiveInt(req.params.attemptId, "attemptId");
      const userId = getUserId(req);
      const answers = req.body?.answers as SaveAnswerInput[] | undefined;
      if (!Array.isArray(answers)) {
        throw new JlptHttpError(400, "Payload answers phải là mảng.");
      }

      const data = await this.service.saveAnswers(attemptId, userId, answers);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  submitAttempt = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const attemptId = parsePositiveInt(req.params.attemptId, "attemptId");
      const userId = getUserId(req);
      const finalAnswers = Array.isArray(req.body?.answers)
        ? (req.body.answers as SaveAnswerInput[])
        : undefined;

      const data = await this.service.submitAttempt(
        attemptId,
        userId,
        finalAnswers,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateExam = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const body = req.body as {
        code?: string;
        level?: string;
        title?: string;
        description?: string | null;
        totalScore?: number;
        passTotalScore?: number;
        isPublished?: boolean;
      };

      let normalizedLevel: JlptLevel | undefined;
      if (body.level !== undefined) {
        const candidate = String(body.level).toUpperCase() as JlptLevel;
        if (!VALID_LEVELS.has(candidate)) {
          throw new JlptHttpError(400, "Cấp độ JLPT chỉ hỗ trợ N5 đến N1.");
        }
        normalizedLevel = candidate;
      }

      const data = await this.service.updateExam(examId, {
        code: body.code,
        level: normalizedLevel,
        title: body.title,
        description: body.description,
        totalScore: body.totalScore,
        passTotalScore: body.passTotalScore,
        isPublished: body.isPublished,
      });

      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  getExamForAdmin = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = parsePositiveInt(req.params.id, "examId");
      const data = await this.service.getExamForAdmin(examId);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateSection = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sectionId = parsePositiveInt(req.params.sectionId, "sectionId");
      const data = await this.service.updateSection(sectionId, req.body ?? {});
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  createMondai = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sectionId = parsePositiveInt(req.params.sectionId, "sectionId");
      const body = req.body ?? {};
      if (!body.mondaiCode || !body.title) {
        throw new JlptHttpError(400, "Thiếu mondaiCode hoặc title.");
      }
      const data = await this.service.createMondai(sectionId, body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateMondai = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const mondaiId = parsePositiveInt(req.params.mondaiId, "mondaiId");
      const data = await this.service.updateMondai(mondaiId, req.body ?? {});
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteMondai = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const mondaiId = parsePositiveInt(req.params.mondaiId, "mondaiId");
      const data = await this.service.deleteMondai(mondaiId);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  createStimulus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const mondaiId = parsePositiveInt(req.params.mondaiId, "mondaiId");
      const data = await this.service.createStimulus(mondaiId, req.body ?? {});
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateStimulus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stimulusId = parsePositiveInt(req.params.stimulusId, "stimulusId");
      const data = await this.service.updateStimulus(
        stimulusId,
        req.body ?? {},
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteStimulus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stimulusId = parsePositiveInt(req.params.stimulusId, "stimulusId");
      const data = await this.service.deleteStimulus(stimulusId);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  createQuestion = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const mondaiId = parsePositiveInt(req.params.mondaiId, "mondaiId");
      const body = req.body ?? {};
      if (
        typeof body.questionNumber !== "number" ||
        !body.prompt ||
        !body.option1 ||
        !body.option2 ||
        !body.option3 ||
        !body.option4 ||
        typeof body.correctIndex !== "number"
      ) {
        throw new JlptHttpError(400, "Thiếu thông tin câu hỏi hoặc 4 đáp án.");
      }
      const data = await this.service.createQuestion(mondaiId, body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  };

  updateQuestion = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const questionId = parsePositiveInt(req.params.questionId, "questionId");
      const data = await this.service.updateQuestion(
        questionId,
        req.body ?? {},
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };

  deleteQuestion = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const questionId = parsePositiveInt(req.params.questionId, "questionId");
      const data = await this.service.deleteQuestion(questionId);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  };
}
