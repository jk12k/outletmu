import { Role, StockLogType } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { inventoryWasteSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeProduct, serializeStockLog } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(request, inventoryWasteSchema);
  if (!parsed.ok) return parsed.response;

  const { productId, quantity, note } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, outletId: auth.user.outletId },
        include: {
          options: {
            orderBy: { sortOrder: "asc" },
            include: { values: { orderBy: { sortOrder: "asc" } } }
          }
        }
      });

      if (!product) throw new Error("PRODUCT_NOT_FOUND");
      if (product.stock < quantity) throw new Error("INSUFFICIENT_STOCK");

      const newStock = product.stock - quantity;
      const updatedProduct = await tx.product.update({
        where: { id: product.id },
        data: { stock: newStock },
        include: {
          options: {
            orderBy: { sortOrder: "asc" },
            include: { values: { orderBy: { sortOrder: "asc" } } }
          }
        }
      });

      const log = await tx.stockLog.create({
        data: {
          outletId: auth.user.outletId,
          productId: product.id,
          type: StockLogType.WASTE,
          quantity: -quantity,
          previousStock: product.stock,
          newStock,
          note,
          createdById: auth.user.id
        },
        include: {
          product: { select: { name: true } },
          createdBy: { select: { name: true } }
        }
      });

      return { product: updatedProduct, log };
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "INVENTORY_WASTE",
      entityType: "Product",
      entityId: productId,
      metadata: { quantity, note }
    });

    return apiSuccess({
      product: serializeProduct(result.product, { includeCost: true }),
      log: serializeStockLog(result.log)
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "PRODUCT_NOT_FOUND") return jsonError("Produk tidak ditemukan.", 404);
      if (error.message === "INSUFFICIENT_STOCK") return jsonError("Stok tidak cukup untuk waste.", 400);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal mencatat waste.", 500);
  }
}
