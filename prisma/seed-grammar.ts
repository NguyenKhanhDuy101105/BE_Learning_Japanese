import { PrismaClient, GrammarExerciseType } from "@prisma/client";
import * as XLSX from "xlsx";
import path from "path";

const prisma = new PrismaClient();

function parsePairs(raw: unknown) {
  if (!raw) return [];
  return String(raw)
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const parts = item.split("|").map((p) => p.trim());
      return parts;
    });
}

async function main() {
  const filePath = path.join(
    __dirname,
    "Minna_No_Nihongo_Ngu_Phap_Bai_1_50.xlsx",
  );
  const workbook = XLSX.readFile(filePath);

  const theorySheet = workbook.Sheets["LyThuyet"];
  const exerciseSheet = workbook.Sheets["BaiTap"];

  if (!theorySheet || !exerciseSheet) {
    throw new Error("File Excel cần có đủ 2 sheet: 'LyThuyet' và 'BaiTap'");
  }

  const theoryRows: any[][] = XLSX.utils.sheet_to_json(theorySheet, {
    header: 1,
  });
  const exerciseRows: any[][] = XLSX.utils.sheet_to_json(exerciseSheet, {
    header: 1,
  });

  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0;");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE `GrammarExercise`;");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE `GrammarPoint`;");
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1;");

  const createdPointsMap = new Map<string, number>();

  for (const r of theoryRows.slice(1)) {
    if (!r[0] || !r[2]) continue;
    const lesson = Number(r[0]);
    const order = Number(r[1] || 1);
    const level = lesson <= 25 ? "N5" : "N4";

    const breakdown = parsePairs(r[6]).map(
      ([col1 = "", col2 = "", col3 = ""]) => ({
        col1,
        col2,
        col3,
      }),
    );

    const dialogues = parsePairs(r[7]).map(([jp = "", vi = ""]) => ({
      jp,
      vi,
    }));

    const examples = parsePairs(r[9]).map(([jp = "", vi = ""]) => ({
      jp,
      vi,
    }));

    const point = await prisma.grammarPoint.create({
      data: {
        lesson,
        level,
        order,
        pattern: String(r[2]).trim(),
        meaning: String(r[3] ?? "").trim(),
        formula: r[4] ? String(r[4]).trim() : null,
        explanation: r[5] ? String(r[5]).trim() : null,
        breakdown: breakdown.length > 0 ? breakdown : undefined,
        dialogues: dialogues.length > 0 ? dialogues : undefined,
        note: r[8] ? String(r[8]).trim() : null,
        examples,
      },
    });

    createdPointsMap.set(`${lesson}-${order}`, point.id);
  }

  const exercisesData = exerciseRows
    .slice(1)
    .filter((r) => r[0] && r[2] && r[3] && r[5])
    .map((r) => {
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
          ? (createdPointsMap.get(`${lesson}-${pointOrder}`) ?? null)
          : null,
        type,
        prompt: String(r[3]).trim(),
        tokens,
        answer: String(r[5]).trim(),
        acceptedAnswers,
        explanation: r[7] ? String(r[7]).trim() : null,
      };
    });

  if (exercisesData.length > 0) {
    await prisma.grammarExercise.createMany({ data: exercisesData });
  }

  console.log(
    `Đã nạp ${createdPointsMap.size} mẫu ngữ pháp và ${exercisesData.length} bài tập!`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
