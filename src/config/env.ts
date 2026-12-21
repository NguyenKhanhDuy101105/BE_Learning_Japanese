import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string().min(1, "Thiếu DATABASE_URL"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET phải từ 16 ký tự trở lên"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  GEMINI_API_KEY: z.string().optional(),
  FRONTEND_URL: z
    .string()
    .default("https://fe-learning-japanese-6orc-2xhz4dcaj.vercel.app"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Lỗi cấu hình .env:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
