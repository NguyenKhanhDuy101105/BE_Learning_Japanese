import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";
import path from "path";

const prisma = new PrismaClient();

function parseGroup(groupVal: unknown): number {
  const str = String(groupVal ?? "").trim();
  if (str.includes("1")) return 1;
  if (str.includes("2")) return 2;
  return 3;
}

function readVerbsFromExcel(fileName: string, targetSheetName?: string) {
  const filePath = path.join(__dirname, fileName);
  const workbook = XLSX.readFile(filePath);
  const sheetName = targetSheetName ?? workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  if (!sheet) {
    throw new Error(
      `Không tìm thấy sheet "${sheetName}" trong file ${fileName}`,
    );
  }

  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

  return rows
    .slice(1) // Bỏ qua dòng tiêu đề
    .filter((r) => r[1] && r[4]) // Phải có Cấp độ (r[1]) và Thể ~ます (r[4])
    .map((r) => ({
      level: String(r[1] ?? "").trim(),
      lesson: String(r[2] ?? "").trim(),
      group: parseGroup(r[3]),
      masu: String(r[4] ?? "").trim(),
      reading: String(r[5] ?? "").trim(),
      dictionary: String(r[6] ?? "").trim(),
      nai: String(r[7] ?? "").trim(),
      te: String(r[8] ?? "").trim(),
      ta: String(r[9] ?? "").trim(),
      potential: String(r[10] ?? "").trim(),
      volitional: String(r[11] ?? "").trim(),
      imperative: String(r[12] ?? "").trim(),
      prohibitive: String(r[13] ?? "").trim(),
      conditional: String(r[14] ?? "").trim(),
      passive: String(r[15] ?? "").trim(),
      causative: String(r[16] ?? "").trim(),
      causativePassive: String(r[17] ?? "").trim(),
      meaning: String(r[18] ?? "").trim(),
      particle: String(r[19] ?? "").trim(),
    }));
}

async function main() {
  // Đọc N5 + N4 từ verbs.xlsx (Sheet1)
  const n5n4Verbs = readVerbsFromExcel("verbs.xlsx", "Sheet1");
  // Đọc N3 + N2 + N1 từ verbs_n3_n2_n1.xlsx (sheet Tat_Ca)
  const n3n2n1Verbs = readVerbsFromExcel("verbs_n3_n2_n1.xlsx", "Tat_Ca");

  const allVerbs = [...n5n4Verbs, ...n3n2n1Verbs];

  await prisma.verb.deleteMany(); // Xóa dữ liệu cũ tránh trùng lặp
  await prisma.verb.createMany({ data: allVerbs });

  console.log(`N5-N4: ${n5n4Verbs.length} động từ`);
  console.log(`N3-N2-N1: ${n3n2n1Verbs.length} động từ`);
  console.log(`Đã nạp tổng cộng ${allVerbs.length} động từ (N5 → N1)!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
