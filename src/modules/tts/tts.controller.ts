import type { NextFunction, Request, Response } from "express";
import { synthesizeJapaneseAudio } from "./tts.service";

function parseRate(raw: unknown): number | undefined {
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function handleGetTts(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const text = typeof req.query.text === "string" ? req.query.text : "";
    const voice = typeof req.query.voice === "string" ? req.query.voice : "";
    const rate = parseRate(req.query.rate);

    const result = await synthesizeJapaneseAudio({ text, voice, rate });

    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Content-Length", String(result.buffer.length));
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.setHeader("X-TTS-Cache", result.cacheHit ? "HIT" : "MISS");
    res.status(200).send(result.buffer);
  } catch (err) {
    next(err);
  }
}

export async function handlePostTts(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const body = (req.body || {}) as {
      text?: unknown;
      voice?: unknown;
      rate?: unknown;
    };
    const text = typeof body.text === "string" ? body.text : "";
    const voice = typeof body.voice === "string" ? body.voice : "";
    const rate = parseRate(body.rate);

    const result = await synthesizeJapaneseAudio({ text, voice, rate });

    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Content-Length", String(result.buffer.length));
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.setHeader("X-TTS-Cache", result.cacheHit ? "HIT" : "MISS");
    res.status(200).send(result.buffer);
  } catch (err) {
    next(err);
  }
}
