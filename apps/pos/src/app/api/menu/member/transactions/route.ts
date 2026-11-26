import { PaymentStatus, TransactionStatus } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireMemberAccess } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeTransaction } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const outletSlug = url.searchParams.get("outletSlug")?.trim();
  const limited = checkRateLimit({
    key: rateLimitKey("menu-member-transactions", outletSlug || "unknown", getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  try {
    const access = await requireMemberAccess(request, outletSlug);
    if (!access.ok) return access.response;

    const transactions = await prisma.transaction.findMany({
      where: {
        outletId: access.member.outletId,
        status: TransactionStatus.SUCCESS,
        order: {
          paymentStatus: PaymentStatus.PAID,
          customerMemberId: access.member.id
        }
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 50,
      include: transactionInclude
    });

    const cashiers = await prisma.user.findMany({
      where: {
        id: {
          in: transactions.map((transaction) => transaction.cashierId).filter(Boolean) as string[]
        }
      },
      select: { id: true, name: true, email: true }
    });
    const cashierById = new Map(cashiers.map((cashier) => [cashier.id, cashier]));

    return apiSuccess({
      transactions: transactions.map((transaction) =>
        serializeTransaction(transaction, transaction.cashierId ? cashierById.get(transaction.cashierId) : null)
      )
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member transactions failed:", error);
    }

    return jsonError("Riwayat transaksi member belum bisa dimuat.", 500);
  }
}
