import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

// Lấy danh sách 50 bài học kèm chủ đề và tổng số từ từng bài
export const getAllLessonsSummary = async () => {
  const grouped = await prisma.vocabulary.groupBy({
    by: ["lesson", "level", "topic"],
    _count: { id: true },
    orderBy: { lesson: "asc" },
  });

  return grouped.map((item) => {
    // Tách bỏ tiền tố "Bài X: " nếu có để hiển thị tiêu đề gọn
    const cleanTitle = item.topic.replace(/^Bài\s*\d+\s*:\s*/i, "").trim();
    return {
      lesson: item.lesson,
      level: item.level,
      title: cleanTitle || `Bài ${item.lesson}`,
      fullTopic: item.topic,
      totalWords: item._count.id,
    };
  });
};

// Lấy toàn bộ từ vựng của 1 bài học cụ thể
export const getVocabByLesson = async (lesson: number) => {
  const items = await prisma.vocabulary.findMany({
    where: { lesson },
    orderBy: { id: "asc" },
  });

  const first = items[0];
  const cleanTitle = first
    ? first.topic.replace(/^Bài\s*\d+\s*:\s*/i, "").trim()
    : `Bài ${lesson}`;

  return {
    lesson,
    level: first?.level ?? (lesson <= 25 ? "N5" : "N4"),
    title: cleanTitle,
    items,
  };
};

// Lấy từ vựng ngẫu nhiên (dùng cho nút "Học từ vựng ngẫu nhiên" / "Kiểm tra tổng hợp")
export const getRandomVocab = async (level?: string, limit = 20) => {
  const where = level && level !== "all" ? { level } : {};
  const all = await prisma.vocabulary.findMany({ where });
  return all.sort(() => 0.5 - Math.random()).slice(0, limit);
};
