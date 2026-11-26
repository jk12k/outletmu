import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { maskPhone, writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const memberHasBalanceMessage = "Member masih memiliki saldo. Kosongkan/refund saldo terlebih dahulu sebelum dihapus.";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("member-delete", auth.user.id, getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;

  try {
    const member = await prisma.customerMember.findFirst({
      where: {
        id,
        outletId: auth.user.outletId,
        role: Role.MEMBER,
        isActive: true
      },
      select: {
        id: true,
        phone: true,
        balance: true,
        _count: {
          select: {
            orders: true,
            balanceLedgers: true,
            topUpTransactions: true
          }
        }
      }
    });

    if (!member) return jsonError("Member tidak ditemukan.", 404);

    if (member.balance > 0) {
      return jsonError(memberHasBalanceMessage, 409);
    }

    const relationCount = member._count.orders + member._count.balanceLedgers + member._count.topUpTransactions;
    const action = relationCount > 0 ? "deactivated" : "deleted";

    if (action === "deactivated") {
      await prisma.customerMember.update({
        where: { id: member.id },
        data: {
          isActive: false,
          deletedAt: new Date()
        }
      });
    } else {
      await prisma.customerMember.delete({
        where: { id: member.id }
      });
    }

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: action === "deactivated" ? "MEMBER_DEACTIVATE" : "MEMBER_DELETE",
      entityType: "CustomerMember",
      entityId: member.id,
      metadata: {
        memberId: member.id,
        phoneMasked: maskPhone(member.phone),
        balance: member.balance,
        relationCount,
        orders: member._count.orders,
        balanceLedgers: member._count.balanceLedgers,
        topUpTransactions: member._count.topUpTransactions
      }
    });

    return apiSuccess({ action, memberId: member.id });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menonaktifkan member.", 500);
  }
}
