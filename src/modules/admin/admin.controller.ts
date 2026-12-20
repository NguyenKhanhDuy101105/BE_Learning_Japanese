import type { Request, Response } from "express";
import { z } from "zod";
import { getAdminUsersOverview, updateUserStatus } from "./admin.service.js";

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "LOCKED"]),
});

export async function listUsersAdminController(_req: Request, res: Response) {
  const data = await getAdminUsersOverview();
  return res.json(data);
}

export async function patchUserStatusController(req: Request, res: Response) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ message: "Trạng thái phải là ACTIVE hoặc LOCKED." });
  }

  const updated = await updateUserStatus(
    req.user!.id,
    targetId,
    parsed.data.status,
  );
  return res.json({ user: updated });
}
