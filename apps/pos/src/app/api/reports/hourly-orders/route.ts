import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getLocalHourKey, getReportRange } from "@/lib/report-date";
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
    const { start, end } = getReportRange(request, timezone);

    const transactions = await prisma.transaction.findMany({
      where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start, end }),
      select: { amount: true, paidAt: true, createdAt: true }
    });

    const rows = Array.from({ length: 24 }, (_, hour) => ({
      hour: String(hour).padStart(2, "0"),
      orders: 0,
      revenue: 0
    }));

    transactions.forEach((transaction) => {
      const hour = getLocalHourKey(getTransactionReportDate(transaction), timezone);
      rows[hour].orders += 1;
      rows[hour].revenue += transaction.amount;
    });

    return apiSuccess({ rows });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat order per jam.", 500);
  }
}
