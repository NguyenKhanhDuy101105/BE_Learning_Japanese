import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import type { CorsOptions } from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { swaggerSpec } from "./config/swagger";
import apiRouter from "./routes/index.router";

const app = express();
const PORT = env.PORT || 8080;

const rawOrigins = [
  ...(process.env.CORS_ORIGIN || "").split(","),
  ...(process.env.CORS_ORIGIN || "").split(","),
  ...(process.env.NODE_ENV !== "production" &&
  process.env.NODE_ENV !== "production"
    ? ["http://localhost:3000", "http://127.0.0.1:3000"]
    : []),
];

const allowedOrigins = new Set(
  rawOrigins.map((origin) => origin.trim()).filter(Boolean),
);

const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Cho phép request không có Origin (curl, Postman, healthcheck) hoặc nằm trong whitelist
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} không được phép bởi CORS`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(
  helmet({
    contentSecurityPolicy: false, // Tránh chặn giao diện Swagger UI
    crossOriginResourcePolicy: false,
  }),
);
app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));
app.use(express.json());

// Giao diện Swagger UI
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Các API chính
app.use("/api", apiRouter);

// Global error handler
app.use(
  (
    err: Error & { status?: number },
    _req: Request,
    res: Response,
    _next: NextFunction,
  ) => {
    console.error(err);
    const status = err.status || 500;
    res.status(status).json({
      message: err.message || "Lỗi hệ thống máy chủ.",
    });
  },
);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Swagger Docs available at http://localhost:${PORT}/api-docs`);
});
