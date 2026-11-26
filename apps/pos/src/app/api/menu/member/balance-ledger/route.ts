import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireMemberAccess, serializeMemberBalanceLedger } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const outletSlug = url.searchParams.get("outletSlug")?.trim();
  const limited = checkRateLimit({
    key: rateLimitKey("menu-member-balance-ledger", outletSlug || "unknown", getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  try {
    const access = await requireMemberAccess(request, outletSlug);
    if (!access.ok) return access.response;

    const ledger = await prisma.customerMemberBalanceLedger.findMany({
      where: {
        memberId: access.member.id,
        outletId: access.member.outletId
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return apiSuccess({
      ledger: ledger.map(serializeMemberBalanceLedger)
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member balance ledger failed:", error);
    }

    return jsonError("Riwayat saldo member belum bisa dimuat.", 500);
  }
}
