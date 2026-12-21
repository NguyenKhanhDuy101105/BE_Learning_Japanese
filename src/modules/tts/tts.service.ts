import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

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
  engineUsed: "edge" | "google-fallback";
}

interface EdgeVoiceProfile {
  engine: "edge" | "google";
  edgeVoice: string;
  pitch: string;
  rateOffset: number;
  googleSpeedBias: number;
}

const VOICE_PROFILES: Record<TtsVoicePreset, EdgeVoiceProfile> = {
  nanami: {
    engine: "edge",
    edgeVoice: "ja-JP-NanamiNeural",
    pitch: "+2Hz",
    rateOffset: 0,
    googleSpeedBias: 0,
  },
  ayumi: {
    engine: "edge",
    edgeVoice: "ja-JP-AoiNeural",
    pitch: "-2Hz",
    rateOffset: -0.06,
    googleSpeedBias: -0.1,
  },
  haruka: {
    engine: "edge",
    edgeVoice: "ja-JP-MayuNeural",
    pitch: "+0Hz",
    rateOffset: -0.02,
    googleSpeedBias: -0.05,
  },
  sayaka: {
    engine: "edge",
    edgeVoice: "ja-JP-ShioriNeural",
    pitch: "+8Hz",
    rateOffset: 0.05,
    googleSpeedBias: 0.1,
  },
  keita: {
    engine: "edge",
    edgeVoice: "ja-JP-KeitaNeural",
    pitch: "-4Hz",
    rateOffset: 0,
    googleSpeedBias: -0.08,
  },
  ichiro: {
    engine: "edge",
    edgeVoice: "ja-JP-DaichiNeural",
    pitch: "-10Hz",
    rateOffset: -0.04,
    googleSpeedBias: -0.12,
  },
  google: {
    engine: "google",
    edgeVoice: "ja-JP-NaokiNeural",
    pitch: "+0Hz",
    rateOffset: 0,
    googleSpeedBias: 0,
  },
  default: {
    engine: "edge",
    edgeVoice: "ja-JP-NanamiNeural",
    pitch: "+0Hz",
    rateOffset: 0,
    googleSpeedBias: 0,
  },
};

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

function toEdgeRatePercent(rate: number): string {
  const clamped = Math.min(1.6, Math.max(0.5, rate));
  const deltaPercent = Math.round((clamped - 1) * 100);
  return deltaPercent >= 0 ? `+${deltaPercent}%` : `${deltaPercent}%`;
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

async function synthesizeWithEdgeTts(
  text: string,
  profile: EdgeVoiceProfile,
  userRate: number,
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(
    profile.edgeVoice,
    OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
  );

  const effectiveRate = toEdgeRatePercent(userRate + profile.rateOffset);
  const { audioStream } = tts.toStream(text, {
    rate: effectiveRate,
    pitch: profile.pitch,
  });

  return await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      reject(new Error("Edge TTS timeout"));
    }, 10000);

    audioStream.on("data", (chunk: Buffer | Uint8Array) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    audioStream.on("end", () => {
      clearTimeout(timer);
      const buffer = Buffer.concat(chunks);
      if (buffer.length < 200) {
        reject(new Error("Edge TTS trả về dữ liệu rỗng"));
        return;
      }
      resolve(buffer);
    });

    audioStream.on("error", (err: Error) => {
      clearTimeout(timer);
      reject(err);
    });
  });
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

async function synthesizeWithGoogleFallback(
  text: string,
  rate: number,
  speedBias = 0,
): Promise<Buffer> {
  const effectiveRate = Math.min(1.5, Math.max(0.5, rate + speedBias));
  const ttsspd =
    effectiveRate < 0.85 ? 0.55 : effectiveRate > 1.15 ? 0.95 : 0.8;
  const chunks = splitJapaneseText(text);
  const buffers = await Promise.all(
    chunks.map((chunk) => fetchGoogleTranslateTtsChunk(chunk, ttsspd)),
  );
  return Buffer.concat(buffers);
}

export async function synthesizeJapaneseAudio(
  input: SynthesizeTtsInput,
): Promise<SynthesizeTtsResult> {
  const text = input.text.replace(/\s+/g, " ").trim();
  if (!text) {
    const err = new Error(
      "Thiếu nội dung văn bản tiếng Nhật cần đọc.",
    ) as Error & { status?: number };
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
  const profile = VOICE_PROFILES[voice];

  const cacheKey = crypto
    .createHash("sha256")
    .update(
      `v3|${profile.engine}|${profile.edgeVoice}|${profile.pitch}|${voice}|${rate}|${text}`,
    )
    .digest("hex");
  const cacheFilePath = path.join(CACHE_DIR, `${cacheKey}.mp3`);

  try {
    const cachedBuffer = await fs.readFile(cacheFilePath);
    return {
      buffer: cachedBuffer,
      contentType: "audio/mpeg",
      cacheHit: true,
      engineUsed: profile.engine === "google" ? "google-fallback" : "edge",
    };
  } catch {
    // Cache miss -> sinh mới
  }

  if (profile.engine === "google") {
    const mergedBuffer = await synthesizeWithGoogleFallback(
      text,
      rate,
      profile.googleSpeedBias,
    );
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(cacheFilePath, mergedBuffer).catch(() => {});
    return {
      buffer: mergedBuffer,
      contentType: "audio/mpeg",
      cacheHit: false,
      engineUsed: "google-fallback",
    };
  }

  try {
    const mergedBuffer = await synthesizeWithEdgeTts(text, profile, rate);
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(cacheFilePath, mergedBuffer).catch(() => {});
    return {
      buffer: mergedBuffer,
      contentType: "audio/mpeg",
      cacheHit: false,
      engineUsed: "edge",
    };
  } catch (err) {
    console.warn(`[TTS] Edge TTS failed for voice=${voice}:`, err);
    // Không ghi đè file cache v3 của edge bằng audio fallback
    const fallbackBuffer = await synthesizeWithGoogleFallback(
      text,
      rate,
      profile.googleSpeedBias,
    );
    return {
      buffer: fallbackBuffer,
      contentType: "audio/mpeg",
      cacheHit: false,
      engineUsed: "google-fallback",
    };
  }
}
