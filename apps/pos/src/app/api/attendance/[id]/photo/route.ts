import { AttendanceType, Role } from "@prisma/client";
import { databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { faceMessages, readAllowedAttendancePhoto } from "@/lib/attendance-face";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const photoType = new URL(request.url).searchParams.get("type");

  try {
    const attendance = await prisma.attendanceLog.findFirst({
      where: {
        id,
        outletId: auth.user.outletId,
        deletedAt: null,
        ...(photoType === "clockIn" ? { type: AttendanceType.CHECK_IN } : {}),
        ...(photoType === "clockOut" ? { type: AttendanceType.CHECK_OUT } : {})
      },
      select: {
        id: true,
        outletId: true,
        photoPath: true
      }
    });

    if (!attendance) return jsonError("Foto absensi belum tersedia.", 404);

    const photo = await readAllowedAttendancePhoto(attendance.photoPath);
    if (!photo) return jsonError("Foto absensi belum tersedia.", 404);

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "ATTENDANCE_PHOTO_VIEWED",
      entityType: "AttendanceLog",
      entityId: attendance.id
    });

    return new Response(new Uint8Array(photo.bytes), {
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError(faceMessages.photoForbidden, 500);
  }
}
