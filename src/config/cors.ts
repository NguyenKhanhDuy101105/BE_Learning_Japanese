import type { CorsOptions } from "cors";

function parseOriginList(raw?: string): string[] {
  return (raw || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createCorsOptions(): CorsOptions {
  const isProduction = process.env.NODE_ENV === "production";

  const rawOrigins = [
    ...parseOriginList(process.env.FRONTEND_URL),
    ...parseOriginList(process.env.CORS_ORIGIN),
    ...(!isProduction
      ? ["http://localhost:3000", "http://127.0.0.1:3000"]
      : []),
  ];

  const allowedOrigins = new Set(rawOrigins);

  return {
    origin: (origin, callback) => {
      // Cho phép request server-to-server, curl, Postman hoặc healthcheck không có Origin
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      // Trả false để trình duyệt chặn CORS chuẩn, tránh ném Error làm OPTIONS dính 500
      callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  };
}
