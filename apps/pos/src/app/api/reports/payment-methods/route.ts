import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getReportRange } from "@/lib/report-date";
import { buildPaidSuccessTransactionWhere } from "@/lib/report-transactions";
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
      where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start, end })
    });

    const rows = new Map<string, { method: string; amount: number; count: number }>();
    transactions.forEach((transaction) => {
      const current = rows.get(transaction.method) ?? {
        method: transaction.method,
        amount: 0,
        count: 0
      };
      current.amount += transaction.amount;
      current.count += 1;
      rows.set(transaction.method, current);
    });

    return apiSuccess({ rows: [...rows.values()].sort((a, b) => b.amount - a.amount) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat metode pembayaran.", 500);
  }
}
