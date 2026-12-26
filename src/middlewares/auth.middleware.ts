import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface JwtPayloadCustom {
  sub: number;
  role: Role;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ message: "Thiếu token đăng nhập." });
    }

    const decoded = jwt.verify(
      token,
      env.JWT_SECRET,
    ) as unknown as JwtPayloadCustom;

    // Query lại DB để việc khóa tài khoản có hiệu lực ngay lập tức
    const user = await prisma.user.findUnique({
      where: { id: Number(decoded.sub) },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
      },
    });

    if (!user) {
      return res.status(401).json({ message: "Tài khoản không tồn tại." });
    }
    if (user.status === "LOCKED") {
      return res.status(403).json({ message: "Tài khoản đã bị khóa." });
    }

    (req as AuthRequest).user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
    return next();
  } catch {
    return res
      .status(401)
      .json({ message: "Token không hợp lệ hoặc đã hết hạn." });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthRequest;
    if (!authReq.user || !roles.includes(authReq.user.role)) {
      return res.status(403).json({ message: "Bạn không có quyền truy cập." });
    }
    return next();
  };
}
