import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { swaggerSpec } from "./config/swagger";
import apiRouter from "./routes/index.router";

const app = express();
const PORT = env.PORT || 8080;

app.use(
  helmet({
    contentSecurityPolicy: false, // Tránh chặn giao diện Swagger UI
  }),
);
app.use(
  cors({
    origin: env.FRONTEND_URL.split(",").map((origin) => origin.trim()),
    credentials: true,
  }),
);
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
