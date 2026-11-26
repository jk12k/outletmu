import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeOutlet, serializeTransaction } from "@/lib/serializers";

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

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, outletId: auth.user.outletId },
      include: transactionInclude
    });

    if (!transaction) return jsonError("Transaksi tidak ditemukan.", 404);

    const [outlet, cashier] = await Promise.all([
      prisma.outlet.findUnique({ where: { id: auth.user.outletId } }),
      transaction.cashierId
        ? prisma.user.findUnique({
            where: { id: transaction.cashierId },
            select: { name: true, email: true }
          })
        : null
    ]);

    return apiSuccess({
      transaction: serializeTransaction(transaction, cashier),
      outlet: outlet ? serializeOutlet(outlet) : null
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat detail transaksi.", 500);
  }
}
