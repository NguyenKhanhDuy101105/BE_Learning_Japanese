import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";
import path from "path";

const prisma = new PrismaClient();

function readAllVocab(fileName: string) {
  const filePath = path.join(__dirname, fileName);
  const workbook = XLSX.readFile(filePath);

  const targetSheetName =
    workbook.SheetNames.find((name) => name.includes("50")) ??
    workbook.SheetNames[1] ??
    workbook.SheetNames[0];

  const sheet = workbook.Sheets[targetSheetName];
  if (!sheet) {
    throw new Error(`Không tìm thấy sheet dữ liệu trong ${fileName}`);
  }

  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

  return rows
    .slice(1)
    .filter((r) => r[2] && r[4] && r[8])
    .map((r) => {
      const rawLevel = String(r[1] ?? "");
      const level = rawLevel.includes("N4") ? "N4" : "N5";

      return {
        level,
        lesson: Number(r[2]),
        topic: String(r[3] ?? "").trim(),
        word: String(r[4] ?? "").trim(),
        reading: String(r[5] ?? r[4] ?? "").trim(),
        hanViet: r[6] ? String(r[6]).trim() : null,
        partOfSpeech: r[7] ? String(r[7]).trim() : null,
        meaning: String(r[8] ?? "").trim(),
        exampleJp: r[9] ? String(r[9]).trim() : null,
        exampleReading: r[10] ? String(r[10]).trim() : null,
        exampleMeaning: r[11] ? String(r[11]).trim() : null,
      };
    });
}

async function main() {
  const allVocab = readAllVocab(
    "Tu_Vung_Minna_No_Nihongo_Bai_1_Den_Bai_50.xlsx",
  );

  const n5Count = allVocab.filter((v) => v.level === "N5").length;
  const n4Count = allVocab.filter((v) => v.level === "N4").length;

  await prisma.$executeRawUnsafe("TRUNCATE TABLE `Vocabulary`;");
  await prisma.vocabulary.createMany({ data: allVocab });

  console.log(`N5 (Bài 1–25): ${n5Count} từ`);
  console.log(`N4 (Bài 26–50): ${n4Count} từ`);
  console.log(`Đã nạp tổng cộng ${allVocab.length} từ vựng Minna!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
