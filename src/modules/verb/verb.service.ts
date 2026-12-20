import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

// Hàm chuyển phần đuôi tiếng Nhật của 1 thể sang dạng Hiragana tương ứng dựa trên reading của thể ~ます
function getHiraganaForForm(verb: any, formKey: string): string {
  const masuKanji = String(verb.masu || "");
  const masuReading = String(verb.reading || "");
  const targetKanji = String(verb[formKey] || "");

  if (!targetKanji || targetKanji === "—") return "";
  if (formKey === "masu") return masuReading;

  // Tìm phần gốc Kanji (cắt bỏ phần đuôi giống nhau từ cuối hoặc phần okurigana trước ます)
  const masuStemKanji = masuKanji.replace(/ます$/, "");
  const masuStemReading = masuReading.replace(/ます$/, "");

  // Trường hợp đơn giản: cắt bỏ phần kana cuối giống nhau (VD: 払う -> はらう, 答える -> こたえる)
  let prefixLen = 0;
  while (
    prefixLen < masuStemKanji.length &&
    prefixLen < targetKanji.length &&
    masuStemKanji[prefixLen] === targetKanji[prefixLen]
  ) {
    prefixLen++;
  }

  // Nếu có chung phần gốc Kanji ở đầu (VD: "答" hoặc "払")
  if (prefixLen > 0) {
    const suffixTarget = targetKanji.slice(prefixLen);
    // Tìm phần kana chung giữa stem và reading ở cuối để biết độ dài gốc Kanji đọc ra bao nhiêu âm
    let commonSuffixLen = 0;
    while (
      commonSuffixLen < masuStemKanji.length &&
      commonSuffixLen < masuStemReading.length &&
      masuStemKanji[masuStemKanji.length - 1 - commonSuffixLen] ===
        masuStemReading[masuStemReading.length - 1 - commonSuffixLen]
    ) {
      commonSuffixLen++;
    }
    const kanjiStemKanji = masuStemKanji.slice(
      0,
      masuStemKanji.length - commonSuffixLen,
    );
    const kanjiStemReading = masuStemReading.slice(
      0,
      masuStemReading.length - commonSuffixLen,
    );

    if (targetKanji.startsWith(kanjiStemKanji) && kanjiStemKanji.length > 0) {
      return kanjiStemReading + targetKanji.slice(kanjiStemKanji.length);
    }

    return masuStemReading + suffixTarget;
  }

  return targetKanji;
}

export const getPracticeVerbs = async (params: {
  sourceForm: string;
  targetForm: string;
  group?: string;
  level?: string;
  limit: number;
}) => {
  const where: any = {};
  if (params.group && params.group !== "all") {
    where.group = Number(params.group);
  }
  if (params.level && params.level !== "all") {
    where.level = params.level;
  }

  where[params.targetForm] = { not: "—" };

  const allVerbs = await prisma.verb.findMany({ where });
  const shuffled = allVerbs
    .sort(() => 0.5 - Math.random())
    .slice(0, params.limit);

  return shuffled.map((v: any) => {
    const rawTarget = String(v[params.targetForm] || "");
    const kanjiAnswers = rawTarget
      .replace(")", "")
      .split("(")
      .map((s) => s.trim())
      .filter(Boolean);

    // Sinh thêm đáp án bằng Hiragana cho mỗi đáp án Kanji
    const hiraganaAnswers = kanjiAnswers.map((ans) => {
      const tempVerb = { ...v, [params.targetForm]: ans };
      return getHiraganaForForm(tempVerb, params.targetForm);
    });

    // Gộp cả Kanji và Hiragana, loại bỏ trùng lặp
    const expectedAnswers = Array.from(
      new Set([...kanjiAnswers, ...hiraganaAnswers].filter(Boolean)),
    );

    const promptKanji = String(v[params.sourceForm] || "");
    const promptReading = getHiraganaForForm(v, params.sourceForm);

    return {
      id: v.id,
      level: v.level,
      lesson: v.lesson,
      group: v.group,
      meaning: v.meaning,
      particle: v.particle,
      prompt: promptKanji,
      promptReading,
      reading: v.reading,
      expectedAnswers,
    };
  });
};
