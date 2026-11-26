import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { formatFaceDistance } from "@/lib/attendance-face";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("attendance-delete", auth.user.id, getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;
  if (!id) return jsonError("Data absensi tidak ditemukan.", 404);

  try {
    const attendance = await prisma.attendanceLog.findFirst({
      where: {
        id,
        outletId: auth.user.outletId,
        deletedAt: null
      },
      select: {
        id: true,
        staffId: true,
        userId: true,
        type: true,
        source: true,
        status: true,
        photoPath: true,
        faceDistance: true,
        faceVerified: true,
        messageTimestamp: true,
        recordedAt: true,
        staff: {
          select: {
            role: true
          }
        },
        user: {
          select: {
            name: true,
            email: true
          }
        }
      }
    });

    if (!attendance) return jsonError("Data absensi tidak ditemukan.", 404);

    const deletedAt = new Date();
    const result = await prisma.attendanceLog.updateMany({
      where: {
        id: attendance.id,
        outletId: auth.user.outletId,
        deletedAt: null
      },
      data: {
        deletedAt,
        deletedById: auth.user.id
      }
    });

    if (result.count === 0) return jsonError("Data absensi tidak ditemukan.", 404);

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "ATTENDANCE_DELETED",
      entityType: "AttendanceLog",
      entityId: attendance.id,
      metadata: {
        attendanceId: attendance.id,
        targetUserId: attendance.userId,
        staffId: attendance.staffId,
        deletedByUserId: auth.user.id,
        deletedAt: deletedAt.toISOString(),
        type: attendance.type,
        source: attendance.source,
        status: attendance.status,
        messageTimestamp: attendance.messageTimestamp.toISOString(),
        recordedAt: attendance.recordedAt.toISOString(),
        staffName: attendance.user?.name ?? "Staff nonaktif",
        staffEmail: attendance.user?.email ?? null,
        staffRole: attendance.staff?.role ?? null,
        faceVerified: attendance.faceVerified,
        faceDistance: formatFaceDistance(attendance.faceDistance),
        hasPhoto: Boolean(attendance.photoPath)
      }
    });

    return apiSuccess({
      message: "Data absensi berhasil dihapus.",
      attendanceId: attendance.id
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menghapus data absensi.", 500);
  }
}
