import { AttendanceType, AttendanceVerificationStatus, Role } from "@prisma/client";
import { z } from "zod";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { truncateAuditText, writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const verifyAttendanceSchema = z.object({
  part: z.enum(["clockIn", "clockOut"]),
  status: z.enum(["APPROVED", "REJECTED"]),
  reason: z
    .preprocess((value) => (typeof value === "string" ? value.trim() : ""), z.string().max(180))
    .optional()
});

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("attendance-verify", auth.user.id, getClientIp(request)),
    limit: 40,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;
  if (!id) return jsonError("Data absensi tidak ditemukan.", 404);

  const parsed = await validateJsonBody(request, verifyAttendanceSchema);
  if (!parsed.ok) return parsed.response;

  const expectedType = parsed.data.part === "clockIn" ? AttendanceType.CHECK_IN : AttendanceType.CHECK_OUT;
  const nextStatus =
    parsed.data.status === "APPROVED" ? AttendanceVerificationStatus.APPROVED : AttendanceVerificationStatus.REJECTED;
  const reason = parsed.data.reason?.trim() ?? "";

  if (nextStatus === AttendanceVerificationStatus.REJECTED && !reason) {
    return jsonError("Alasan penolakan wajib diisi.", 400);
  }

  try {
    const attendance = await prisma.attendanceLog.findFirst({
      where: {
        id,
        outletId: auth.user.outletId,
        deletedAt: null
      },
      select: {
        id: true,
        outletId: true,
        staffId: true,
        userId: true,
        type: true,
        verificationStatus: true,
        messageTimestamp: true
      }
    });

    if (!attendance) return jsonError("Data absensi tidak ditemukan.", 404);
    if (attendance.type !== expectedType) return jsonError("Jenis absensi tidak sesuai.", 400);

    const verifiedAt = new Date();
    const updated = await prisma.attendanceLog.update({
      where: { id: attendance.id },
      data: {
        verificationStatus: nextStatus,
        verifiedAt,
        verifiedById: auth.user.id,
        rejectReason: nextStatus === AttendanceVerificationStatus.REJECTED ? reason : null
      }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: nextStatus === AttendanceVerificationStatus.APPROVED ? "ATTENDANCE_APPROVED" : "ATTENDANCE_REJECTED",
      entityType: "AttendanceLog",
      entityId: attendance.id,
      metadata: {
        attendanceId: attendance.id,
        staffId: attendance.staffId,
        targetUserId: attendance.userId,
        type: attendance.type,
        previousVerificationStatus: attendance.verificationStatus,
        nextVerificationStatus: nextStatus,
        verifiedAt: verifiedAt.toISOString(),
        ...(nextStatus === AttendanceVerificationStatus.REJECTED ? { reason: truncateAuditText(reason, 180) } : {})
      }
    });

    return apiSuccess({
      message: nextStatus === AttendanceVerificationStatus.APPROVED ? "Absensi disetujui." : "Absensi ditolak.",
      attendance: {
        id: updated.id,
        verificationStatus: updated.verificationStatus,
        verifiedAt: updated.verifiedAt?.toISOString() ?? null,
        rejectReason: updated.rejectReason
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menyimpan verifikasi absensi.", 500);
  }
}
