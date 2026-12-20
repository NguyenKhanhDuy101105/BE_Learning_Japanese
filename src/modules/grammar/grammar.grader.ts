import { GoogleGenAI, Type } from "@google/genai";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function normalizeSentence(str: string): string {
  return str
    .toLowerCase()
    .replace(/[\s 。．.？?！!、,「」『』（）()]/g, "")
    .trim();
}

// Cache danh sách cặp Kanji (word) -> Hiragana (reading) từ bảng Vocabulary
let cachedKanjiReadings: { kanji: string; reading: string }[] | null = null;

async function getKanjiReadingDictionary() {
  if (cachedKanjiReadings) return cachedKanjiReadings;

  const vocabs = await prisma.vocabulary.findMany({
    select: {
      word: true,
      reading: true,
    },
  });

  const pairs: { kanji: string; reading: string }[] = [];
  for (const v of vocabs) {
    const k = v.word.trim();
    const h = v.reading.trim();
    if (k && h && k !== h && /[\u4e00-\u9faf]/.test(k)) {
      pairs.push({ kanji: k, reading: h });
    }
  }

  // Sắp xếp từ dài nhất trước (VD: 銀行員 trước 銀行) để tránh thay thế nhầm từng chữ lẻ
  pairs.sort((a, b) => b.kanji.length - a.kanji.length);
  cachedKanjiReadings = pairs;
  return pairs;
}

async function toPureHiraganaNormalized(str: string): Promise<string> {
  let text = normalizeSentence(str);
  if (!/[\u4e00-\u9faf]/.test(text)) {
    return text;
  }

  const dict = await getKanjiReadingDictionary();
  for (const item of dict) {
    if (text.includes(item.kanji)) {
      text = text.split(item.kanji).join(item.reading);
    }
  }
  return text;
}

export interface GradeInput {
  type: "CUE_WRITING" | "REORDER" | "TRANSLATE_VI_JP" | "TRANSLATE_JP_VI";
  prompt: string;
  userAnswer: string;
  sampleAnswer: string;
  acceptedAnswers?: string[];
  grammarPattern?: string;
}

export async function gradeGrammarExercise(input: GradeInput) {
  const userNorm = normalizeSentence(input.userAnswer);
  if (!userNorm) {
    return {
      isCorrect: false,
      score: 0,
      feedback: "Bạn chưa nhập câu trả lời.",
      suggestedAnswer: input.sampleAnswer,
    };
  }

  const allValid = [input.sampleAnswer, ...(input.acceptedAnswers || [])];

  // Lớp 1: So khớp trực tiếp
  const exactMatched = allValid.some(
    (ans) => normalizeSentence(ans) === userNorm,
  );
  if (exactMatched) {
    return {
      isCorrect: true,
      score: 100,
      feedback: "Chính xác! Câu trả lời chuẩn ngữ pháp và tự nhiên.",
      suggestedAnswer: input.sampleAnswer,
    };
  }

  // Lớp 1.5: Quy đổi Kanji <-> Hiragana để chấp nhận cả 2 cách viết (VD: 銀行員 == ぎんこういん)
  if (input.type !== "TRANSLATE_JP_VI") {
    const userHira = await toPureHiraganaNormalized(input.userAnswer);
    for (const ans of allValid) {
      const validHira = await toPureHiraganaNormalized(ans);
      if (userHira === validHira) {
        return {
          isCorrect: true,
          score: 100,
          feedback:
            "Chính xác! Hệ thống ghi nhận đúng cách đọc Hiragana và cấu trúc ngữ pháp.",
          suggestedAnswer: input.sampleAnswer,
        };
      }
    }
  }

  // Dạng Sắp xếp câu chỉ có 1 trật tự duy nhất
  if (input.type === "REORDER") {
    return {
      isCorrect: false,
      score: 0,
      feedback:
        "Thứ tự các mảnh từ chưa đúng. Hãy kiểm tra lại vị trí trợ từ và động từ/tính từ cuối câu nhé!",
      suggestedAnswer: input.sampleAnswer,
    };
  }

  // Lớp 2: Gọi Gemini AI chấm linh hoạt ngữ nghĩa & giải thích lỗi sai (có fallback an toàn)
  const ai = getGeminiClient();
  if (!ai) {
    return {
      isCorrect: false,
      score: 0,
      feedback:
        "Câu trả lời chưa khớp với đáp án chuẩn (lưu ý kiểm tra lại trợ từ, thể lịch sự/trang trọng hoặc chính tả). Hãy đối chiếu với đáp án mẫu bên dưới.",
      suggestedAnswer: input.sampleAnswer,
    };
  }

  const systemPrompt = `Bạn là giáo viên tiếng Nhật Minna no Nihongo tận tâm. Hãy chấm bài tập của học viên:
- Chấp nhận hoàn toàn cả cách viết Kanji lẫn Hiragana (ví dụ: 銀行員 và ぎんこういん đều đúng 100 điểm) nếu đọc đúng và đúng ngữ pháp.
- Với dịch Việt -> Nhật hoặc viết câu gợi ý: chấp nhận các cách diễn đạt tự nhiên có cùng ý nghĩa và đúng trọng tâm ngữ pháp (${input.grammarPattern || "sơ cấp"}). Lưu ý phân biệt sắc thái đề bài yêu cầu (ví dụ phủ định trang trọng ではありません vs じゃありません).
- Với dịch Nhật -> Việt: chấp nhận các từ đồng nghĩa tiếng Việt miễn truyền tải đúng sắc thái (khẳng định, phủ định, nghi vấn, lịch sự).
- Nếu sai, chỉ rõ lỗi cụ thể (sai trợ từ nào, sai chia thể ở đâu, hay thiếu từ) ngắn gọn, dễ hiểu bằng tiếng Việt.`;

  const userPrompt = `Dạng bài: ${input.type}
Đề bài: ${input.prompt}
Đáp án mẫu: ${input.sampleAnswer}
Câu trả lời của học viên: ${input.userAnswer}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isCorrect: { type: Type.BOOLEAN },
            score: { type: Type.INTEGER },
            feedback: { type: Type.STRING },
            suggestedAnswer: { type: Type.STRING },
          },
          required: ["isCorrect", "score", "feedback", "suggestedAnswer"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    return {
      isCorrect: Boolean(parsed.isCorrect),
      score: Number(parsed.score ?? (parsed.isCorrect ? 100 : 0)),
      feedback: String(parsed.feedback || ""),
      suggestedAnswer: String(parsed.suggestedAnswer || input.sampleAnswer),
    };
  } catch (error) {
    console.error("[grammar.grader] Gemini API fallback:", error);
    return {
      isCorrect: false,
      score: 0,
      feedback:
        "Câu trả lời chưa khớp hoàn toàn với đáp án chuẩn (kiểm tra lại thể câu trang trọng, trợ từ hoặc chính tả). Hãy xem đáp án mẫu bên dưới.",
      suggestedAnswer: input.sampleAnswer,
    };
  }
}
