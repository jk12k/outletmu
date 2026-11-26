import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { formatMinutesAsClockTime } from "@/lib/attendance-schedule";
import { requireAuth } from "@/lib/auth-guard";
import { normalizeWhatsappPhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RangeKey = "today" | "7d" | "30d";

const DEFAULT_TIMEZONE = "Asia/Jakarta";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const searchParams = new URL(request.url).searchParams;
  const rangeKey = parseRange(searchParams.get("range"));
  const rawQuery = searchParams.get("q")?.trim();
  const query = rawQuery && rawQuery.length >= 2 ? rawQuery : undefined;

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: {
        timezone: true,
        attendanceClockInTime: true,
        attendanceClockOutTime: true,
        attendanceLateToleranceMinutes: true
      }
    });
    const timezone = normalizeTimezone(outlet?.timezone);
    const range = getRange(rangeKey, timezone);

    const logs = await prisma.attendanceLog.findMany({
      where: {
        outletId: auth.user.outletId,
        deletedAt: null,
        messageTimestamp: {
          gte: range.start,
          lt: range.end
        },
        ...(query
          ? {
              OR: [
                { user: { is: { name: { contains: query, mode: "insensitive" as const } } } },
                { user: { is: { email: { contains: query, mode: "insensitive" as const } } } },
                { staff: { is: { whatsappPhone: { contains: normalizePhoneQuery(query) } } } }
              ]
            }
          : {})
      },
      include: {
        staff: {
          select: {
            role: true,
            whatsappPhone: true
          }
        },
        user: {
          select: {
            name: true,
            email: true
          }
        }
      },
      orderBy: [{ messageTimestamp: "desc" }, { createdAt: "desc" }],
      take: 200
    });
    const summary = logs.reduce(
      (current, log) => ({
        total: current.total + 1,
        checkIn: current.checkIn + (log.type === "CHECK_IN" ? 1 : 0),
        checkOut: current.checkOut + (log.type === "CHECK_OUT" ? 1 : 0),
        needsReview: current.needsReview + (log.verificationStatus === "PENDING" || log.status === "NEED_REVIEW" ? 1 : 0)
      }),
      { total: 0, checkIn: 0, checkOut: 0, needsReview: 0 }
    );

    return apiSuccess({
      logs: logs.map((log) => ({
        id: log.id,
        staffId: log.staffId,
        staffName: log.user?.name ?? "Staff nonaktif",
        staffEmail: log.user?.email ?? null,
        staffRole: log.staff?.role ?? null,
        type: log.type,
        status: log.status,
        source: log.source,
        messageTimestamp: log.messageTimestamp.toISOString(),
        recordedAt: log.recordedAt.toISOString(),
        note: log.note,
        hasPhoto: Boolean(log.photoPath),
        canViewPhoto: Boolean(log.photoPath),
        canDelete: true,
        canVerify: true,
        photoUrl: log.photoPath ? `/api/attendance/${log.id}/photo?type=${log.type === "CHECK_IN" ? "clockIn" : "clockOut"}` : null,
        faceVerified: log.faceVerified,
        faceDistance: null,
        verificationStatus: log.verificationStatus,
        verifiedAt: log.verifiedAt?.toISOString() ?? null,
        rejectReason: log.rejectReason,
        lateStatus: log.lateStatus,
        scheduledClockInTime: typeof log.scheduledClockInMinutes === "number" ? formatMinutesAsClockTime(log.scheduledClockInMinutes) : null,
        scheduledClockOutTime: typeof log.scheduledClockOutMinutes === "number" ? formatMinutesAsClockTime(log.scheduledClockOutMinutes) : null,
        whatsappPhone: log.staff?.whatsappPhone ?? null
      })),
      summary,
      range: rangeKey,
      outletTimezone: timezone,
      attendanceSettings: {
        clockInTime: outlet?.attendanceClockInTime ?? "08:00",
        clockOutTime: outlet?.attendanceClockOutTime ?? "17:00",
        lateToleranceMinutes: outlet?.attendanceLateToleranceMinutes ?? 10
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat absensi staff.", 500);
  }
}

function parseRange(value: string | null): RangeKey {
  if (value === "7d" || value === "30d") return value;
  return "today";
}

function getRange(rangeKey: RangeKey, timezone: string) {
  const now = new Date();
  const todayKey = getLocalDateKey(now, timezone);
  const dayOffset = rangeKey === "today" ? 0 : rangeKey === "7d" ? 6 : 29;
  const startKey = addDaysToDateKey(todayKey, -dayOffset);

  return {
    start: localDateKeyToUtcStart(startKey, timezone),
    end: now
  };
}

function getLocalDateKey(date: Date, timezone: string) {
  const parts = getLocalDateTimeParts(date, timezone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function localDateKeyToUtcStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc(year, month, day, 0, 0, 0, timezone);
}

function zonedDateTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, timezone: string) {
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let result = new Date(targetUtcMs);

  for (let index = 0; index < 3; index += 1) {
    const parts = getLocalDateTimeParts(result, timezone);
    const asUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const diff = asUtcMs - targetUtcMs;
    if (diff === 0) break;
    result = new Date(result.getTime() - diff);
  }

  return result;
}

function getLocalDateTimeParts(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

function addDaysToDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function normalizeTimezone(timezone?: string | null) {
  const value = timezone || DEFAULT_TIMEZONE;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return value;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function normalizePhoneQuery(value: string) {
  return normalizeWhatsappPhone(value) || value;
}
