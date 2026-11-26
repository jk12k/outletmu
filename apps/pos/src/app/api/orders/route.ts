import { OrderSource, OrderStatus, Role, type Prisma } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, parsePagination } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { confirmedOrLegacyOrderFilter, expireStalePendingOrders } from "@/lib/order-expiry";
import { prisma } from "@/lib/prisma";
import { serializeOrder } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER, Role.KITCHEN]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const statuses = parseOrderStatuses(searchParams.get("status"));
  const sources = parseOrderSources(searchParams.get("source"));
  const q = searchParams.get("q")?.trim();
  const dateRange = parseDateRange(searchParams.get("date"));
  const includePendingPayment = searchParams.get("includePendingPayment") === "true";
  const { page, pageSize, skip } = parsePagination(searchParams, { defaultPageSize: 100, minPageSize: 10, maxPageSize: 100 });
  const andFilters: Prisma.OrderWhereInput[] = [];

  if (!includePendingPayment) {
    andFilters.push(confirmedOrLegacyOrderFilter());
  }

  if (q) {
    andFilters.push({
      OR: [
        { code: { contains: q, mode: "insensitive" } },
        { customerName: { contains: q, mode: "insensitive" } },
        { table: { name: { contains: q, mode: "insensitive" } } },
        { items: { some: { productName: { contains: q, mode: "insensitive" } } } }
      ]
    });
  }

  try {
    await expireStalePendingOrders(auth.user.outletId);

    const where: Prisma.OrderWhereInput = {
      outletId: auth.user.outletId,
      ...(statuses.length ? { status: { in: statuses } } : { status: { not: OrderStatus.CANCELLED } }),
      ...(sources.length ? { source: { in: sources } } : {}),
      ...(dateRange ? { createdAt: dateRange } : {}),
      ...(andFilters.length ? { AND: andFilters } : {})
    };

    const [orders, totalCount] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          table: true,
          transaction: { select: { id: true, receiptToken: true } },
          items: {
            orderBy: { createdAt: "asc" },
            include: { modifiers: true }
          }
        }
      }),
      prisma.order.count({ where })
    ]);

    return apiSuccess({
      orders: orders.map(serializeOrder),
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat order.", 500);
  }
}

function parseOrderStatuses(value: string | null) {
  if (!value) return [];
  const aliases: Record<string, OrderStatus> = {
    ACCEPTED: OrderStatus.PROCESSING,
    CANCELED: OrderStatus.CANCELLED
  };

  return value
    .split(",")
    .map((item) => item.trim().replaceAll("-", "_").toUpperCase())
    .map((item) => aliases[item] ?? item)
    .filter((item): item is OrderStatus => Object.values(OrderStatus).includes(item as OrderStatus));
}

function parseOrderSources(value: string | null) {
  if (!value) return [];
  const aliases: Record<string, OrderSource> = {
    QR: OrderSource.QR_TABLE,
    QR_TABLE: OrderSource.QR_TABLE,
    POS: OrderSource.POS,
    MANUAL_POS: OrderSource.POS,
    WALK_IN: OrderSource.WALK_IN,
    TAKEAWAY: OrderSource.TAKEAWAY
  };

  return value
    .split(",")
    .map((item) => item.trim().replaceAll("-", "_").toUpperCase())
    .map((item) => aliases[item])
    .filter((item): item is OrderSource => Boolean(item));
}

function parseDateRange(value: string | null) {
  if (!value) return undefined;

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (value === "today") {
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { gte: start, lt: end };
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  parsed.setHours(0, 0, 0, 0);
  const end = new Date(parsed);
  end.setDate(end.getDate() + 1);
  return { gte: parsed, lt: end };
}
