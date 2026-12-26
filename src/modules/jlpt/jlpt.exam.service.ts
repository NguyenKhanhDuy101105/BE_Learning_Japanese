import {
  PrismaClient,
  type JlptLevel,
  type JlptScoringGroup,
  type JlptSectionKey,
} from "@prisma/client";
import {
  JlptHttpError,
  type CreateJlptExamInput,
  type ImportExamContentInput,
  type UpdateJlptExamInput,
} from "./jlpt.types";

const DEFAULT_SECTIONS_BY_LEVEL: Record<
  JlptLevel,
  Array<{
    sectionKey: JlptSectionKey;
    scoringGroup: JlptScoringGroup;
    title: string;
    durationSeconds: number;
    orderIndex: number;
  }>
> = {
  N5: [
    {
      sectionKey: "vocab",
      scoringGroup: "language",
      title: "Từ vựng (文字・語彙)",
      durationSeconds: 25 * 60,
      orderIndex: 1,
    },
    {
      sectionKey: "grammar_reading",
      scoringGroup: "reading",
      title: "Ngữ pháp & Đọc hiểu",
      durationSeconds: 50 * 60,
      orderIndex: 2,
    },
    {
      sectionKey: "listening",
      scoringGroup: "listening",
      title: "Nghe hiểu (聴解)",
      durationSeconds: 30 * 60,
      orderIndex: 3,
    },
  ],
  N4: [
    {
      sectionKey: "vocab",
      scoringGroup: "language",
      title: "Từ vựng (文字・語彙)",
      durationSeconds: 30 * 60,
      orderIndex: 1,
    },
    {
      sectionKey: "grammar_reading",
      scoringGroup: "reading",
      title: "Ngữ pháp & Đọc hiểu",
      durationSeconds: 60 * 60,
      orderIndex: 2,
    },
    {
      sectionKey: "listening",
      scoringGroup: "listening",
      title: "Nghe hiểu (聴解)",
      durationSeconds: 35 * 60,
      orderIndex: 3,
    },
  ],
  N3: [
    {
      sectionKey: "vocab",
      scoringGroup: "language",
      title: "Từ vựng (文字・語彙)",
      durationSeconds: 30 * 60,
      orderIndex: 1,
    },
    {
      sectionKey: "grammar_reading",
      scoringGroup: "reading",
      title: "Ngữ pháp & Đọc hiểu",
      durationSeconds: 70 * 60,
      orderIndex: 2,
    },
    {
      sectionKey: "listening",
      scoringGroup: "listening",
      title: "Nghe hiểu (聴解)",
      durationSeconds: 40 * 60,
      orderIndex: 3,
    },
  ],
  N2: [
    {
      sectionKey: "language_reading",
      scoringGroup: "language",
      title: "Kiến thức ngôn ngữ & Đọc hiểu",
      durationSeconds: 105 * 60,
      orderIndex: 1,
    },
    {
      sectionKey: "listening",
      scoringGroup: "listening",
      title: "Nghe hiểu (聴解)",
      durationSeconds: 50 * 60,
      orderIndex: 2,
    },
  ],
  N1: [
    {
      sectionKey: "language_reading",
      scoringGroup: "language",
      title: "Kiến thức ngôn ngữ & Đọc hiểu",
      durationSeconds: 110 * 60,
      orderIndex: 1,
    },
    {
      sectionKey: "listening",
      scoringGroup: "listening",
      title: "Nghe hiểu (聴解)",
      durationSeconds: 60 * 60,
      orderIndex: 2,
    },
  ],
};

export class JlptExamService {
  constructor(private readonly prisma: PrismaClient) {}

  private async ensurePublishable(examId: number) {
    const examWithCounts = await this.prisma.jlptExam.findUnique({
      where: { id: examId },
      include: {
        sections: {
          include: {
            mondais: {
              include: { _count: { select: { questions: true } } },
            },
          },
        },
      },
    });
    const totalQuestions =
      examWithCounts?.sections.reduce(
        (acc, s) =>
          acc + s.mondais.reduce((mAcc, m) => mAcc + m._count.questions, 0),
        0,
      ) ?? 0;
    if (!examWithCounts?.sections.length || totalQuestions === 0) {
      throw new JlptHttpError(
        400,
        "Đề thi cần có ít nhất 1 phần thi và 1 câu hỏi trước khi xuất bản.",
      );
    }
  }

  async listExams(options?: {
    level?: JlptLevel;
    includeUnpublished?: boolean;
  }) {
    const exams = await this.prisma.jlptExam.findMany({
      where: {
        ...(options?.includeUnpublished ? {} : { isPublished: true }),
        ...(options?.level ? { level: options.level } : {}),
      },
      orderBy: [{ level: "asc" }, { id: "desc" }],
      include: {
        sections: {
          select: {
            durationSeconds: true,
            mondais: {
              select: { _count: { select: { questions: true } } },
            },
          },
        },
      },
    });

    return exams.map((exam) => {
      const totalDurationSeconds = exam.sections.reduce(
        (acc, s) => acc + s.durationSeconds,
        0,
      );
      const totalQuestions = exam.sections.reduce(
        (acc, s) =>
          acc + s.mondais.reduce((mAcc, m) => mAcc + m._count.questions, 0),
        0,
      );
      const { sections: _sections, ...rest } = exam;
      return { ...rest, totalDurationSeconds, totalQuestions };
    });
  }

  async getExamForTaking(examId: number, includeUnpublished = false) {
    const exam = await this.prisma.jlptExam.findFirst({
      where: {
        id: examId,
        ...(includeUnpublished ? {} : { isPublished: true }),
      },
      select: {
        id: true,
        code: true,
        level: true,
        title: true,
        description: true,
        totalScore: true,
        passTotalScore: true,
        isPublished: true,
        sections: {
          orderBy: { orderIndex: "asc" },
          select: {
            id: true,
            sectionKey: true,
            scoringGroup: true,
            title: true,
            durationSeconds: true,
            orderIndex: true,
            mondais: {
              orderBy: { orderIndex: "asc" },
              select: {
                id: true,
                mondaiCode: true,
                title: true,
                instruction: true,
                orderIndex: true,
                stimuli: {
                  orderBy: { orderIndex: "asc" },
                  select: {
                    id: true,
                    title: true,
                    passageText: true,
                    passageTextB: true,
                    audioUrl: true,
                    imageUrl: true,
                    orderIndex: true,
                  },
                },
                questions: {
                  orderBy: { questionNumber: "asc" },
                  select: {
                    id: true,
                    stimulusGroupId: true,
                    questionNumber: true,
                    prompt: true,
                    option1: true,
                    option2: true,
                    option3: true,
                    option4: true,
                    points: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!exam) {
      throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    }
    return exam;
  }

  async getExamForAdmin(examId: number) {
    const exam = await this.prisma.jlptExam.findUnique({
      where: { id: examId },
      include: {
        sections: {
          orderBy: { orderIndex: "asc" },
          include: {
            mondais: {
              orderBy: { orderIndex: "asc" },
              include: {
                stimuli: { orderBy: { orderIndex: "asc" } },
                questions: { orderBy: { questionNumber: "asc" } },
              },
            },
          },
        },
      },
    });

    if (!exam) {
      throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    }
    return exam;
  }

  async createExamWithDefaults(input: CreateJlptExamInput) {
    return this.prisma.jlptExam.create({
      data: {
        code: input.code.trim(),
        level: input.level,
        title: input.title.trim(),
        description: input.description ?? null,
        totalScore: input.totalScore ?? 180,
        passTotalScore: input.passTotalScore ?? 90,
        isPublished: input.isPublished ?? false,
        sections: { create: DEFAULT_SECTIONS_BY_LEVEL[input.level] },
      },
      include: { sections: { orderBy: { orderIndex: "asc" } } },
    });
  }

  async updateExam(examId: number, input: UpdateJlptExamInput) {
    const existing = await this.prisma.jlptExam.findUnique({
      where: { id: examId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    }

    const data: {
      code?: string;
      level?: JlptLevel;
      title?: string;
      description?: string | null;
      totalScore?: number;
      passTotalScore?: number;
      isPublished?: boolean;
    } = {};

    if (typeof input.code === "string") {
      const trimmedCode = input.code.trim();
      if (!trimmedCode)
        throw new JlptHttpError(400, "Mã đề không được để trống.");
      data.code = trimmedCode;
    }
    if (input.level !== undefined) data.level = input.level;
    if (typeof input.title === "string") {
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle) {
        throw new JlptHttpError(400, "Tiêu đề đề thi không được để trống.");
      }
      data.title = trimmedTitle;
    }
    if (input.description !== undefined) data.description = input.description;
    if (typeof input.totalScore === "number")
      data.totalScore = input.totalScore;
    if (typeof input.passTotalScore === "number") {
      data.passTotalScore = input.passTotalScore;
    }
    if (typeof input.isPublished === "boolean") {
      if (input.isPublished) await this.ensurePublishable(examId);
      data.isPublished = input.isPublished;
    }

    return this.prisma.jlptExam.update({
      where: { id: examId },
      data,
      include: { sections: { orderBy: { orderIndex: "asc" } } },
    });
  }

  async setPublishState(examId: number, isPublished: boolean) {
    const exam = await this.prisma.jlptExam.findUnique({
      where: { id: examId },
      select: { id: true },
    });
    if (!exam) throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    if (isPublished) await this.ensurePublishable(examId);

    return this.prisma.jlptExam.update({
      where: { id: examId },
      data: { isPublished },
    });
  }

  async deleteExam(examId: number) {
    const existing = await this.prisma.jlptExam.findUnique({
      where: { id: examId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    await this.prisma.jlptExam.delete({ where: { id: examId } });
    return { deleted: true, id: examId };
  }

  async importExamContent(examId: number, payload: ImportExamContentInput) {
    return this.prisma.$transaction(async (tx) => {
      const exam = await tx.jlptExam.findUnique({
        where: { id: examId },
        include: { sections: true },
      });
      if (!exam) throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");

      const sectionByKey = new Map(
        exam.sections.map((s) => [s.sectionKey, s.id]),
      );

      if (payload.replaceExisting) {
        await tx.jlptMondai.deleteMany({
          where: { sectionId: { in: exam.sections.map((s) => s.id) } },
        });
      }

      let importedMondais = 0;
      let importedStimuli = 0;
      let importedQuestions = 0;

      for (let mIdx = 0; mIdx < payload.mondais.length; mIdx++) {
        const mInput = payload.mondais[mIdx];
        const sectionId = sectionByKey.get(mInput.sectionKey);
        if (!sectionId) {
          throw new JlptHttpError(
            400,
            `Đề ${exam.code} không có section '${mInput.sectionKey}'.`,
          );
        }

        const mondai = await tx.jlptMondai.create({
          data: {
            sectionId,
            mondaiCode: mInput.mondaiCode.trim(),
            title: mInput.title.trim(),
            instruction: mInput.instruction ?? null,
            orderIndex: mInput.orderIndex ?? mIdx + 1,
          },
        });
        importedMondais++;

        const createdStimulusIds: number[] = [];
        for (let sIdx = 0; sIdx < (mInput.stimuli?.length ?? 0); sIdx++) {
          const sInput = mInput.stimuli![sIdx];
          const stimulus = await tx.jlptStimulusGroup.create({
            data: {
              mondaiId: mondai.id,
              title: sInput.title ?? null,
              passageText: sInput.passageText ?? null,
              passageTextB: sInput.passageTextB ?? null,
              audioUrl: sInput.audioUrl ?? null,
              imageUrl: sInput.imageUrl ?? null,
              transcript: sInput.transcript ?? null,
              orderIndex: sInput.orderIndex ?? sIdx + 1,
            },
          });
          createdStimulusIds.push(stimulus.id);
          importedStimuli++;
        }

        for (const qInput of mInput.questions) {
          if (qInput.correctIndex < 0 || qInput.correctIndex > 3) {
            throw new JlptHttpError(
              400,
              `Câu ${qInput.questionNumber} có correctIndex không hợp lệ (chỉ nhận 0..3).`,
            );
          }

          await tx.jlptQuestion.create({
            data: {
              mondaiId: mondai.id,
              stimulusGroupId:
                typeof qInput.stimulusGroupIndex === "number"
                  ? (createdStimulusIds[qInput.stimulusGroupIndex] ?? null)
                  : null,
              questionNumber: qInput.questionNumber,
              prompt: qInput.prompt,
              option1: qInput.option1,
              option2: qInput.option2,
              option3: qInput.option3,
              option4: qInput.option4,
              correctIndex: qInput.correctIndex,
              points: qInput.points ?? 1,
              explanation: qInput.explanation ?? null,
            },
          });
          importedQuestions++;
        }
      }

      return { examId, importedMondais, importedStimuli, importedQuestions };
    });
  }
}
