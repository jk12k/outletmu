import { AttendanceLateStatus, AttendanceType } from "@prisma/client";
import { normalizeTimezone } from "./attendance-face";

export const DEFAULT_ATTENDANCE_CLOCK_IN_TIME = "08:00";
export const DEFAULT_ATTENDANCE_CLOCK_OUT_TIME = "17:00";
export const DEFAULT_ATTENDANCE_LATE_TOLERANCE_MINUTES = 10;

type AttendanceScheduleInput = {
  type: AttendanceType;
  timestamp: Date;
  timezone: string;
  clockInTime?: string | null;
  clockOutTime?: string | null;
  lateToleranceMinutes?: number | null;
};

export function parseClockTimeToMinutes(value: string | null | undefined, fallback: string) {
  const source = value?.trim() || fallback;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(source);
  if (!match) return parseClockTimeToMinutes(fallback, DEFAULT_ATTENDANCE_CLOCK_IN_TIME);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesAsClockTime(minutes: number) {
  const normalized = Math.max(0, Math.min(23 * 60 + 59, Math.trunc(minutes)));
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function calculateAttendanceTiming(input: AttendanceScheduleInput) {
  const scheduledClockInMinutes = parseClockTimeToMinutes(input.clockInTime, DEFAULT_ATTENDANCE_CLOCK_IN_TIME);
  const scheduledClockOutMinutes = parseClockTimeToMinutes(input.clockOutTime, DEFAULT_ATTENDANCE_CLOCK_OUT_TIME);
  const tolerance = normalizeTolerance(input.lateToleranceMinutes);

  if (input.type !== AttendanceType.CHECK_IN) {
    return {
      lateStatus: AttendanceLateStatus.NOT_APPLICABLE,
      scheduledClockInMinutes,
      scheduledClockOutMinutes
    };
  }

  const localMinutes = getLocalMinutes(input.timestamp, input.timezone);
  const lateBoundaryMinutes = scheduledClockInMinutes + tolerance;

  return {
    lateStatus: localMinutes > lateBoundaryMinutes ? AttendanceLateStatus.LATE : AttendanceLateStatus.ON_TIME,
    scheduledClockInMinutes,
    scheduledClockOutMinutes
  };
}

function normalizeTolerance(value: number | null | undefined) {
  if (!Number.isFinite(value)) return DEFAULT_ATTENDANCE_LATE_TOLERANCE_MINUTES;
  return Math.max(0, Math.min(240, Math.trunc(Number(value))));
}

function getLocalMinutes(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimezone(timezone),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return Number(parts.hour) * 60 + Number(parts.minute);
}
