import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  generateUniqueTableToken,
  isDatabaseUnavailableError,
  jsonError
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { buildTableMenuUrl } from "@/lib/qr";
import { serializeTable } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const existing = await prisma.outletTable.findFirst({
      where: { id, outletId: auth.user.outletId }
    });

    if (!existing) return jsonError("Meja tidak ditemukan.", 404);

    const token = await generateUniqueTableToken();
    const table = await prisma.outletTable.update({
      where: { id: existing.id },
      data: { token }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "TABLE_QR_REGENERATE",
      entityType: "OutletTable",
      entityId: existing.id,
      metadata: { number: existing.number }
    });

    return apiSuccess({
      table: {
        ...serializeTable(table),
        qrLink: buildTableMenuUrl(auth.user.outletSlug, table.token)
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal regenerate QR meja.", 500);
  }
}
