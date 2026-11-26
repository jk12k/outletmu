import { randomBytes } from "crypto";
import { OrderSource, OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import {
  PAYMENT_EXPIRED_CUSTOMER_MESSAGE,
  expirePendingPaymentOrder
} from "@/lib/order-expiry";
import { OrderSettlementError, settlePaidOrder } from "@/lib/order-settlement";
import { prisma } from "@/lib/prisma";

export const MOCK_PAYMENT_TTL_MINUTES = 10;

export const mockPaymentOrderInclude = {
  transaction: { select: { id: true, receiptToken: true } },
  table: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { modifiers: true }
  }
};

export function generateMockPaymentToken() {
  return randomBytes(32).toString("base64url");
}

export async function generateUniqueMockPaymentToken() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const token = generateMockPaymentToken();
    const existing = await prisma.order.findUnique({ where: { mockPaymentToken: token } });
    if (!existing) return token;
  }

  throw new Error("Gagal membuat token pembayaran demo unik.");
}

export function createMockPaymentExpiresAt(baseDate = new Date()) {
  return new Date(baseDate.getTime() + MOCK_PAYMENT_TTL_MINUTES * 60 * 1000);
}

export function buildMockPaymentConfirmUrl(requestUrl: string, token: string) {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin = configuredBaseUrl ? configuredBaseUrl.replace(/\/$/, "") : new URL(requestUrl).origin;
  return `${origin}/payment/mock/confirm?token=${encodeURIComponent(token)}`;
}

export function normalizeMockPaymentToken(token: unknown) {
  if (typeof token !== "string") return "";
  const trimmed = token.trim();
  if (trimmed.length < 32 || trimmed.length > 160) return "";
  return trimmed;
}

export async function getMockPaymentStatus(tokenInput: unknown) {
  const token = normalizeMockPaymentToken(tokenInput);
  if (!token) {
    return { ok: false as const, status: "INVALID" as const, message: "Token QR demo tidak valid." };
  }

  const order = await prisma.order.findUnique({
    where: { mockPaymentToken: token },
    include: mockPaymentOrderInclude
  });

  if (!order || order.source !== OrderSource.QR_TABLE) {
    return { ok: false as const, status: "INVALID" as const, message: "Token QR demo tidak ditemukan." };
  }

  if (order.mockPaymentScannedAt) {
    return { ok: true as const, status: "CONFIRMED" as const, order };
  }

  const now = new Date();
  if (!order.mockPaymentExpiresAt || order.mockPaymentExpiresAt.getTime() <= now.getTime()) {
    const expired = await expirePendingPaymentOrder(order, now);
    if (!expired) {
      return { ok: true as const, status: "EXPIRED" as const, order };
    }

    const expiredOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: mockPaymentOrderInclude
    });

    return { ok: true as const, status: "EXPIRED" as const, order: expiredOrder ?? order };
  }

  return { ok: true as const, status: "WAITING_SCAN" as const, order };
}

export async function confirmMockPaymentToken(tokenInput: unknown) {
  const status = await getMockPaymentStatus(tokenInput);

  if (!status.ok) {
    return { ok: false as const, status: "INVALID" as const, message: status.message };
  }

  if (status.status === "CONFIRMED") {
    return { ok: true as const, status: "CONFIRMED" as const, order: status.order };
  }

  if (status.status === "EXPIRED") {
    return { ok: false as const, status: "EXPIRED" as const, message: PAYMENT_EXPIRED_CUSTOMER_MESSAGE };
  }

  try {
    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const confirmed = await tx.order.updateMany({
        where: {
          id: status.order.id,
          outletId: status.order.outletId,
          source: OrderSource.QR_TABLE,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.COMPLETED] },
          paymentStatus: PaymentStatus.UNPAID,
          mockPaymentToken: { not: null },
          mockPaymentScannedAt: null,
          mockPaymentExpiresAt: { gt: now }
        },
        data: {
          paymentMethod: PaymentMethod.QRIS,
          mockPaymentScannedAt: now
        }
      });

      if (confirmed.count !== 1) {
        throw new Error("MOCK_PAYMENT_NOT_PENDING");
      }

      return settlePaidOrder(tx, {
        orderId: status.order.id,
        outletId: status.order.outletId,
        paymentMethod: PaymentMethod.QRIS,
        nextStatus: OrderStatus.WAITING
      });
    });

    return { ok: true as const, status: "CONFIRMED" as const, order: updated };
  } catch (error) {
    if (error instanceof Error && error.message === "MOCK_PAYMENT_NOT_PENDING") {
      const refreshed = await getMockPaymentStatus(tokenInput);
      if (refreshed.ok && refreshed.status === "CONFIRMED") {
        return { ok: true as const, status: "CONFIRMED" as const, order: refreshed.order };
      }

      return { ok: false as const, status: "EXPIRED" as const, message: PAYMENT_EXPIRED_CUSTOMER_MESSAGE };
    }

    if (error instanceof OrderSettlementError && error.code === "ORDER_ALREADY_PAID") {
      const refreshed = await getMockPaymentStatus(tokenInput);
      if (refreshed.ok && refreshed.status === "CONFIRMED") {
        return { ok: true as const, status: "CONFIRMED" as const, order: refreshed.order };
      }
    }

    throw error;
  }
}
