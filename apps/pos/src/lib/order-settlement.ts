import { OrderStatus, PaymentMethod, PaymentStatus, Prisma, StockLogType, TransactionStatus } from "@prisma/client";
import { generateReceiptToken } from "@/lib/receipt-token";

const settledOrderInclude = {
  transaction: true,
  table: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { modifiers: true }
  }
};

export class OrderSettlementError extends Error {
  constructor(
    public readonly code: "ORDER_NOT_FOUND" | "PRODUCT_NOT_FOUND" | "ORDER_CANCELLED" | "ORDER_ALREADY_PAID" | "PAYMENT_UNDERPAID",
    message: string
  ) {
    super(message);
  }
}

export async function settlePaidOrder(
  tx: Prisma.TransactionClient,
  {
    orderId,
    outletId,
    cashierId,
    paymentMethod,
    nextStatus = OrderStatus.COMPLETED,
    paidAmount
  }: {
    orderId: string;
    outletId: string;
    cashierId?: string;
    paymentMethod: PaymentMethod;
    nextStatus?: OrderStatus;
    paidAmount?: number;
  }
) {
  const order = await tx.order.findFirst({
    where: { id: orderId, outletId },
    include: {
      items: true,
      transaction: true
    }
  });

  if (!order) {
    throw new OrderSettlementError("ORDER_NOT_FOUND", "Order tidak ditemukan.");
  }

  if (order.status === OrderStatus.CANCELLED) {
    throw new OrderSettlementError("ORDER_CANCELLED", "Order dibatalkan tidak bisa dibayar.");
  }

  if (!order.transaction) {
    const normalizedPaidAmount = Math.max(0, Math.trunc(paidAmount ?? order.total));
    if (paymentMethod === PaymentMethod.CASH && normalizedPaidAmount < order.total) {
      throw new OrderSettlementError("PAYMENT_UNDERPAID", "Nominal pembayaran kurang.");
    }

    try {
      await tx.transaction.create({
        data: {
          outletId,
          orderId: order.id,
          receiptToken: generateReceiptToken(),
          amount: order.total,
          paidAmount: normalizedPaidAmount,
          changeAmount: Math.max(0, normalizedPaidAmount - order.total),
          method: paymentMethod,
          status: TransactionStatus.SUCCESS,
          cashierId
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new OrderSettlementError("ORDER_ALREADY_PAID", "Order sudah dibayar.");
      }

      throw error;
    }

    for (const item of order.items) {
      if (!item.productId) continue;

      const product = await tx.product.findFirst({
        where: { id: item.productId, outletId },
        select: { id: true, stock: true, cost: true }
      });

      if (!product) {
        throw new OrderSettlementError("PRODUCT_NOT_FOUND", "Produk order tidak ditemukan.");
      }

      const unitCost = Math.max(0, product.cost ?? 0);
      await tx.orderItem.update({
        where: { id: item.id },
        data: {
          unitCost,
          totalCost: unitCost * item.quantity
        }
      });

      const newStock = Math.max(0, product.stock - item.quantity);

      await tx.product.update({
        where: { id: product.id },
        data: { stock: newStock }
      });

      await tx.stockLog.create({
        data: {
          outletId,
          productId: product.id,
          type: StockLogType.OUT,
          quantity: -item.quantity,
          previousStock: product.stock,
          newStock,
          note: `SALE ${order.code}`,
          createdById: cashierId
        }
      });
    }
  }

  return tx.order.update({
    where: { id: order.id },
    data: {
      status: nextStatus,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod
    },
    include: settledOrderInclude
  });
}

export { settledOrderInclude };
