import { PrismaClient, GrammarExerciseType } from "@prisma/client";
import * as XLSX from "xlsx";
import path from "path";
import fs from "fs";

const prisma = new PrismaClient();

const VALID_TYPES: GrammarExerciseType[] = [
  "CUE_WRITING",
  "REORDER",
  "TRANSLATE_VI_JP",
  "TRANSLATE_JP_VI",
];

async function main() {
  const fileName = process.argv[2];
  if (!fileName) {
    throw new Error(
      "Vui lòng truyền tên file. Ví dụ: npx tsx prisma/seed-exercises-append.ts baitap_1_5.csv",
    );
  }

  const filePath = path.resolve(__dirname, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Không tìm thấy file tại: ${filePath}`);
  }

  const workbook = XLSX.readFile(filePath, { raw: false });
  const sheetName = workbook.Sheets["BaiTap"]
    ? "BaiTap"
    : workbook.SheetNames[0];

  const rows: unknown[][] = XLSX.utils.sheet_to_json(
    workbook.Sheets[sheetName],
    { header: 1 },
  );

  const validRows = rows.slice(1).filter((r) => {
    const lesson = Number(r[0]);
    const type = String(r[2] ?? "").trim() as GrammarExerciseType;
    return (
      !Number.isNaN(lesson) &&
      lesson > 0 &&
      VALID_TYPES.includes(type) &&
      Boolean(r[3]) &&
      Boolean(r[5])
    );
  });

  if (validRows.length === 0) {
    console.log("Không tìm thấy dòng bài tập hợp lệ nào trong file.");
    return;
  }

  const lessonsInFile = Array.from(
    new Set(validRows.map((r) => Number(r[0]))),
  ).sort((a, b) => a - b);

  // 1. Chỉ xóa bài tập cũ của đúng những bài có mặt trong file này
  const deleted = await prisma.grammarExercise.deleteMany({
    where: { lesson: { in: lessonsInFile } },
  });

  // 2. Lấy danh sách GrammarPoint hiện có để tự động map khóa ngoại grammarPointId
  const existingPoints = await prisma.grammarPoint.findMany({
    where: { lesson: { in: lessonsInFile } },
    select: { id: true, lesson: true, order: true },
  });

  const pointsMap = new Map<string, number>();
  for (const p of existingPoints) {
    pointsMap.set(`${p.lesson}-${p.order}`, p.id);
  }

  // 3. Chuẩn hóa dữ liệu trước khi insert
  const exercisesData = validRows.map((r) => {
    const lesson = Number(r[0]);
    const pointOrder = r[1] ? Number(r[1]) : null;
    const type = String(r[2]).trim() as GrammarExerciseType;

    const tokens = r[4]
      ? String(r[4])
          .split("|")
          .map((t) => t.trim())
          .filter(Boolean)
      : undefined;

    const acceptedAnswers = r[6]
      ? String(r[6])
          .split("|")
          .map((a) => a.trim())
          .filter(Boolean)
      : undefined;

    return {
      lesson,
      grammarPointId: pointOrder
        ? (pointsMap.get(`${lesson}-${pointOrder}`) ?? null)
        : null,
      type,
      prompt: String(r[3]).trim(),
      tokens,
      answer: String(r[5]).trim(),
      acceptedAnswers,
      explanation: r[7] ? String(r[7]).trim() : null,
    };
  });

  await prisma.grammarExercise.createMany({ data: exercisesData });

  console.log(
    `Đã xóa ${deleted.count} câu cũ và nạp mới ${exercisesData.length} câu bài tập cho các bài: [${lessonsInFile.join(", ")}]`,
  );
}

main()
  .catch((e) => {
    console.error("Lỗi nạp dữ liệu:", e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
