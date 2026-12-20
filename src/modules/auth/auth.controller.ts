import type { Request, Response } from "express";
import { loginSchema, registerSchema } from "./auth.schema.js";
import { loginUser, registerUser } from "./auth.service.js";
import { prisma } from "../../config/database.js";

export async function registerController(req: Request, res: Response) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Dữ liệu không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const result = await registerUser(parsed.data);
  return res.status(201).json(result);
}

export async function loginController(req: Request, res: Response) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: "Dữ liệu không hợp lệ.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const result = await loginUser(parsed.data);
  return res.json(result);
}

export async function meController(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      status: true,
      preferredVoiceUri: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });
  return res.json({ user });
}
