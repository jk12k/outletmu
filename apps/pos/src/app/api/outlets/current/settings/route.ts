import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { outletSettingsSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeOutlet } from "@/lib/serializers";
import { isValidOutletTimezone } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("settings-update", auth.user.id, getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, outletSettingsSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;

  if (body.timezone !== undefined && !isValidOutletTimezone(body.timezone)) {
    return jsonError("Zona waktu tidak valid.", 400);
  }

  const data = {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl || null } : {}),
    ...(body.coverUrl !== undefined ? { coverUrl: body.coverUrl || null } : {}),
    ...(body.address !== undefined ? { address: body.address } : {}),
    ...(body.city !== undefined ? { city: body.city } : {}),
    ...(body.whatsapp !== undefined ? { whatsapp: body.whatsapp || null } : {}),
    ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
    ...(body.openHours !== undefined ? { openHours: body.openHours } : {}),
    ...(body.averagePrepTimeMinutes !== undefined ? { averagePrepTimeMinutes: body.averagePrepTimeMinutes } : {}),
    ...(body.taxRate !== undefined ? { taxRate: body.taxRate } : {}),
    ...(body.serviceRate !== undefined ? { serviceRate: body.serviceRate } : {}),
    ...(typeof body.qrisEnabled === "boolean" ? { qrisEnabled: body.qrisEnabled } : {}),
    ...(typeof body.isOpen === "boolean" ? { isOpen: body.isOpen } : {}),
    ...(body.receiptPaperSize !== undefined ? { receiptPaperSize: body.receiptPaperSize } : {}),
    ...(typeof body.receiptAutoPrint === "boolean" ? { receiptAutoPrint: body.receiptAutoPrint } : {}),
    ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
    ...(body.attendanceClockInTime !== undefined ? { attendanceClockInTime: body.attendanceClockInTime } : {}),
    ...(body.attendanceClockOutTime !== undefined ? { attendanceClockOutTime: body.attendanceClockOutTime } : {}),
    ...(body.attendanceLateToleranceMinutes !== undefined ? { attendanceLateToleranceMinutes: body.attendanceLateToleranceMinutes } : {})
  };

  try {
    const outlet = await prisma.outlet.update({
      where: { id: auth.user.outletId },
      data
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "OUTLET_SETTINGS_UPDATE",
      entityType: "Outlet",
      entityId: outlet.id,
      metadata: { fields: Object.keys(data) }
    });

    return apiSuccess({ outlet: serializeOutlet(outlet) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menyimpan settings.", 500);
  }
}
