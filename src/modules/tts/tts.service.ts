import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";

export type TtsVoicePreset =
  | "nanami"
  | "ayumi"
  | "haruka"
  | "sayaka"
  | "keita"
  | "ichiro"
  | "google"
  | "default";

export interface SynthesizeTtsInput {
  text: string;
  voice?: string;
  rate?: number;
}

export interface SynthesizeTtsResult {
  buffer: Buffer;
  contentType: string;
  cacheHit: boolean;
}

const CACHE_DIR = path.join(os.tmpdir(), "nihongo-tts-cache");
const MAX_TEXT_LENGTH = 300;
const CHUNK_MAX_LENGTH = 150;

function normalizeVoice(rawVoice?: string): TtsVoicePreset {
  const v = (rawVoice || "").toLowerCase();
  if (v.includes("nanami")) return "nanami";
  if (v.includes("ayumi")) return "ayumi";
  if (v.includes("haruka")) return "haruka";
  if (v.includes("sayaka")) return "sayaka";
  if (v.includes("keita")) return "keita";
  if (v.includes("ichiro")) return "ichiro";
  if (v.includes("google")) return "google";
  return "default";
}

function normalizeRate(rawRate?: number): number {
  if (typeof rawRate !== "number" || Number.isNaN(rawRate)) return 1;
  return Math.min(1.5, Math.max(0.5, Number(rawRate.toFixed(2))));
}

function splitJapaneseText(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= CHUNK_MAX_LENGTH) return [cleaned];

  const parts: string[] = [];
  const sentences = cleaned.split(/(?<=[。！？.!?\n])/);
  let current = "";

  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;

    if ((current + " " + trimmed).trim().length <= CHUNK_MAX_LENGTH) {
      current = current ? `${current} ${trimmed}` : trimmed;
    } else {
      if (current) parts.push(current);
      if (trimmed.length <= CHUNK_MAX_LENGTH) {
        current = trimmed;
      } else {
        for (let i = 0; i < trimmed.length; i += CHUNK_MAX_LENGTH) {
          parts.push(trimmed.slice(i, i + CHUNK_MAX_LENGTH));
        }
        current = "";
      }
    }
  }

  if (current) parts.push(current);
  return parts;
}

async function fetchGoogleTranslateTtsChunk(
  chunk: string,
  ttsspd: number,
): Promise<Buffer> {
  const params = new URLSearchParams({
    ie: "UTF-8",
    client: "tw-ob",
    tl: "ja",
    q: chunk,
    ttsspd: String(ttsspd),
  });

  const url = `https://translate.google.com/translate_tts?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
        Referer: "https://translate.google.com/",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const err = new Error(
        `Không thể tạo audio TTS (HTTP ${response.status}).`,
      ) as Error & { status?: number };
      err.status = 502;
      throw err;
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length < 200) {
      const err = new Error("Dữ liệu audio TTS trả về rỗng.") as Error & {
        status?: number;
      };
      err.status = 502;
      throw err;
    }

    return buffer;
  } finally {
    clearTimeout(timeout);
  }
}

export async function synthesizeJapaneseAudio(
  input: SynthesizeTtsInput,
): Promise<SynthesizeTtsResult> {
  const text = input.text.replace(/\s+/g, " ").trim();
  if (!text) {
    const err = new Error(
      "Thiếu nội dung văn bản tiếng Nhật cần đọc.",
    ) as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    const err = new Error(
      `Văn bản vượt quá giới hạn ${MAX_TEXT_LENGTH} ký tự.`,
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const voice = normalizeVoice(input.voice);
  const rate = normalizeRate(input.rate);
  // Tốc độ gần đúng cho endpoint TTS (0.24 - 1.0)
  const ttsspd = rate < 0.85 ? 0.55 : rate > 1.15 ? 0.95 : 0.8;

  const cacheKey = crypto
    .createHash("sha256")
    .update(`v1|ja|${voice}|${rate}|${text}`)
    .digest("hex");
  const cacheFilePath = path.join(CACHE_DIR, `${cacheKey}.mp3`);

  try {
    const cachedBuffer = await fs.readFile(cacheFilePath);
    return {
      buffer: cachedBuffer,
      contentType: "audio/mpeg",
      cacheHit: true,
    };
  } catch {
    // Cache miss -> sinh mới
  }

  const chunks = splitJapaneseText(text);
  const buffers = await Promise.all(
    chunks.map((chunk) => fetchGoogleTranslateTtsChunk(chunk, ttsspd)),
  );
  const mergedBuffer = Buffer.concat(buffers);

  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(cacheFilePath, mergedBuffer).catch(() => {});

  return {
    buffer: mergedBuffer,
    contentType: "audio/mpeg",
    cacheHit: false,
  };
}
