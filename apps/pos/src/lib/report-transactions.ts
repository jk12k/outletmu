import { PaymentStatus, Prisma, TransactionStatus } from "@prisma/client";

export function buildPaidSuccessTransactionWhere({
  outletId,
  start,
  end
}: {
  outletId: string;
  start: Date;
  end: Date;
}): Prisma.TransactionWhereInput {
  return {
    outletId,
    status: TransactionStatus.SUCCESS,
    order: { paymentStatus: PaymentStatus.PAID },
    OR: [
      { paidAt: { gte: start, lt: end } },
      { paidAt: null, createdAt: { gte: start, lt: end } }
    ]
  };
}

export function getTransactionReportDate(transaction: { paidAt: Date | null; createdAt: Date }) {
  return transaction.paidAt ?? transaction.createdAt;
}

export function sumOrderItemCost(items: Array<{ unitCost?: number | null; totalCost?: number | null; quantity: number }>) {
  return items.reduce((sum, item) => {
    const totalCost = item.totalCost ?? Math.max(0, item.unitCost ?? 0) * item.quantity;
    return sum + Math.max(0, totalCost);
  }, 0);
}
