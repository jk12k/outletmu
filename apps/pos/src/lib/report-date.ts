import { DEFAULT_TIMEZONE, isValidOutletTimezone } from "@/lib/timezones";

type LocalDateParts = {
  year: number;
  month: number;
  day: number;
};

type LocalDateTimeParts = LocalDateParts & {
  hour: number;
  minute: number;
  second: number;
};

export type ReportRange = {
  start: Date;
  end: Date;
  days: number;
  dateKeys: string[];
  timezone: string;
};

const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();
const dateTimeFormatterCache = new Map<string, Intl.DateTimeFormat>();

export function getReportRange(request: Request, timezone: string): ReportRange {
  const outletTimezone = normalizeTimezone(timezone);
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "7d";
  const startParam = searchParams.get("start");
  const endParam = searchParams.get("end");

  if (range === "custom" && startParam && endParam && isDateKey(startParam) && isDateKey(endParam)) {
    const ordered = orderDateKeys(startParam, endParam);
    const dateKeys = buildDateKeys(ordered.startKey, ordered.endKey, 30);

    return {
      start: localDateKeyToUtcStart(dateKeys[0], outletTimezone),
      end: localDateKeyToUtcStart(addDaysToDateKey(dateKeys[dateKeys.length - 1], 1), outletTimezone),
      days: dateKeys.length,
      dateKeys,
      timezone: outletTimezone
    };
  }

  const todayKey = getLocalDateKey(new Date(), outletTimezone);
  const days = parseRangeDays(range);
  const startKey = addDaysToDateKey(todayKey, -(days - 1));
  const dateKeys = buildDateKeys(startKey, todayKey, days);

  return {
    start: localDateKeyToUtcStart(startKey, outletTimezone),
    end: localDateKeyToUtcStart(addDaysToDateKey(todayKey, 1), outletTimezone),
    days: dateKeys.length,
    dateKeys,
    timezone: outletTimezone
  };
}

export function getTodayRange(timezone: string) {
  const outletTimezone = normalizeTimezone(timezone);
  const todayKey = getLocalDateKey(new Date(), outletTimezone);

  return {
    start: localDateKeyToUtcStart(todayKey, outletTimezone),
    end: localDateKeyToUtcStart(addDaysToDateKey(todayKey, 1), outletTimezone),
    dateKey: todayKey,
    timezone: outletTimezone
  };
}

export function getLocalDateKey(date: Date, timezone: string) {
  const parts = getLocalDateParts(date, normalizeTimezone(timezone));
  return makeDateKey(parts.year, parts.month, parts.day);
}

export function getLocalHourKey(date: Date, timezone: string) {
  return getLocalDateTimeParts(date, normalizeTimezone(timezone)).hour;
}

export function formatOutletDateTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: normalizeTimezone(timezone),
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(date);
}

export function formatOutletDateLabel(dateKey: string, timezone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: normalizeTimezone(timezone),
    weekday: "short",
    day: "2-digit"
  }).format(localDateKeyToUtcStart(dateKey, timezone));
}

export function buildDateKeys(startKey: string, endKey: string, maxDays = 30) {
  const keys: string[] = [];
  let currentKey = startKey;

  while (currentKey <= endKey && keys.length < maxDays) {
    keys.push(currentKey);
    currentKey = addDaysToDateKey(currentKey, 1);
  }

  return keys.length ? keys : [startKey];
}

function normalizeTimezone(timezone: string) {
  return isValidOutletTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
}

function parseRangeDays(range: string) {
  if (range === "today") return 1;
  const parsed = Number(range.replace("d", ""));
  return Math.min(30, Math.max(1, Number.isFinite(parsed) ? parsed : 7));
}

function localDateKeyToUtcStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc(year, month, day, 0, 0, 0, normalizeTimezone(timezone));
}

function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string
) {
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

function getLocalDateParts(date: Date, timezone: string): LocalDateParts {
  const formatter = getDateFormatter(timezone);
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day)
  };
}

function getLocalDateTimeParts(date: Date, timezone: string): LocalDateTimeParts {
  const formatter = getDateTimeFormatter(timezone);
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

function getDateFormatter(timezone: string) {
  const cached = dateFormatterCache.get(timezone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  dateFormatterCache.set(timezone, formatter);
  return formatter;
}

function getDateTimeFormatter(timezone: string) {
  const cached = dateTimeFormatterCache.get(timezone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  dateTimeFormatterCache.set(timezone, formatter);
  return formatter;
}

function addDaysToDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function makeDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function orderDateKeys(first: string, second: string) {
  if (first <= second) return { startKey: first, endKey: second };
  return { startKey: second, endKey: first };
}
