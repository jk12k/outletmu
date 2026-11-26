import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeAuditLog } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();

  try {
    const logs = await prisma.auditLog.findMany({
      where: {
        outletId: auth.user.outletId,
        ...(q
          ? {
              OR: [
                { action: { contains: q, mode: "insensitive" } },
                { entityType: { contains: q, mode: "insensitive" } },
                { entityId: { contains: q, mode: "insensitive" } },
                { message: { contains: q, mode: "insensitive" } }
              ]
            }
          : {})
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { name: true, email: true } } }
    });

    return apiSuccess({ logs: logs.map(serializeAuditLog) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat audit log.", 500);
  }
}
