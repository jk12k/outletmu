import { Role } from "@prisma/client";
import { databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { csvResponse, toCsv } from "@/lib/csv";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { prisma } from "@/lib/prisma";
import { formatOutletDateTime, getReportRange } from "@/lib/report-date";
import { buildPaidSuccessTransactionWhere } from "@/lib/report-transactions";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "7d";

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true, slug: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const { start, end } = getReportRange(request, timezone);

    const transactions = await prisma.transaction.findMany({
      where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start, end }),
      orderBy: { paidAt: "desc" },
      include: {
        order: { select: { code: true, customerName: true, subtotal: true, tax: true, serviceCharge: true } }
      }
    });

    const users = await prisma.user.findMany({
      where: { id: { in: transactions.map((transaction) => transaction.cashierId).filter(Boolean) as string[] } },
      select: { id: true, name: true }
    });
    const userById = new Map(users.map((user) => [user.id, user.name]));

    const csv = toCsv(
      transactions.map((transaction) => ({
        transactionNumber: transaction.order.code,
        date: formatOutletDateTime(transaction.paidAt ?? transaction.createdAt, timezone),
        cashier: transaction.cashierId ? userById.get(transaction.cashierId) ?? "System" : "System",
        customer: transaction.order.customerName ?? "",
        paymentMethod: getPaymentMethodLabel(transaction.method),
        subtotal: transaction.order.subtotal,
        tax: transaction.order.tax,
        service: transaction.order.serviceCharge,
        total: transaction.amount,
        paidAmount: transaction.paidAmount ?? transaction.amount,
        changeAmount: transaction.changeAmount,
        status: transaction.status
      }))
    );

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "EXPORT_TRANSACTIONS",
      entityType: "Transaction",
      metadata: {
        dateRange: { from: start.toISOString(), to: end.toISOString() },
        rowCount: transactions.length,
        filters: getAppliedFilterNames(searchParams)
      }
    });

    return csvResponse(csv, `transactions-${outlet?.slug ?? "outlet"}-${range}.csv`);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal export transaksi.", 500);
  }
}

function getAppliedFilterNames(searchParams: URLSearchParams) {
  return ["range", ...(searchParams.has("start") ? ["start"] : []), ...(searchParams.has("end") ? ["end"] : [])];
}
