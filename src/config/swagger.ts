import swaggerJsdoc from "swagger-jsdoc";
import { env } from "./env";

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Nihongo API Documentation",
      version: "1.0.0",
      description: "Tài liệu API cho hệ thống học tiếng Nhật Minna no Nihongo",
    },
    servers: [
      {
        url: `http://localhost:${env.PORT || 8080}/api`,
        description: "Local Development Server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  // Quét comment JSDoc trong các file routes
  apis: ["./src/routes/*.ts", "./src/modules/**/*.route*.ts"],
};

export const swaggerSpec = swaggerJsdoc(options);
