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
  type SaveAnswerInput,
  type SubmitAttemptDetail,
  type SubmitAttemptResult,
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

export class JlptService {
  constructor(private readonly prisma: PrismaClient) {}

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
              select: {
                _count: { select: { questions: true } },
              },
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

  async createExamWithDefaults(input: CreateJlptExamInput) {
    const defaults = DEFAULT_SECTIONS_BY_LEVEL[input.level];

    return this.prisma.jlptExam.create({
      data: {
        code: input.code.trim(),
        level: input.level,
        title: input.title.trim(),
        description: input.description ?? null,
        totalScore: input.totalScore ?? 180,
        passTotalScore: input.passTotalScore ?? 90,
        isPublished: input.isPublished ?? false,
        sections: {
          create: defaults,
        },
      },
      include: {
        sections: { orderBy: { orderIndex: "asc" } },
      },
    });
  }

  async setPublishState(examId: number, isPublished: boolean) {
    const exam = await this.prisma.jlptExam.findUnique({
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

    if (!exam) {
      throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    }

    if (isPublished) {
      const totalQuestions = exam.sections.reduce(
        (acc, s) =>
          acc + s.mondais.reduce((mAcc, m) => mAcc + m._count.questions, 0),
        0,
      );
      if (exam.sections.length === 0 || totalQuestions === 0) {
        throw new JlptHttpError(
          400,
          "Đề thi cần có ít nhất 1 phần thi và 1 câu hỏi trước khi xuất bản.",
        );
      }
    }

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
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
    }
    await this.prisma.jlptExam.delete({ where: { id: examId } });
    return { deleted: true, id: examId };
  }

  async importExamContent(examId: number, payload: ImportExamContentInput) {
    return this.prisma.$transaction(async (tx) => {
      const exam = await tx.jlptExam.findUnique({
        where: { id: examId },
        include: { sections: true },
      });
      if (!exam) {
        throw new JlptHttpError(404, "Không tìm thấy đề thi JLPT.");
      }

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

          const stimulusGroupId =
            typeof qInput.stimulusGroupIndex === "number"
              ? (createdStimulusIds[qInput.stimulusGroupIndex] ?? null)
              : null;

          await tx.jlptQuestion.create({
            data: {
              mondaiId: mondai.id,
              stimulusGroupId,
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

      return {
        examId,
        importedMondais,
        importedStimuli,
        importedQuestions,
      };
    });
  }

  async startAttempt(examId: number, userId: number) {
    const exam = await this.prisma.jlptExam.findFirst({
      where: { id: examId, isPublished: true },
      select: { id: true },
    });
    if (!exam) {
      throw new JlptHttpError(
        404,
        "Không tìm thấy đề thi hoặc đề chưa xuất bản.",
      );
    }

    const existingInProgress = await this.prisma.jlptAttempt.findFirst({
      where: { examId, userId, status: "in_progress" },
      include: { answers: true },
      orderBy: { startedAt: "desc" },
    });
    if (existingInProgress) {
      return existingInProgress;
    }

    return this.prisma.jlptAttempt.create({
      data: { examId, userId, status: "in_progress" },
      include: { answers: true },
    });
  }

  async saveAnswers(
    attemptId: number,
    userId: number,
    answers: SaveAnswerInput[],
  ) {
    const attempt = await this.prisma.jlptAttempt.findFirst({
      where: { id: attemptId, userId },
    });
    if (!attempt) {
      throw new JlptHttpError(404, "Không tìm thấy lượt làm bài.");
    }
    if (attempt.status !== "in_progress") {
      throw new JlptHttpError(409, "Lượt làm bài đã nộp hoặc hết hạn.");
    }

    await this.prisma.$transaction(
      answers.map((ans) =>
        this.prisma.jlptAttemptAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId,
              questionId: ans.questionId,
            },
          },
          create: {
            attemptId,
            questionId: ans.questionId,
            selectedIndex: ans.selectedIndex,
          },
          update: {
            selectedIndex: ans.selectedIndex,
            answeredAt: new Date(),
          },
        }),
      ),
    );

    return { attemptId, savedCount: answers.length };
  }

  async submitAttempt(
    attemptId: number,
    userId: number,
    finalAnswers?: SaveAnswerInput[],
  ): Promise<SubmitAttemptResult> {
    return this.prisma.$transaction(async (tx) => {
      const attempt = await tx.jlptAttempt.findFirst({
        where: { id: attemptId, userId },
        include: {
          exam: {
            include: {
              sections: {
                include: {
                  mondais: {
                    include: {
                      questions: {
                        include: { stimulusGroup: true },
                      },
                    },
                  },
                },
              },
            },
          },
          answers: true,
        },
      });

      if (!attempt) {
        throw new JlptHttpError(404, "Không tìm thấy lượt làm bài.");
      }

      const answerMap = new Map<number, number | null>(
        attempt.answers.map((a) => [a.questionId, a.selectedIndex]),
      );

      if (finalAnswers?.length) {
        for (const item of finalAnswers) {
          answerMap.set(item.questionId, item.selectedIndex);
        }
      }

      const rawEarned: Record<JlptScoringGroup, number> = {
        language: 0,
        reading: 0,
        listening: 0,
      };
      const rawMax: Record<JlptScoringGroup, number> = {
        language: 0,
        reading: 0,
        listening: 0,
      };

      const details: SubmitAttemptDetail[] = [];

      for (const section of attempt.exam.sections) {
        const group = section.scoringGroup;
        for (const mondai of section.mondais) {
          for (const q of mondai.questions) {
            const selectedIndex = answerMap.get(q.id) ?? null;
            const pts = Number(q.points) || 1;
            const isCorrect =
              selectedIndex !== null && selectedIndex === q.correctIndex;

            rawMax[group] += pts;
            if (isCorrect) rawEarned[group] += pts;

            details.push({
              questionId: q.id,
              selectedIndex,
              correctIndex: q.correctIndex,
              isCorrect,
              explanation: q.explanation,
              transcript: q.stimulusGroup?.transcript ?? null,
            });

            await tx.jlptAttemptAnswer.upsert({
              where: {
                attemptId_questionId: {
                  attemptId: attempt.id,
                  questionId: q.id,
                },
              },
              create: {
                attemptId: attempt.id,
                questionId: q.id,
                selectedIndex,
                isCorrect,
              },
              update: {
                selectedIndex,
                isCorrect,
                answeredAt: new Date(),
              },
            });
          }
        }
      }

      const scale60 = (group: JlptScoringGroup) =>
        rawMax[group] > 0
          ? Number(((rawEarned[group] / rawMax[group]) * 60).toFixed(2))
          : 0;

      const scoreLanguage = scale60("language");
      const scoreReading = scale60("reading");
      const scoreListening = scale60("listening");
      const totalScore = Number(
        (scoreLanguage + scoreReading + scoreListening).toFixed(2),
      );
      const isPassed = totalScore >= attempt.exam.passTotalScore;

      await tx.jlptAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "submitted",
          submittedAt: new Date(),
          scoreLanguage,
          scoreReading,
          scoreListening,
          totalScore,
          isPassed,
        },
      });

      return {
        attemptId: attempt.id,
        status: "submitted",
        scoreLanguage,
        scoreReading,
        scoreListening,
        totalScore,
        isPassed,
        details,
      };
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

    const nextLevel = input.level;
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
      if (!trimmedCode) {
        throw new JlptHttpError(400, "Mã đề không được để trống.");
      }
      data.code = trimmedCode;
    }

    if (nextLevel !== undefined) {
      data.level = nextLevel;
    }

    if (typeof input.title === "string") {
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle) {
        throw new JlptHttpError(400, "Tiêu đề đề thi không được để trống.");
      }
      data.title = trimmedTitle;
    }

    if (input.description !== undefined) {
      data.description = input.description;
    }

    if (typeof input.totalScore === "number") {
      data.totalScore = input.totalScore;
    }

    if (typeof input.passTotalScore === "number") {
      data.passTotalScore = input.passTotalScore;
    }

    if (typeof input.isPublished === "boolean") {
      if (input.isPublished) {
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
      data.isPublished = input.isPublished;
    }

    return this.prisma.jlptExam.update({
      where: { id: examId },
      data,
      include: {
        sections: { orderBy: { orderIndex: "asc" } },
      },
    });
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

  async updateSection(
    sectionId: number,
    input: { title?: string; durationSeconds?: number; orderIndex?: number },
  ) {
    const existing = await this.prisma.jlptSection.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy phần thi.");
    }

    return this.prisma.jlptSection.update({
      where: { id: sectionId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.durationSeconds !== undefined
          ? { durationSeconds: Math.max(60, Math.round(input.durationSeconds)) }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async createMondai(
    sectionId: number,
    input: {
      mondaiCode: string;
      title: string;
      instruction?: string | null;
      orderIndex?: number;
    },
  ) {
    const section = await this.prisma.jlptSection.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });
    if (!section) {
      throw new JlptHttpError(404, "Không tìm thấy phần thi.");
    }

    return this.prisma.jlptMondai.create({
      data: {
        sectionId,
        mondaiCode: input.mondaiCode.trim(),
        title: input.title.trim(),
        instruction: input.instruction ?? null,
        orderIndex: input.orderIndex ?? 1,
      },
      include: { stimuli: true, questions: true },
    });
  }

  async updateMondai(
    mondaiId: number,
    input: {
      mondaiCode?: string;
      title?: string;
      instruction?: string | null;
      orderIndex?: number;
    },
  ) {
    const existing = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    }

    return this.prisma.jlptMondai.update({
      where: { id: mondaiId },
      data: {
        ...(input.mondaiCode !== undefined
          ? { mondaiCode: input.mondaiCode.trim() }
          : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.instruction !== undefined
          ? { instruction: input.instruction }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async deleteMondai(mondaiId: number) {
    const existing = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    }
    await this.prisma.jlptMondai.delete({ where: { id: mondaiId } });
    return { deleted: true, id: mondaiId };
  }

  async createStimulus(
    mondaiId: number,
    input: {
      title?: string | null;
      passageText?: string | null;
      passageTextB?: string | null;
      audioUrl?: string | null;
      imageUrl?: string | null;
      transcript?: string | null;
      orderIndex?: number;
    },
  ) {
    const mondai = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!mondai) {
      throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    }

    return this.prisma.jlptStimulusGroup.create({
      data: {
        mondaiId,
        title: input.title ?? null,
        passageText: input.passageText ?? null,
        passageTextB: input.passageTextB ?? null,
        audioUrl: input.audioUrl ?? null,
        imageUrl: input.imageUrl ?? null,
        transcript: input.transcript ?? null,
        orderIndex: input.orderIndex ?? 1,
      },
    });
  }

  async updateStimulus(
    stimulusId: number,
    input: {
      title?: string | null;
      passageText?: string | null;
      passageTextB?: string | null;
      audioUrl?: string | null;
      imageUrl?: string | null;
      transcript?: string | null;
      orderIndex?: number;
    },
  ) {
    const existing = await this.prisma.jlptStimulusGroup.findUnique({
      where: { id: stimulusId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đoạn văn / audio.");
    }

    return this.prisma.jlptStimulusGroup.update({
      where: { id: stimulusId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.passageText !== undefined
          ? { passageText: input.passageText }
          : {}),
        ...(input.passageTextB !== undefined
          ? { passageTextB: input.passageTextB }
          : {}),
        ...(input.audioUrl !== undefined ? { audioUrl: input.audioUrl } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.transcript !== undefined
          ? { transcript: input.transcript }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async deleteStimulus(stimulusId: number) {
    const existing = await this.prisma.jlptStimulusGroup.findUnique({
      where: { id: stimulusId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đoạn văn / audio.");
    }
    await this.prisma.jlptStimulusGroup.delete({ where: { id: stimulusId } });
    return { deleted: true, id: stimulusId };
  }

  async createQuestion(
    mondaiId: number,
    input: {
      stimulusGroupId?: number | null;
      questionNumber: number;
      prompt: string;
      option1: string;
      option2: string;
      option3: string;
      option4: string;
      correctIndex: number;
      points?: number;
      explanation?: string | null;
    },
  ) {
    const mondai = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!mondai) {
      throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    }
    if (input.correctIndex < 0 || input.correctIndex > 3) {
      throw new JlptHttpError(400, "correctIndex chỉ nhận giá trị 0..3.");
    }

    return this.prisma.jlptQuestion.create({
      data: {
        mondaiId,
        stimulusGroupId: input.stimulusGroupId ?? null,
        questionNumber: input.questionNumber,
        prompt: input.prompt,
        option1: input.option1,
        option2: input.option2,
        option3: input.option3,
        option4: input.option4,
        correctIndex: input.correctIndex,
        points: input.points ?? 1,
        explanation: input.explanation ?? null,
      },
    });
  }

  async updateQuestion(
    questionId: number,
    input: {
      stimulusGroupId?: number | null;
      questionNumber?: number;
      prompt?: string;
      option1?: string;
      option2?: string;
      option3?: string;
      option4?: string;
      correctIndex?: number;
      points?: number;
      explanation?: string | null;
    },
  ) {
    const existing = await this.prisma.jlptQuestion.findUnique({
      where: { id: questionId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy câu hỏi.");
    }
    if (
      input.correctIndex !== undefined &&
      (input.correctIndex < 0 || input.correctIndex > 3)
    ) {
      throw new JlptHttpError(400, "correctIndex chỉ nhận giá trị 0..3.");
    }

    return this.prisma.jlptQuestion.update({
      where: { id: questionId },
      data: {
        ...(input.stimulusGroupId !== undefined
          ? { stimulusGroupId: input.stimulusGroupId }
          : {}),
        ...(input.questionNumber !== undefined
          ? { questionNumber: input.questionNumber }
          : {}),
        ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
        ...(input.option1 !== undefined ? { option1: input.option1 } : {}),
        ...(input.option2 !== undefined ? { option2: input.option2 } : {}),
        ...(input.option3 !== undefined ? { option3: input.option3 } : {}),
        ...(input.option4 !== undefined ? { option4: input.option4 } : {}),
        ...(input.correctIndex !== undefined
          ? { correctIndex: input.correctIndex }
          : {}),
        ...(input.points !== undefined ? { points: input.points } : {}),
        ...(input.explanation !== undefined
          ? { explanation: input.explanation }
          : {}),
      },
    });
  }

  async deleteQuestion(questionId: number) {
    const existing = await this.prisma.jlptQuestion.findUnique({
      where: { id: questionId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy câu hỏi.");
    }
    await this.prisma.jlptQuestion.delete({ where: { id: questionId } });
    return { deleted: true, id: questionId };
  }
}
