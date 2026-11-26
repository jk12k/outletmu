import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatOutletDateLabel, getLocalDateKey, getReportRange } from "@/lib/report-date";
import { buildPaidSuccessTransactionWhere, getTransactionReportDate } from "@/lib/report-transactions";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const { start, end, dateKeys } = getReportRange(request, timezone);

    const transactions = await prisma.transaction.findMany({
      where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start, end }),
      select: { amount: true, paidAt: true, createdAt: true }
    });

    const grouped = new Map<string, { revenue: number; orderCount: number }>();
    dateKeys.forEach((dateKey) => grouped.set(dateKey, { revenue: 0, orderCount: 0 }));

    transactions.forEach((transaction) => {
      const dateKey = getLocalDateKey(getTransactionReportDate(transaction), timezone);
      const current = grouped.get(dateKey);
      if (!current) return;
      current.revenue += transaction.amount;
      current.orderCount += 1;
    });

    const rows = dateKeys.map((dateKey) => {
      const current = grouped.get(dateKey) ?? { revenue: 0, orderCount: 0 };
      return {
        date: dateKey,
        label: formatOutletDateLabel(dateKey, timezone),
        revenue: current.revenue,
        orderCount: current.orderCount,
        orders: current.orderCount,
        completed: current.orderCount
      };
    });

    return apiSuccess({ rows });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat daily sales.", 500);
  }
}
