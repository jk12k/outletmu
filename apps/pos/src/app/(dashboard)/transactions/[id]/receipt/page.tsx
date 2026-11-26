import { notFound } from "next/navigation";
import { Role, TransactionStatus } from "@prisma/client";
import { ReceiptDocument } from "@/components/transactions/receipt-document";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeOutlet, serializeTransaction } from "@/lib/serializers";
import type { Transaction } from "@/types/outletmu";

export const dynamic = "force-dynamic";

type ReceiptPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
};

export default async function TransactionReceiptPage({ params, searchParams }: ReceiptPageProps) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) notFound();

  const { id } = await params;
  const { print } = await searchParams;
  const transaction = await prisma.transaction.findFirst({
    where: { id, outletId: auth.user.outletId, status: TransactionStatus.SUCCESS },
    include: {
      order: {
        include: {
          table: true,
          items: {
            orderBy: { createdAt: "asc" },
            include: { modifiers: true }
          }
        }
      }
    }
  });

  if (!transaction) notFound();

  const [outlet, cashier] = await Promise.all([
    prisma.outlet.findUnique({ where: { id: auth.user.outletId } }),
    transaction.cashierId
      ? prisma.user.findUnique({
          where: { id: transaction.cashierId },
          select: { name: true, email: true }
        })
      : null
  ]);

  if (!outlet) notFound();

  await writeAuditLog({
    outletId: auth.user.outletId,
    userId: auth.user.id,
    action: "TRANSACTION_RECEIPT_VIEW",
    entityType: "Transaction",
    entityId: transaction.id,
    metadata: { orderCode: transaction.order.code }
  });

  return (
    <ReceiptDocument
      transaction={serializeTransaction(transaction, cashier) as Transaction}
      outlet={serializeOutlet(outlet)}
      initialPaper={outlet.receiptPaperSize === "80mm" ? "80" : "58"}
      autoPrint={print === "1"}
    />
  );
}
