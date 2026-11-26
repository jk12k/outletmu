import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { serializeMemberProfile } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q")?.trim();
  const query = rawQuery && rawQuery.length >= 2 ? rawQuery : undefined;

  try {
    const members = await prisma.customerMember.findMany({
      where: {
        outletId: auth.user.outletId,
        isActive: true,
        deletedAt: null,
        role: Role.MEMBER,
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" as const } },
                { email: { contains: query, mode: "insensitive" as const } },
                { phone: { contains: query, mode: "insensitive" as const } }
              ]
            }
          : {})
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        balance: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            orders: true,
            balanceLedgers: true,
            topUpTransactions: true
          }
        }
      }
    });

    return apiSuccess({
      members: members.map((member) => ({
        ...serializeMemberProfile(member),
        orderCount: member._count.orders,
        ledgerCount: member._count.balanceLedgers,
        topUpCount: member._count.topUpTransactions
      }))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Members list failed:", error);
    }

    return jsonError("Gagal memuat member.", 500);
  }
}
