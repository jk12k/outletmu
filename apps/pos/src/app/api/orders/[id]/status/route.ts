import { OrderSource, OrderStatus, PaymentStatus, Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, validateJsonBody } from "@/lib/api-utils";
import { orderStatusPatchSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { expireStalePendingOrders } from "@/lib/order-expiry";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { canManageDestructiveActions, destructiveActionAccessMessage } from "@/lib/role-permissions";
import { serializeOrder } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const transitions: Record<OrderStatus, OrderStatus[]> = {
  WAITING: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  PROCESSING: [OrderStatus.READY, OrderStatus.CANCELLED],
  READY: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  COMPLETED: [],
  CANCELLED: []
};

const orderInclude = {
  transaction: { select: { id: true, receiptToken: true } },
  table: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { modifiers: true }
  }
};

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER, Role.KITCHEN]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("order-status", auth.user.id, getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;
  const parsed = await validateJsonBody(request, orderStatusPatchSchema);
  if (!parsed.ok) return parsed.response;

  const nextStatus = parsed.data.status;
  const requestedPaymentStatus = parsed.data.paymentStatus;
  const requestedPaymentMethod = parsed.data.paymentMethod;

  if (requestedPaymentStatus || requestedPaymentMethod) {
    return jsonError("Status pembayaran hanya boleh diubah lewat checkout/finalize pembayaran.", 400);
  }

  if (nextStatus === OrderStatus.CANCELLED && !canManageDestructiveActions(auth.user.role)) {
    return jsonError(destructiveActionAccessMessage, 403);
  }

  try {
    await expireStalePendingOrders(auth.user.outletId);

    const order = await prisma.order.findFirst({
      where: { id, outletId: auth.user.outletId }
    });

    if (!order) return jsonError("Order tidak ditemukan.", 404);

    if (
      nextStatus === OrderStatus.COMPLETED &&
      (order.status !== OrderStatus.READY || order.paymentStatus !== PaymentStatus.PAID)
    ) {
      return jsonError("Selesaikan order lewat action Bayar / Selesaikan.", 400);
    }

    if (
      order.source === OrderSource.QR_TABLE &&
      order.mockPaymentToken &&
      !order.mockPaymentScannedAt &&
      nextStatus !== OrderStatus.CANCELLED
    ) {
      return jsonError("Order QRIS Demo belum discan. Order belum boleh diproses kitchen.", 400);
    }

    if (nextStatus === OrderStatus.CANCELLED && order.paymentStatus === PaymentStatus.PAID) {
      return jsonError("Order yang sudah PAID tidak bisa dibatalkan dari status operasional.", 400);
    }

    if (auth.user.role === Role.KITCHEN) {
      if (!nextStatus || !isKitchenTransition(order.status, nextStatus)) {
        return jsonError("Kitchen hanya boleh mengubah order Menunggu ke Diproses atau Diproses ke Siap.", 403);
      }
    } else {
      if (nextStatus && nextStatus !== order.status && !canApplyTransition(order.status, nextStatus)) {
        return jsonError("Perubahan status tidak sesuai alur order.", 400);
      }
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        ...(nextStatus ? { status: nextStatus } : {})
      },
      include: orderInclude
    });

    if (nextStatus === OrderStatus.CANCELLED) {
      await writeAuditLog({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        action: "ORDER_CANCEL",
        entityType: "Order",
        entityId: order.id,
        metadata: { code: order.code, previousStatus: order.status }
      });
    }

    if (nextStatus && nextStatus !== order.status && nextStatus !== OrderStatus.CANCELLED) {
      await writeAuditLog({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        action: "ORDER_STATUS_UPDATE",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderId: order.id,
          orderCode: order.code,
          previousStatus: order.status,
          nextStatus
        }
      });
    }

    return apiSuccess({ order: serializeOrder(updated) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memperbarui status order.", 500);
  }
}

function canApplyTransition(current: OrderStatus, next: OrderStatus) {
  if (current === OrderStatus.COMPLETED || current === OrderStatus.CANCELLED) {
    return false;
  }

  return transitions[current].includes(next);
}

function isKitchenTransition(current: OrderStatus, next: OrderStatus) {
  return (
    (current === OrderStatus.WAITING && next === OrderStatus.PROCESSING) ||
    (current === OrderStatus.PROCESSING && next === OrderStatus.READY)
  );
}
