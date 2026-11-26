import { ProductAvailability, Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeProduct, serializeStockLog } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  try {
    const [products, logs] = await Promise.all([
      prisma.product.findMany({
        where: { outletId: auth.user.outletId, availability: { not: ProductAvailability.HIDDEN } },
        orderBy: [{ stock: "asc" }, { name: "asc" }],
        include: {
          options: {
            orderBy: { sortOrder: "asc" },
            include: { values: { orderBy: { sortOrder: "asc" } } }
          }
        }
      }),
      prisma.stockLog.findMany({
        where: { outletId: auth.user.outletId },
        orderBy: { createdAt: "desc" },
        take: 12,
        include: {
          product: { select: { name: true } },
          createdBy: { select: { name: true } }
        }
      })
    ]);

    return apiSuccess({
      items: products.map((product) => ({
        ...serializeProduct(product, { includeCost: true }),
        actualStock: product.stock,
        variance: 0,
        status:
          product.stock <= 0
            ? "habis"
            : product.stock <= product.lowStockThreshold
              ? "menipis"
              : "aman"
      })),
      logs: logs.map(serializeStockLog)
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat inventory.", 500);
  }
}
