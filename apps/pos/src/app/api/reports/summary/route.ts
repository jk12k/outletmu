import { OrderSource, OrderStatus, Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getLocalHourKey, getReportRange, getTodayRange } from "@/lib/report-date";
import { buildPaidSuccessTransactionWhere, getTransactionReportDate, sumOrderItemCost } from "@/lib/report-transactions";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  const canViewProfit = auth.user.role === Role.ADMIN || auth.user.role === Role.OWNER || auth.user.role === Role.MANAGER;

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const { start, end } = getReportRange(request, timezone);
    const todayRange = getTodayRange(timezone);

    const [transactionsRange, transactionsToday, pendingOrders, stockProducts, expenseAggregate] = await Promise.all([
      prisma.transaction.findMany({
        where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start, end }),
        include: { order: { include: { items: true } } }
      }),
      prisma.transaction.findMany({
        where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start: todayRange.start, end: todayRange.end }),
        include: { order: { include: { items: true } } }
      }),
      prisma.order.count({
        where: {
          outletId: auth.user.outletId,
          status: { in: ["WAITING", "PROCESSING"] }
        }
      }),
      prisma.product.findMany({
        where: {
          outletId: auth.user.outletId,
          availability: { not: "HIDDEN" }
        },
        select: { stock: true, lowStockThreshold: true }
      }),
      prisma.expense.aggregate({
        where: {
          outletId: auth.user.outletId,
          deletedAt: null,
          date: { gte: start, lt: end }
        },
        _sum: { amount: true }
      })
    ]);
    const lowStockCount = stockProducts.filter((product) => product.stock <= 0 || product.stock <= product.lowStockThreshold).length;

    const topProducts = new Map<string, { productName: string; quantity: number; revenue: number }>();

    transactionsRange.forEach((transaction) => {
      transaction.order.items.forEach((item) => {
        const current = topProducts.get(item.productName) ?? {
          productName: item.productName,
          quantity: 0,
          revenue: 0
        };
        current.quantity += item.quantity;
        current.revenue += item.totalPrice * item.quantity;
        topProducts.set(item.productName, current);
      });
    });

    const paymentMethods = new Map<string, { method: string; amount: number; count: number }>();
    transactionsRange.forEach((transaction) => {
      const current = paymentMethods.get(transaction.method) ?? {
        method: transaction.method,
        amount: 0,
        count: 0
      };
      current.amount += transaction.amount;
      current.count += 1;
      paymentMethods.set(transaction.method, current);
    });

    const sourceMix = new Map<string, { source: string; count: number; revenue: number }>();
    transactionsRange.forEach((transaction) => {
      const source = sourceLabel(transaction.order.source);
      const current = sourceMix.get(source) ?? { source, count: 0, revenue: 0 };
      current.count += 1;
      current.revenue += transaction.amount;
      sourceMix.set(source, current);
    });

    const statusCounts = Object.fromEntries(
      Object.values(OrderStatus).map((status) => [
        status.toLowerCase(),
        transactionsRange.filter((transaction) => transaction.order.status === status).length
      ])
    );

    const hourlyCounts = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      orders: transactionsRange.filter((transaction) => getLocalHourKey(getTransactionReportDate(transaction), timezone) === hour).length
    }));
    const peak = hourlyCounts.reduce((current, item) => (item.orders > current.orders ? item : current), hourlyCounts[0]);

    const omzetToday = transactionsToday.reduce((sum, transaction) => sum + transaction.amount, 0);
    const revenueRange = transactionsRange.reduce((sum, transaction) => sum + transaction.amount, 0);
    const totalCostRange = transactionsRange.reduce((sum, transaction) => sum + sumOrderItemCost(transaction.order.items), 0);
    const grossProfit = revenueRange - totalCostRange;
    const operationalExpenses = expenseAggregate._sum.amount ?? 0;
    const netProfit = grossProfit - operationalExpenses;
    const grossMargin = revenueRange > 0 ? (grossProfit / revenueRange) * 100 : 0;
    const sortedTopProducts = [...topProducts.values()].sort((a, b) => b.quantity - a.quantity);

    return apiSuccess({
      canViewProfit,
      omzetToday,
      revenueToday: omzetToday,
      revenue: revenueRange,
      revenueRange,
      ...(canViewProfit
        ? {
            totalCost: totalCostRange,
            totalCostRange,
            hpp: totalCostRange,
            grossProfit,
            operationalExpenses,
            netProfit,
            grossMargin
          }
        : {}),
      totalOrderToday: transactionsToday.length,
      totalOrders: transactionsRange.length,
      orderCount: transactionsRange.length,
      averageTransaction: transactionsRange.length ? Math.round(revenueRange / transactionsRange.length) : 0,
      completedTransactions: transactionsRange.length,
      pendingOrders,
      lowStockCount,
      peakHour: String(peak.hour).padStart(2, "0"),
      peakOrders: peak.orders,
      revenueDelta: 0,
      orderDelta: 0,
      topProduct: sortedTopProducts[0] ?? null,
      topProducts: sortedTopProducts.slice(0, 5),
      paymentMethods: [...paymentMethods.values()],
      sourceMix: [...sourceMix.values()],
      statusCounts
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat ringkasan reports.", 500);
  }
}

function sourceLabel(source: OrderSource) {
  if (source === OrderSource.QR_TABLE) return "QR Table";
  if (source === OrderSource.TAKEAWAY) return "Takeaway";
  return "POS";
}
