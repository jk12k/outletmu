import { OrderStatus, PaymentStatus, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  enumValue,
  isDatabaseUnavailableError,
  jsonError,
  makeBackendOrderCode,
  validateJsonBody
} from "@/lib/api-utils";
import { posOrderSchema } from "@/lib/api-validation";
import { requireAuth } from "@/lib/auth-guard";
import {
  OrderCalculationError,
  calculateOrderItems,
  calculateTotals,
  buildOrderItemCreateInput,
  jsonOrderCalculationError
} from "@/lib/order-calculation";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeOrder } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const orderInclude = {
  table: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { modifiers: true }
  }
};

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("pos-order", auth.user.id, getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, posOrderSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const source = enumValue(body.source ?? body.channel, ["POS", "WALK_IN", "TAKEAWAY"] as const, "WALK_IN");

  const outlet = await prisma.outlet.findUnique({ where: { id: auth.user.outletId } });
  if (!outlet) return jsonError("Outlet session tidak ditemukan.", 404);

  try {
    const calculatedItems = await calculateOrderItems(outlet.id, body.items);
    const totals = calculateTotals({
      items: calculatedItems,
      taxRate: outlet.taxRate,
      serviceRate: outlet.serviceRate
    });
    const now = new Date();

    const order = await prisma.$transaction(async (tx) => {
      const table = body.tableId
        ? await tx.outletTable.findFirst({
            where: { id: body.tableId, outletId: outlet.id, isActive: true }
          })
        : null;

      if (body.tableId && !table) {
        throw new Error("TABLE_NOT_FOUND");
      }

      const createdOrder = await tx.order.create({
        data: {
          outlet: { connect: { id: outlet.id } },
          ...(table ? { table: { connect: { id: table.id } } } : {}),
          cashier: { connect: { id: auth.user.id } },
          code: makeBackendOrderCode("POS"),
          source,
          customerName: body.customerName || (source === "TAKEAWAY" ? "Takeaway / POS" : "Walk-in / POS"),
          notes: `Transaksi manual kasir - ${source === "TAKEAWAY" ? "Takeaway" : "Walk-in"}`,
          subtotal: totals.subtotal,
          serviceCharge: totals.serviceCharge,
          tax: totals.tax,
          total: totals.total,
          status: OrderStatus.WAITING,
          paymentStatus: PaymentStatus.UNPAID,
          paymentMethod: body.paymentMethod,
          estimatedReadyAt: new Date(now.getTime() + outlet.averagePrepTimeMinutes * 60 * 1000),
          items: { create: buildOrderItemCreateInput(calculatedItems) }
        }
      });

      const orderWithItems = await tx.order.findUnique({
        where: { id: createdOrder.id },
        include: orderInclude
      });

      if (!orderWithItems) {
        throw new Error("ORDER_NOT_FOUND");
      }

      return orderWithItems;
    });

    return apiSuccess({ order: serializeOrder(order) }, 201);
  } catch (error) {
    if (error instanceof OrderCalculationError) {
      return jsonOrderCalculationError(error);
    }

    if (error instanceof Error) {
      if (error.message === "TABLE_NOT_FOUND") {
        return jsonError("Meja tidak ditemukan atau tidak aktif.", 404);
      }

      if (error.message === "ORDER_NOT_FOUND") {
        return jsonError("Order gagal dibuat.", 500);
      }
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("POS order failed:", error);
    }
    return jsonError("Order POS tidak valid.");
  }
}
