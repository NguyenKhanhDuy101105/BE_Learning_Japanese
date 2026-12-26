import { PrismaClient, type JlptScoringGroup } from "@prisma/client";
import {
  JlptHttpError,
  type SaveAnswerInput,
  type SubmitAttemptDetail,
  type SubmitAttemptResult,
} from "./jlpt.types";

export class JlptAttemptService {
  constructor(private readonly prisma: PrismaClient) {}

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
    if (existingInProgress) return existingInProgress;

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
    if (!attempt) throw new JlptHttpError(404, "Không tìm thấy lượt làm bài.");
    if (attempt.status !== "in_progress") {
      throw new JlptHttpError(409, "Lượt làm bài đã nộp hoặc hết hạn.");
    }

    await this.prisma.$transaction(
      answers.map((ans) =>
        this.prisma.jlptAttemptAnswer.upsert({
          where: {
            attemptId_questionId: { attemptId, questionId: ans.questionId },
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
                      questions: { include: { stimulusGroup: true } },
                    },
                  },
                },
              },
            },
          },
          answers: true,
        },
      });
      if (!attempt)
        throw new JlptHttpError(404, "Không tìm thấy lượt làm bài.");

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
              update: { selectedIndex, isCorrect, answeredAt: new Date() },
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
}
