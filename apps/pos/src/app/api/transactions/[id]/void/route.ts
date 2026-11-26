import { MemberBalanceLedgerType, PaymentMethod, PaymentStatus, Role, StockLogType, TransactionStatus } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { transactionVoidSchema } from "@/lib/api-validation";
import { truncateAuditText, writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { requireRecentReauth } from "@/lib/reauth-token";
import { canVoidTransaction, destructiveActionAccessMessage } from "@/lib/role-permissions";
import { serializeTransaction } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const transactionInclude = {
  order: {
    include: {
      table: true,
      items: {
        orderBy: { createdAt: "asc" as const },
        include: { modifiers: true }
      }
    }
  }
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  if (!canVoidTransaction(auth.user.role)) return jsonError(destructiveActionAccessMessage, 403);
  const reauth = requireRecentReauth(request, auth.user);
  if (!reauth.ok) return reauth.response;

  const { id } = await context.params;
  const parsed = await validateJsonBody(request, transactionVoidSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const transaction = await prisma.$transaction(async (tx) => {
      const current = await tx.transaction.findFirst({
        where: { id, outletId: auth.user.outletId },
        include: {
          order: {
            include: { items: true }
          }
        }
      });

      if (!current) throw new Error("TRANSACTION_NOT_FOUND");
      if (current.status !== TransactionStatus.SUCCESS) throw new Error("TRANSACTION_NOT_VOIDABLE");

      for (const item of current.order.items) {
        if (!item.productId) continue;
        const product = await tx.product.findFirst({
          where: { id: item.productId, outletId: auth.user.outletId },
          select: { id: true, stock: true }
        });
        if (!product) continue;

        const newStock = product.stock + item.quantity;
        await tx.product.update({
          where: { id: product.id },
          data: { stock: newStock }
        });
        await tx.stockLog.create({
          data: {
            outletId: auth.user.outletId,
            productId: product.id,
            type: StockLogType.IN,
            quantity: item.quantity,
            previousStock: product.stock,
            newStock,
            note: `VOID ${current.order.code}: ${parsed.data.reason}`,
            createdById: auth.user.id
          }
        });
      }

      await tx.order.update({
        where: { id: current.orderId },
        data: { paymentStatus: PaymentStatus.REFUNDED }
      });

      if (current.method === PaymentMethod.MEMBER_BALANCE) {
        const memberId = current.order.customerMemberId;
        if (!memberId) throw new Error("MEMBER_BALANCE_REFUND_FAILED");

        const refund = await tx.customerMember.updateMany({
          where: {
            id: memberId,
            outletId: auth.user.outletId,
            isActive: true,
            role: Role.MEMBER
          },
          data: {
            balance: { increment: current.amount }
          }
        });

        if (refund.count !== 1) throw new Error("MEMBER_BALANCE_REFUND_FAILED");

        const updatedMember = await tx.customerMember.findUnique({
          where: { id: memberId },
          select: { balance: true }
        });

        if (!updatedMember) throw new Error("MEMBER_BALANCE_REFUND_FAILED");

        await tx.customerMemberBalanceLedger.create({
          data: {
            memberId,
            outletId: auth.user.outletId,
            type: MemberBalanceLedgerType.REFUND,
            amount: current.amount,
            balanceBefore: updatedMember.balance - current.amount,
            balanceAfter: updatedMember.balance,
            referenceId: current.id,
            note: `Refund void ${current.order.code}`
          }
        });
      }

      return tx.transaction.update({
        where: { id: current.id },
        data: {
          status: TransactionStatus.REFUNDED,
          voidedAt: new Date(),
          voidReason: parsed.data.reason,
          voidedById: auth.user.id
        },
        include: transactionInclude
      });
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "TRANSACTION_VOID",
      entityType: "Transaction",
      entityId: transaction.id,
      message: `Void transaksi ${transaction.order.code}`,
      metadata: {
        transactionId: transaction.id,
        orderCode: transaction.order.code,
        total: transaction.amount,
        reason: truncateAuditText(parsed.data.reason, 180)
      }
    });

    const cashier = transaction.cashierId
      ? await prisma.user.findUnique({
          where: { id: transaction.cashierId },
          select: { name: true, email: true }
        })
      : null;

    return apiSuccess({ transaction: serializeTransaction(transaction, cashier) });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "TRANSACTION_NOT_FOUND") {
        return jsonError("Transaksi tidak ditemukan.", 404);
      }
      if (error.message === "TRANSACTION_NOT_VOIDABLE") {
        return jsonError("Transaksi ini tidak bisa di-void.", 400);
      }
      if (error.message === "MEMBER_BALANCE_REFUND_FAILED") {
        return jsonError("Refund Saldo Member untuk transaksi ini belum bisa diproses.", 400);
      }
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Void transaction failed:", error);
    }
    return jsonError("Gagal void transaksi.", 500);
  }
}
