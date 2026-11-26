import { OrderStatus, PaymentMethod, PaymentStatus, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  enumValue,
  isDatabaseUnavailableError,
  jsonError,
  makeBackendOrderCode,
  validateJsonBody
} from "@/lib/api-utils";
import { posCheckoutSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import {
  OrderCalculationError,
  calculateOrderItems,
  calculateTotals,
  buildOrderItemCreateInput,
  jsonOrderCalculationError
} from "@/lib/order-calculation";
import { OrderSettlementError, settlePaidOrder } from "@/lib/order-settlement";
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
    key: rateLimitKey("pos-checkout", auth.user.id, getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, posCheckoutSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const source = enumValue(body.source ?? body.channel, ["POS", "WALK_IN", "TAKEAWAY"] as const, "WALK_IN");
  const paymentMethod = body.paymentMethod;

  const outlet = await prisma.outlet.findUnique({ where: { id: auth.user.outletId } });
  if (!outlet) return jsonError("Outlet session tidak ditemukan.", 404);

  try {
    if (body.mode === "FINALIZE_ORDER") {
      const existingOrder = await prisma.order.findFirst({
        where: { id: body.orderId!, outletId: outlet.id },
        select: { status: true, total: true, paymentStatus: true, transaction: { select: { id: true } } }
      });

      if (!existingOrder) {
        return jsonError("Order tidak ditemukan.", 404);
      }

      if (existingOrder.paymentStatus === PaymentStatus.PAID || existingOrder.transaction) {
        return jsonError("Order sudah dibayar.", 409);
      }

      if (existingOrder.status !== OrderStatus.READY && existingOrder.status !== OrderStatus.COMPLETED) {
        return jsonError("Order hanya bisa dibayar setelah status Siap.", 400);
      }

      const tender = resolveTenderedAmount(paymentMethod, existingOrder.total, getTenderedAmount(body));
      if (!tender.ok) {
        return jsonError("Nominal pembayaran kurang.", 400);
      }

      const order = await prisma.$transaction((tx) =>
        settlePaidOrder(tx, {
          orderId: body.orderId!,
          outletId: outlet.id,
          cashierId: auth.user.id,
          paymentMethod,
          nextStatus: OrderStatus.COMPLETED,
          paidAmount: tender.paidAmount
        })
      );

      await writeAuditLog({
        outletId: outlet.id,
        userId: auth.user.id,
        action: "ORDER_FINALIZE_PAYMENT",
        entityType: "Order",
        entityId: order.id,
        metadata: { code: order.code, total: order.total, paymentMethod, paidAmount: tender.paidAmount, changeAmount: tender.changeAmount }
      });

      return apiSuccess({
        order: serializeOrder(order),
        transactionId: order.transaction?.id,
        receipt: {
          paperSize: outlet.receiptPaperSize,
          autoPrint: outlet.receiptAutoPrint
        }
      });
    }

    const calculatedItems = await calculateOrderItems(outlet.id, body.items);
    const totals = calculateTotals({
      items: calculatedItems,
      taxRate: outlet.taxRate,
      serviceRate: outlet.serviceRate
    });
    const tender = resolveTenderedAmount(paymentMethod, totals.total, getTenderedAmount(body));
    if (!tender.ok) {
      return jsonError("Nominal pembayaran kurang.", 400);
    }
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
          paymentMethod,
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

      return settlePaidOrder(tx, {
        orderId: orderWithItems.id,
        outletId: outlet.id,
        cashierId: auth.user.id,
        paymentMethod,
        nextStatus: OrderStatus.COMPLETED,
        paidAmount: tender.paidAmount
      });
    });

    await writeAuditLog({
      outletId: outlet.id,
      userId: auth.user.id,
      action: "POS_PAY_NOW",
      entityType: "Order",
      entityId: order.id,
      metadata: { code: order.code, total: order.total, paymentMethod, paidAmount: tender.paidAmount, changeAmount: tender.changeAmount }
    });

    return apiSuccess(
      {
        order: serializeOrder(order),
        transactionId: order.transaction?.id,
        receipt: {
          paperSize: outlet.receiptPaperSize,
          autoPrint: outlet.receiptAutoPrint
        }
      },
      201
    );
  } catch (error) {
    if (error instanceof OrderCalculationError) {
      return jsonOrderCalculationError(error);
    }

    if (error instanceof OrderSettlementError) {
      if (error.code === "PRODUCT_NOT_FOUND") {
        return jsonError("Produk order tidak ditemukan untuk outlet ini.", 404);
      }

      if (error.code === "PAYMENT_UNDERPAID") {
        return jsonError("Nominal pembayaran kurang.", 400);
      }

      if (error.code === "ORDER_ALREADY_PAID") {
        return jsonError("Order sudah dibayar.", 409);
      }

      return jsonError(error.message, 400);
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
      console.error("POS checkout failed:", error);
    }
    return jsonError("Checkout POS tidak valid.");
  }
}

function getTenderedAmount(body: { paidAmount?: number; tenderedAmount?: number }) {
  return body.paidAmount ?? body.tenderedAmount;
}

function resolveTenderedAmount(paymentMethod: PaymentMethod, total: number, tenderedAmount?: number) {
  const paidAmount = Math.max(0, Math.trunc(tenderedAmount ?? total));
  if (paymentMethod === PaymentMethod.CASH && paidAmount < total) {
    return { ok: false as const };
  }

  return {
    ok: true as const,
    paidAmount,
    changeAmount: Math.max(0, paidAmount - total)
  };
}
