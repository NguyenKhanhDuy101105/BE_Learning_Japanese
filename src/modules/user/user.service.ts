import { z } from "zod";
import { prisma } from "../../config/database.js";

export const toggleSavedVocabSchema = z.object({
  vocabularyId: z.number().int().positive().optional(),
  vocabKey: z.string().min(1),
  level: z.enum(["N5", "N4"]),
  lesson: z.number().int().min(1).max(50),
  word: z.string().min(1),
  reading: z.string().min(1),
  meaning: z.string().min(1),
});

export const updateSavedVocabStatusSchema = z.object({
  vocabKey: z.string().min(1),
  status: z.enum(["UNLEARNED", "LEARNING", "MASTERED"]),
});

export const updateWordProgressSchema = z.object({
  status: z.enum(["UNLEARNED", "LEARNING", "MASTERED"]),
});

export const updateLessonProgressSchema = z.object({
  level: z.enum(["N5", "N4"]),
  lesson: z.number().int().min(1).max(50),
  completedWords: z.number().int().min(0),
  totalWords: z.number().int().min(1),
});

const SAVED_VOCAB_INCLUDE = {
  vocabulary: {
    select: {
      hanViet: true,
      partOfSpeech: true,
      exampleJp: true,
      exampleReading: true,
      exampleMeaning: true,
    },
  },
} as const;

async function syncLessonProgressFromWords(
  userId: number,
  level: string,
  lesson: number,
) {
  const [completedWords, totalWords] = await Promise.all([
    prisma.userVocabProgress.count({
      where: { userId, level, lesson, status: "MASTERED" },
    }),
    prisma.vocabulary.count({
      where: { level, lesson },
    }),
  ]);

  const progressPct =
    totalWords > 0
      ? Number(((completedWords / totalWords) * 100).toFixed(2))
      : 0;
  const isCompleted = totalWords > 0 && completedWords >= totalWords;

  return prisma.lessonProgress.upsert({
    where: {
      userId_level_lesson: { userId, level, lesson },
    },
    update: {
      completedWords,
      totalWords,
      progressPct,
      isCompleted,
    },
    create: {
      userId,
      level,
      lesson,
      completedWords,
      totalWords,
      progressPct,
      isCompleted,
    },
  });
}

export async function getSavedVocabularies(userId: number) {
  return prisma.savedVocabulary.findMany({
    where: { userId },
    include: SAVED_VOCAB_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
}

export async function toggleSavedVocabulary(
  userId: number,
  data: z.infer<typeof toggleSavedVocabSchema>,
) {
  const existing = await prisma.savedVocabulary.findUnique({
    where: {
      userId_vocabKey: { userId, vocabKey: data.vocabKey },
    },
  });

  if (existing) {
    await prisma.savedVocabulary.delete({ where: { id: existing.id } });
    return { saved: false, vocabKey: data.vocabKey };
  }

  // Kế thừa trạng thái học hiện tại nếu từ này đã từng được đánh dấu trong bài
  let initialStatus: "UNLEARNED" | "LEARNING" | "MASTERED" = "UNLEARNED";
  if (data.vocabularyId) {
    const wordProgress = await prisma.userVocabProgress.findUnique({
      where: {
        userId_vocabularyId: { userId, vocabularyId: data.vocabularyId },
      },
      select: { status: true },
    });
    if (wordProgress) {
      initialStatus = wordProgress.status;
    }
  }

  const created = await prisma.savedVocabulary.create({
    data: {
      userId,
      vocabularyId: data.vocabularyId ?? null,
      vocabKey: data.vocabKey,
      level: data.level,
      lesson: data.lesson,
      word: data.word,
      reading: data.reading,
      meaning: data.meaning,
      status: initialStatus,
    },
    include: SAVED_VOCAB_INCLUDE,
  });

  return { saved: true, item: created };
}

export async function updateSavedVocabularyStatus(
  userId: number,
  data: z.infer<typeof updateSavedVocabStatusSchema>,
) {
  const existing = await prisma.savedVocabulary.findUnique({
    where: {
      userId_vocabKey: { userId, vocabKey: data.vocabKey },
    },
  });

  if (!existing) {
    return null;
  }

  const updated = await prisma.savedVocabulary.update({
    where: { id: existing.id },
    data: { status: data.status },
    include: SAVED_VOCAB_INCLUDE,
  });

  // Đồng bộ luôn sang UserVocabProgress + LessonProgress nếu từ có vocabularyId
  if (existing.vocabularyId) {
    await prisma.userVocabProgress.upsert({
      where: {
        userId_vocabularyId: {
          userId,
          vocabularyId: existing.vocabularyId,
        },
      },
      update: { status: data.status },
      create: {
        userId,
        vocabularyId: existing.vocabularyId,
        level: existing.level,
        lesson: existing.lesson,
        status: data.status,
      },
    });

    await syncLessonProgressFromWords(userId, existing.level, existing.lesson);
  }

  return updated;
}

export async function updateWordMemoryProgress(
  userId: number,
  vocabularyId: number,
  status: "UNLEARNED" | "LEARNING" | "MASTERED",
) {
  const vocab = await prisma.vocabulary.findUnique({
    where: { id: vocabularyId },
    select: { id: true, level: true, lesson: true },
  });

  if (!vocab) {
    return null;
  }

  await prisma.userVocabProgress.upsert({
    where: {
      userId_vocabularyId: { userId, vocabularyId },
    },
    update: { status },
    create: {
      userId,
      vocabularyId,
      level: vocab.level,
      lesson: vocab.lesson,
      status,
    },
  });

  // Nếu từ này cũng đang nằm trong kho SavedVocabulary thì đồng bộ trạng thái luôn
  await prisma.savedVocabulary.updateMany({
    where: { userId, vocabularyId },
    data: { status },
  });

  const lessonProgress = await syncLessonProgressFromWords(
    userId,
    vocab.level,
    vocab.lesson,
  );

  return {
    vocabularyId,
    status: status.toLowerCase() as "unlearned" | "learning" | "mastered",
    lessonProgress,
  };
}

export async function getLessonWordProgress(userId: number, lesson: number) {
  const level = lesson <= 25 ? "N5" : "N4";

  const [wordRows, totalWords, savedProgress] = await Promise.all([
    prisma.userVocabProgress.findMany({
      where: { userId, lesson },
      select: { vocabularyId: true, status: true },
    }),
    prisma.vocabulary.count({
      where: { level, lesson },
    }),
    prisma.lessonProgress.findUnique({
      where: {
        userId_level_lesson: { userId, level, lesson },
      },
    }),
  ]);

  const statusMap: Record<string, "unlearned" | "learning" | "mastered"> = {};
  for (const row of wordRows) {
    const key = `minna_${String(lesson).padStart(2, "0")}_${row.vocabularyId}`;
    statusMap[key] = row.status.toLowerCase() as
      "unlearned" | "learning" | "mastered";
  }

  return {
    lesson,
    level,
    progress: savedProgress ?? {
      level,
      lesson,
      completedWords: 0,
      totalWords,
      progressPct: 0,
      isCompleted: false,
    },
    statusMap,
  };
}

export async function upsertLessonProgress(
  userId: number,
  data: z.infer<typeof updateLessonProgressSchema>,
) {
  const clampedCompleted = Math.min(data.completedWords, data.totalWords);
  const pct = Number(((clampedCompleted / data.totalWords) * 100).toFixed(2));
  const isCompleted = clampedCompleted >= data.totalWords;

  return prisma.lessonProgress.upsert({
    where: {
      userId_level_lesson: {
        userId,
        level: data.level,
        lesson: data.lesson,
      },
    },
    update: {
      completedWords: clampedCompleted,
      totalWords: data.totalWords,
      progressPct: pct,
      isCompleted,
    },
    create: {
      userId,
      level: data.level,
      lesson: data.lesson,
      completedWords: clampedCompleted,
      totalWords: data.totalWords,
      progressPct: pct,
      isCompleted,
    },
  });
}

export async function getUserLevelSummary(userId: number) {
  const rows = await prisma.lessonProgress.findMany({
    where: { userId },
    select: {
      level: true,
      lesson: true,
      completedWords: true,
      totalWords: true,
      progressPct: true,
      isCompleted: true,
    },
  });

  // N5 gồm 25 bài (1..25), N4 gồm 25 bài (26..50)
  const calcLevelPct = (level: "N5" | "N4") => {
    const sum = rows
      .filter((r) => r.level === level)
      .reduce((acc, r) => acc + Number(r.progressPct), 0);
    return Number((sum / 25).toFixed(2));
  };

  return {
    N5: calcLevelPct("N5"),
    N4: calcLevelPct("N4"),
    lessons: rows,
  };
}
