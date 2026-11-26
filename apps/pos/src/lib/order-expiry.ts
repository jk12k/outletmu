import { OrderSource, OrderStatus, PaymentStatus, type Order, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const PAYMENT_EXPIRED_REASON = "Payment expired";
export const PAYMENT_EXPIRED_CUSTOMER_MESSAGE = "Waktu pembayaran habis. Silakan buat pesanan ulang.";

const terminalStatuses: OrderStatus[] = [OrderStatus.CANCELLED, OrderStatus.COMPLETED];

type PendingPaymentOrder = Pick<
  Order,
  "id" | "source" | "status" | "paymentStatus" | "mockPaymentToken" | "mockPaymentScannedAt" | "mockPaymentExpiresAt" | "notes"
>;

export function confirmedOrLegacyOrderFilter(): Prisma.OrderWhereInput {
  return {
    OR: [
      { source: { not: OrderSource.QR_TABLE } },
      { mockPaymentToken: null },
      { mockPaymentScannedAt: { not: null } }
    ]
  };
}

export function isStalePendingPaymentOrder(order: PendingPaymentOrder, now = new Date()) {
  return (
    order.source === OrderSource.QR_TABLE &&
    order.paymentStatus === PaymentStatus.UNPAID &&
    Boolean(order.mockPaymentToken) &&
    !order.mockPaymentScannedAt &&
    !terminalStatuses.includes(order.status) &&
    (!order.mockPaymentExpiresAt || order.mockPaymentExpiresAt.getTime() <= now.getTime())
  );
}

export async function expirePendingPaymentOrder(order: PendingPaymentOrder, now = new Date()) {
  if (!isStalePendingPaymentOrder(order, now)) {
    return false;
  }

  await prisma.order.update({
    where: { id: order.id },
    data: {
      status: OrderStatus.CANCELLED,
      notes: appendPaymentExpiredReason(order.notes)
    }
  });

  return true;
}

export async function expireStalePendingOrders(outletId?: string) {
  const now = new Date();
  const orders = await prisma.order.findMany({
    where: {
      ...(outletId ? { outletId } : {}),
      source: OrderSource.QR_TABLE,
      paymentStatus: PaymentStatus.UNPAID,
      mockPaymentToken: { not: null },
      mockPaymentScannedAt: null,
      mockPaymentExpiresAt: { lt: now },
      status: { notIn: terminalStatuses }
    },
    select: {
      id: true,
      notes: true
    }
  });

  if (!orders.length) {
    return { count: 0 };
  }

  await prisma.$transaction(
    orders.map((order) =>
      prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          notes: appendPaymentExpiredReason(order.notes)
        }
      })
    )
  );

  return { count: orders.length };
}

function appendPaymentExpiredReason(notes: string | null) {
  if (!notes?.trim()) return PAYMENT_EXPIRED_REASON;
  if (notes.includes(PAYMENT_EXPIRED_REASON)) return notes;
  return `${notes}\n${PAYMENT_EXPIRED_REASON}`;
}
