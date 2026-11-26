import { OrderStatus, Role, TransactionStatus } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { confirmedOrLegacyOrderFilter, expireStalePendingOrders } from "@/lib/order-expiry";
import { prisma } from "@/lib/prisma";
import { getTodayRange } from "@/lib/report-date";
import { buildPaidSuccessTransactionWhere, getTransactionReportDate } from "@/lib/report-transactions";
import { serializeOrder } from "@/lib/serializers";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  try {
    await expireStalePendingOrders(auth.user.outletId);

    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const todayRange = getTodayRange(timezone);

    const [transactionsToday, ordersToday, pendingOrders, stockProducts, recentOrders, recentTransactions] = await Promise.all([
      prisma.transaction.findMany({
        where: buildPaidSuccessTransactionWhere({ outletId: auth.user.outletId, start: todayRange.start, end: todayRange.end }),
        include: { order: { include: { items: true } } }
      }),
      prisma.order.count({
        where: {
          outletId: auth.user.outletId,
          ...confirmedOrLegacyOrderFilter(),
          createdAt: { gte: todayRange.start, lt: todayRange.end }
        }
      }),
      prisma.order.count({
        where: {
          outletId: auth.user.outletId,
          ...confirmedOrLegacyOrderFilter(),
          status: { in: [OrderStatus.WAITING, OrderStatus.PROCESSING] }
        }
      }),
      prisma.product.findMany({
        where: {
          outletId: auth.user.outletId,
          availability: { not: "HIDDEN" }
        },
        select: { id: true, name: true, sku: true, stock: true, lowStockThreshold: true },
        orderBy: [{ stock: "asc" }, { name: "asc" }]
      }),
      prisma.order.findMany({
        where: {
          outletId: auth.user.outletId,
          ...confirmedOrLegacyOrderFilter(),
          status: { not: OrderStatus.CANCELLED }
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          table: true,
          items: {
            orderBy: { createdAt: "asc" },
            include: { modifiers: true }
          }
        }
      }),
      prisma.transaction.findMany({
        where: {
          outletId: auth.user.outletId,
          status: TransactionStatus.SUCCESS,
          order: { paymentStatus: "PAID" }
        },
        orderBy: { paidAt: "desc" },
        take: 5,
        include: { order: { select: { code: true, customerName: true } } }
      })
    ]);

    const lowStockCount = stockProducts.filter((product) => product.stock <= 0 || product.stock <= product.lowStockThreshold).length;
    const lowStockItems = stockProducts
      .filter((product) => product.stock <= 0 || product.stock <= product.lowStockThreshold)
      .slice(0, 5)
      .map((product) => ({
        id: product.id,
        name: product.name,
        sku: product.sku,
        stock: product.stock,
        lowStockThreshold: product.lowStockThreshold,
        status: product.stock <= 0 ? "habis" : "menipis"
      }));
    const topProducts = new Map<string, { productName: string; quantity: number; revenue: number }>();
    transactionsToday.forEach((transaction) => {
      transaction.order.items.forEach((item) => {
        const current = topProducts.get(item.productName) ?? { productName: item.productName, quantity: 0, revenue: 0 };
        current.quantity += item.quantity;
        current.revenue += item.totalPrice * item.quantity;
        topProducts.set(item.productName, current);
      });
    });

    const revenueToday = transactionsToday.reduce((sum, transaction) => sum + transaction.amount, 0);
    const sortedTopProducts = [...topProducts.values()].sort((a, b) => b.quantity - a.quantity);

    return apiSuccess({
      revenueToday,
      orderToday: ordersToday,
      pendingOrders,
      lowStockCount,
      lowStockItems,
      averageTransaction: transactionsToday.length ? Math.round(revenueToday / transactionsToday.length) : 0,
      topProduct: sortedTopProducts[0] ?? null,
      topProducts: sortedTopProducts.slice(0, 5),
      recentOrders: recentOrders.map(serializeOrder),
      recentTransactions: recentTransactions.map((transaction) => ({
        id: transaction.id,
        orderCode: transaction.order.code,
        customerName: transaction.order.customerName ?? undefined,
        amount: transaction.amount,
        method: transaction.method.toLowerCase(),
        paidAt: getTransactionReportDate(transaction).toISOString()
      }))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat ringkasan dashboard.", 500);
  }
}
