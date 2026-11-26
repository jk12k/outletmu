import { AttendanceSource, Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, parseJsonBodySafe } from "@/lib/api-utils";
import { validateFaceCapture } from "@/lib/attendance-face";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("staff-face-register", auth.user.id, getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;
  const body = await parseJsonBodySafe(request);
  const capture = validateFaceCapture({
    descriptor: body.faceDescriptor ?? body.descriptor,
    faceCount: body.faceCount ?? body.detectedFaceCount
  });
  if (!capture.ok) return jsonError(capture.message, 400);

  try {
    const existing = await prisma.outletMember.findFirst({
      where: {
        id,
        outletId: auth.user.outletId,
        isActive: true,
        role: { not: Role.MEMBER },
        user: { isActive: true }
      },
      select: {
        id: true,
        outletId: true,
        userId: true,
        role: true
      }
    });

    if (!existing) return jsonError("Staff tidak ditemukan.", 404);

    const now = new Date();
    const staff = await prisma.$transaction(async (tx) => {
      await tx.staffFaceTemplate.create({
        data: {
          outletId: existing.outletId,
          staffId: existing.id,
          label: "Web",
          descriptor: capture.descriptor,
          source: AttendanceSource.WEB_FACE
        }
      });

      return tx.outletMember.update({
        where: { id: existing.id },
        data: {
          faceDescriptor: capture.descriptor,
          faceRegisteredAt: now,
          faceUpdatedAt: now
        },
        select: {
          id: true,
          faceRegisteredAt: true,
          faceUpdatedAt: true
        }
      });
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "STAFF_FACE_REGISTER",
      entityType: "OutletMember",
      entityId: existing.id,
      metadata: {
        targetUserId: existing.userId,
        role: existing.role,
        descriptorLength: capture.descriptor.length
      }
    });

    return apiSuccess({
      message: "Data wajah staff berhasil disimpan.",
      staff: {
        id: staff.id,
        faceRegisteredAt: staff.faceRegisteredAt?.toISOString() ?? null,
        faceUpdatedAt: staff.faceUpdatedAt?.toISOString() ?? null
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Data wajah staff belum bisa disimpan.", 500);
  }
}
