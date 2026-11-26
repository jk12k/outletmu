import { Role } from "@prisma/client";
import { databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { csvResponse, toCsv } from "@/lib/csv";
import { prisma } from "@/lib/prisma";
import { formatOutletDateTime, getReportRange } from "@/lib/report-date";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true, slug: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const { start, end } = getReportRange(request, timezone);

    const logs = await prisma.stockLog.findMany({
      where: {
        outletId: auth.user.outletId,
        createdAt: { gte: start, lt: end }
      },
      orderBy: { createdAt: "desc" },
      include: {
        product: { select: { name: true } },
        createdBy: { select: { name: true } }
      }
    });

    const csv = toCsv(
      logs.map((log) => ({
        date: formatOutletDateTime(log.createdAt, timezone),
        productName: log.product.name,
        type: log.type,
        previousStock: log.previousStock,
        quantityChange: log.quantity,
        newStock: log.newStock,
        note: log.note ?? "",
        user: log.createdBy?.name ?? "System"
      }))
    );

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "EXPORT_STOCK_LOGS",
      entityType: "StockLog",
      metadata: {
        dateRange: { from: start.toISOString(), to: end.toISOString() },
        rowCount: logs.length,
        filters: getAppliedFilterNames(searchParams)
      }
    });

    return csvResponse(csv, `stock-logs-${outlet?.slug ?? "outlet"}-${range}.csv`);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal export stock log.", 500);
  }
}

function getAppliedFilterNames(searchParams: URLSearchParams) {
  return ["range", ...(searchParams.has("start") ? ["start"] : []), ...(searchParams.has("end") ? ["end"] : [])];
}
