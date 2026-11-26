import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeStockLog } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  try {
    const logs = await prisma.stockLog.findMany({
      where: { outletId: auth.user.outletId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        product: { select: { name: true } },
        createdBy: { select: { name: true } }
      }
    });

    return apiSuccess({ logs: logs.map(serializeStockLog) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat log stok.", 500);
  }
}
