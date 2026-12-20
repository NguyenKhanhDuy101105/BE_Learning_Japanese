import { prisma } from "../../config/database.js";

export async function getAdminUsersOverview() {
  const [totalUsers, activeUsers, lockedUsers, adminUsers, users] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: "ACTIVE" } }),
      prisma.user.count({ where: { status: "LOCKED" } }),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          lessonProgress: {
            select: { level: true, progressPct: true },
          },
          _count: {
            select: { savedVocabularies: true },
          },
        },
      }),
    ]);

  const formattedUsers = users.map((u) => {
    const n5Sum = u.lessonProgress
      .filter((p) => p.level === "N5")
      .reduce((acc, p) => acc + Number(p.progressPct), 0);
    const n4Sum = u.lessonProgress
      .filter((p) => p.level === "N4")
      .reduce((acc, p) => acc + Number(p.progressPct), 0);

    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      status: u.status,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      n5Percent: Number((n5Sum / 25).toFixed(2)),
      n4Percent: Number((n4Sum / 25).toFixed(2)),
      savedVocabCount: u._count.savedVocabularies,
    };
  });

  return {
    summary: { totalUsers, activeUsers, lockedUsers, adminUsers },
    users: formattedUsers,
  };
}

export async function updateUserStatus(
  adminId: number,
  targetUserId: number,
  status: "ACTIVE" | "LOCKED",
) {
  if (adminId === targetUserId) {
    throw Object.assign(
      new Error("Không thể tự khóa tài khoản của chính mình."),
      {
        status: 400,
      },
    );
  }

  return prisma.user.update({
    where: { id: targetUserId },
    data: { status },
    select: { id: true, email: true, fullName: true, role: true, status: true },
  });
}
