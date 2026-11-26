import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  generateUniqueTableToken,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { tableCreateSchema } from "@/lib/api-validation";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { buildTableMenuUrl } from "@/lib/qr";
import { serializeTable } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) return auth.response;

  try {
    const tables = await prisma.outletTable.findMany({
      where: { outletId: auth.user.outletId },
      orderBy: [{ number: "asc" }]
    });

    return apiSuccess({
      tables: tables.map((table) => ({
        ...serializeTable(table),
        qrLink: buildTableMenuUrl(auth.user.outletSlug, table.token)
      }))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat daftar meja.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(request, tableCreateSchema);
  if (!parsed.ok) return parsed.response;

  const { name, number, capacity, area, isActive } = parsed.data;

  try {
    const token = await generateUniqueTableToken();
    const table = await prisma.outletTable.create({
      data: {
        outletId: auth.user.outletId,
        number,
        name,
        capacity,
        area,
        token,
        isActive
      }
    });

    return apiSuccess(
      {
        table: {
          ...serializeTable(table),
          qrLink: buildTableMenuUrl(auth.user.outletSlug, table.token)
        }
      },
      201
    );
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Nomor meja sudah dipakai di outlet ini.");
  }
}
