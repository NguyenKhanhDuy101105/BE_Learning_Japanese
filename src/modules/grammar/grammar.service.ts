import { PrismaClient } from "@prisma/client";
import { gradeGrammarExercise } from "./grammar.grader";

const prisma = new PrismaClient();

export async function getGrammarLessonsSummary() {
  const grouped = await prisma.grammarPoint.groupBy({
    by: ["lesson", "level"],
    _count: { id: true },
    orderBy: { lesson: "asc" },
  });

  // Lấy thêm chủ đề bài học từ bảng Vocabulary nếu có
  const vocabTopics = await prisma.vocabulary.findMany({
    distinct: ["lesson"],
    select: { lesson: true, topic: true },
  });
  const topicMap = new Map(vocabTopics.map((v) => [v.lesson, v.topic]));

  return grouped.map((g) => ({
    lesson: g.lesson,
    level: g.level,
    title: topicMap.get(g.lesson) || `Bài ${g.lesson}`,
    totalPatterns: g._count.id,
  }));
}

export async function getLessonGrammarDetail(lesson: number) {
  const points = await prisma.grammarPoint.findMany({
    where: { lesson },
    orderBy: { order: "asc" },
  });

  const exercises = await prisma.grammarExercise.findMany({
    where: { lesson },
    orderBy: { id: "asc" },
  });

  const vocabSample = await prisma.vocabulary.findFirst({
    where: { lesson },
    select: { topic: true },
  });

  return {
    lesson,
    level: lesson <= 25 ? "N5" : "N4",
    title: vocabSample?.topic || `Bài ${lesson}`,
    points,
    exercises,
  };
}

export async function checkExerciseAnswer(
  exerciseId: number,
  userAnswer: string,
) {
  const exercise = await prisma.grammarExercise.findUnique({
    where: { id: exerciseId },
    include: { grammarPoint: { select: { pattern: true } } },
  });

  if (!exercise) {
    throw new Error("Không tìm thấy câu hỏi bài tập.");
  }

  return gradeGrammarExercise({
    type: exercise.type,
    prompt: exercise.prompt,
    userAnswer,
    sampleAnswer: exercise.answer,
    acceptedAnswers: Array.isArray(exercise.acceptedAnswers)
      ? (exercise.acceptedAnswers as string[])
      : [],
    grammarPattern: exercise.grammarPoint?.pattern,
  });
}
