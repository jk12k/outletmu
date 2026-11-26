export function getReportRange(request: Request) {
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "7d";
  const startParam = searchParams.get("start");
  const endParam = searchParams.get("end");

  if (range === "custom" && startParam && endParam) {
    const start = startOfDay(new Date(startParam));
    const end = startOfDay(new Date(endParam));
    end.setDate(end.getDate() + 1);

    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      return { start, end, days: diffDays(start, end) };
    }
  }

  const days = parseRangeDays(range);
  const end = new Date();
  const start = startOfDay(end);
  start.setDate(start.getDate() - (days - 1));

  if (range === "today") {
    const todayEnd = new Date(start);
    todayEnd.setDate(todayEnd.getDate() + 1);
    return { start, end: todayEnd, days: 1 };
  }

  return { start, end, days };
}

export function buildDayBuckets(start: Date, days: number) {
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return day;
  });
}

export function startOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function parseRangeDays(range: string) {
  if (range === "today") return 1;
  const parsed = Number(range.replace("d", ""));
  return Math.min(30, Math.max(1, Number.isFinite(parsed) ? parsed : 7));
}

function diffDays(start: Date, end: Date) {
  const ms = end.getTime() - start.getTime();
  return Math.min(30, Math.max(1, Math.ceil(ms / 86_400_000)));
}
