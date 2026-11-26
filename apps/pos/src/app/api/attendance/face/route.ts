import { randomUUID } from "crypto";
import { AttendanceSource, AttendanceStatus, AttendanceType, Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, parseJsonBodySafe } from "@/lib/api-utils";
import {
  FACE_MATCH_THRESHOLD,
  faceMessages,
  formatFaceDistance,
  getLocalDayRange,
  normalizeTimezone,
  saveFaceAttendancePhoto,
  validateFaceCapture,
  verifyFaceDescriptor
} from "@/lib/attendance-face";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER, Role.KITCHEN, Role.STAFF]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("attendance-face", auth.user.id, getClientIp(request)),
    limit: 12,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const body = await parseJsonBodySafe(request);
  const type = parseAttendanceType(body.type ?? body.action);
  if (!type) return jsonError("Command absensi tidak valid.", 400);

  const capture = validateFaceCapture({
    descriptor: body.faceDescriptor ?? body.descriptor,
    faceCount: body.faceCount ?? body.detectedFaceCount
  });
  if (!capture.ok) return jsonError(capture.message, 400);

  const messageTimestamp = parseTimestamp(body.timestamp);

  try {
    const staff = await prisma.outletMember.findFirst({
      where: {
        outletId: auth.user.outletId,
        userId: auth.user.id,
        isActive: true,
        role: { not: Role.MEMBER },
        user: { isActive: true }
      },
      include: {
        outlet: {
          select: {
            timezone: true
          }
        },
        user: {
          select: {
            name: true
          }
        }
      }
    });

    if (!staff) return jsonError("Session staff tidak valid. Silakan login ulang.", 403);

    const timezone = normalizeTimezone(staff.outlet.timezone);
    const dayRange = getLocalDayRange(messageTimestamp, timezone);
    const [existingCheckIn, existingCheckOut] = await Promise.all([
      prisma.attendanceLog.findFirst({
        where: {
          outletId: auth.user.outletId,
          staffId: staff.id,
          type: AttendanceType.CHECK_IN,
          status: AttendanceStatus.VALID,
          deletedAt: null,
          messageTimestamp: { gte: dayRange.start, lt: dayRange.end }
        },
        orderBy: { messageTimestamp: "asc" }
      }),
      prisma.attendanceLog.findFirst({
        where: {
          outletId: auth.user.outletId,
          staffId: staff.id,
          type: AttendanceType.CHECK_OUT,
          status: AttendanceStatus.VALID,
          deletedAt: null,
          messageTimestamp: { gte: dayRange.start, lt: dayRange.end }
        },
        orderBy: { messageTimestamp: "desc" }
      })
    ]);

    if (type === AttendanceType.CHECK_IN && existingCheckIn) {
      return jsonError(faceMessages.alreadyCheckedIn, 409);
    }

    if (type === AttendanceType.CHECK_OUT && !existingCheckIn) {
      return jsonError(faceMessages.noActiveCheckIn, 409);
    }

    if (type === AttendanceType.CHECK_OUT && existingCheckOut) {
      return jsonError(faceMessages.alreadyCompleted, 409);
    }

    const faceResult = verifyFaceDescriptor(staff.faceDescriptor, capture.descriptor);
    if (faceResult.reason === "missing") {
      return jsonError(faceMessages.missingStaffFace, 409);
    }

    if (!faceResult.ok) {
      await writeAttendanceFaceFailureAudit({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        staffId: staff.id,
        type,
        distance: faceResult.distance
      });

      return jsonError(type === AttendanceType.CHECK_OUT ? faceMessages.checkOutMismatch : faceMessages.mismatch, 403, {
        faceDistance: formatFaceDistance(faceResult.distance),
        threshold: FACE_MATCH_THRESHOLD
      });
    }

    const attendanceId = randomUUID();
    const photoPath = await saveFaceAttendancePhoto({
      photoDataUrl: body.photoDataUrl ?? body.photo,
      outletId: auth.user.outletId,
      attendanceId,
      type,
      timestamp: messageTimestamp,
      timezone
    });

    if (!photoPath) return jsonError(faceMessages.noFace, 400);

    const attendance = await prisma.attendanceLog.create({
      data: {
        id: attendanceId,
        outletId: auth.user.outletId,
        staffId: staff.id,
        userId: staff.userId,
        type,
        source: AttendanceSource.WEB_FACE,
        photoPath,
        faceDistance: faceResult.distance,
        faceVerified: true,
        messageTimestamp,
        status: AttendanceStatus.VALID
      }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: type === AttendanceType.CHECK_IN ? "ATTENDANCE_CLOCK_IN_SUCCESS" : "ATTENDANCE_CLOCK_OUT_SUCCESS",
      entityType: "AttendanceLog",
      entityId: attendance.id,
      metadata: {
        staffId: staff.id,
        distance: formatFaceDistance(faceResult.distance),
        threshold: FACE_MATCH_THRESHOLD
      }
    });

    return apiSuccess({
      message: type === AttendanceType.CHECK_IN ? faceMessages.checkInSuccess : faceMessages.checkOutSuccess,
      attendance: {
        id: attendance.id,
        type: attendance.type,
        status: attendance.status,
        faceVerified: attendance.faceVerified,
        faceDistance: formatFaceDistance(attendance.faceDistance),
        messageTimestamp: attendance.messageTimestamp.toISOString()
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Absensi wajah belum bisa diproses.", 500);
  }
}

function parseAttendanceType(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replaceAll("-", "_").toUpperCase();
  if (normalized === "CHECK_IN" || normalized === "CLOCK_IN" || normalized === "MASUK") return AttendanceType.CHECK_IN;
  if (normalized === "CHECK_OUT" || normalized === "CLOCK_OUT" || normalized === "PULANG") return AttendanceType.CHECK_OUT;
  return null;
}

function parseTimestamp(value: unknown) {
  if (typeof value !== "string") return new Date();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

async function writeAttendanceFaceFailureAudit({
  outletId,
  userId,
  staffId,
  type,
  distance
}: {
  outletId: string;
  userId: string;
  staffId: string;
  type: AttendanceType;
  distance: number | null;
}) {
  await writeAuditLog({
    outletId,
    userId,
    action:
      type === AttendanceType.CHECK_IN
        ? "ATTENDANCE_CLOCK_IN_FAILED_FACE_MISMATCH"
        : "ATTENDANCE_CLOCK_OUT_FAILED_FACE_MISMATCH",
    entityType: "OutletMember",
    entityId: staffId,
    metadata: {
      staffId,
      distance: formatFaceDistance(distance),
      threshold: FACE_MATCH_THRESHOLD
    }
  });
}
