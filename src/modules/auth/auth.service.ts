import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";

function signAccessToken(user: { id: number; role: Role }) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
}) {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    throw Object.assign(new Error("Email đã được đăng ký."), { status: 409 });
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  // Luôn tạo mặc định role = USER để tránh tự nâng quyền
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      role: "USER",
      status: "ACTIVE",
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      status: true,
      preferredVoiceUri: true,
      createdAt: true,
    },
  });

  return {
    message: "Đăng ký tài khoản thành công. Vui lòng đăng nhập.",
    user,
  };
}

export async function loginUser(input: { email: string; password: string }) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw Object.assign(new Error("Sai email hoặc mật khẩu."), { status: 401 });
  }
  if (user.status === "LOCKED") {
    throw Object.assign(new Error("Tài khoản của bạn đã bị khóa."), {
      status: 403,
    });
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw Object.assign(new Error("Sai email hoặc mật khẩu."), { status: 401 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signAccessToken(user);
  const { passwordHash: _, ...safeUser } = user;
  return { token, user: safeUser };
}
