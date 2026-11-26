import { ProductAvailability, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  stringValue,
  validateJsonBody
} from "@/lib/api-utils";
import { productPatchSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { requireRecentReauth } from "@/lib/reauth-token";
import { canDelete, canEditProduct, destructiveActionAccessMessage } from "@/lib/role-permissions";
import {
  findProductForResponse,
  isInvalidCompareAtPrice,
  normalizeAvailability,
  normalizeBadges,
  normalizeCompareAtPrice,
  normalizeInt,
  normalizeOptionPresets,
  normalizeProductOptions,
  normalizeSku,
  replaceProductOptions,
  syncOptionPresets,
} from "@/lib/product-api";
import { serializeProduct } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  if (!canEditProduct(auth.user.role)) return jsonError(destructiveActionAccessMessage, 403);

  const { id } = await context.params;
  const parsed = await validateJsonBody(request, productPatchSchema, { exposeValidationDetails: true });
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const customOptionsInput = body.options ?? body.optionGroups;

  try {
    const existing = await prisma.product.findFirst({
      where: { id, outletId: auth.user.outletId, availability: { not: ProductAvailability.HIDDEN } }
    });

    if (!existing) return jsonError("Produk tidak ditemukan.", 404);

    if (body.categoryId !== undefined) {
      const category = await prisma.category.findFirst({
        where: { id: stringValue(body.categoryId), outletId: auth.user.outletId, isActive: true }
      });
      if (!category) return jsonError("Kategori tidak ditemukan.", 404);
    }

    const nextCost =
      body.cost !== undefined || body.costPrice !== undefined ? normalizeInt(body.costPrice ?? body.cost, existing.cost) : existing.cost;
    const nextPrice = body.price !== undefined ? normalizeInt(body.price, existing.price) : existing.price;
    if (isInvalidCompareAtPrice(body.compareAtPrice, nextPrice)) {
      return jsonError("Harga sebelum promo harus lebih besar dari harga jual.", 400);
    }

    const nextCompareAtPrice =
      body.compareAtPrice !== undefined ? normalizeCompareAtPrice(body.compareAtPrice, nextPrice) : existing.compareAtPrice;
    const changedFields = [
      body.name !== undefined ? "name" : null,
      body.categoryId !== undefined ? "categoryId" : null,
      body.sku !== undefined ? "sku" : null,
      body.description !== undefined ? "description" : null,
      body.price !== undefined ? "price" : null,
      body.compareAtPrice !== undefined ? "compareAtPrice" : null,
      body.cost !== undefined || body.costPrice !== undefined ? "cost" : null,
      body.image !== undefined || body.imageUrl !== undefined ? "image" : null,
      body.stock !== undefined ? "stock" : null,
      body.lowStockThreshold !== undefined ? "lowStockThreshold" : null,
      body.badges !== undefined || body.bestSeller !== undefined || body.newBadge !== undefined ? "badges" : null,
      body.availability !== undefined || typeof body.soldOut === "boolean" ? "availability" : null,
      typeof body.isActive === "boolean" ? "isActive" : null,
      customOptionsInput !== undefined || body.optionPresets !== undefined ? "options" : null
    ].filter(Boolean);

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: stringValue(body.name) || existing.name } : {}),
          ...(body.categoryId !== undefined ? { categoryId: stringValue(body.categoryId) } : {}),
          ...(body.sku !== undefined ? { sku: normalizeSku(stringValue(body.sku) || existing.sku) } : {}),
          ...(body.description !== undefined ? { description: stringValue(body.description) } : {}),
          ...(body.price !== undefined ? { price: nextPrice } : {}),
          ...(body.compareAtPrice !== undefined ? { compareAtPrice: nextCompareAtPrice } : {}),
          ...(body.cost !== undefined || body.costPrice !== undefined ? { cost: nextCost } : {}),
          ...(body.image !== undefined || body.imageUrl !== undefined ? { image: stringValue(body.image ?? body.imageUrl) || null } : {}),
          ...(body.stock !== undefined ? { stock: normalizeInt(body.stock, existing.stock) } : {}),
          ...(body.lowStockThreshold !== undefined
            ? { lowStockThreshold: normalizeInt(body.lowStockThreshold, existing.lowStockThreshold) }
            : {}),
          ...(body.badges !== undefined || body.bestSeller !== undefined || body.newBadge !== undefined
            ? { badges: normalizeBadges(body as Record<string, unknown>) }
            : {}),
          ...(body.availability !== undefined
            ? { availability: normalizeAvailability(body.availability, existing.availability) }
            : {}),
          ...(typeof body.soldOut === "boolean"
            ? { availability: body.soldOut ? ProductAvailability.SOLD_OUT : ProductAvailability.AVAILABLE }
            : {}),
          ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {})
        }
      });

      if (customOptionsInput !== undefined) {
        await replaceProductOptions(tx, existing.id, normalizeProductOptions(customOptionsInput));
      }
    });

    if (customOptionsInput === undefined && body.optionPresets !== undefined) {
      await syncOptionPresets(existing.id, normalizeOptionPresets(body.optionPresets));
    }

    const product = await findProductForResponse(existing.id, auth.user.outletId);
    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "PRODUCT_UPDATE",
      entityType: "Product",
      entityId: existing.id,
      metadata: {
        fields: changedFields,
        costChanged: nextCost !== existing.cost
      }
    });

    return apiSuccess({ product: product ? serializeProduct(product, { includeCost: true }) : null });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menyimpan produk. Pastikan SKU belum dipakai.", 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  if (!canDelete(auth.user.role)) return jsonError(destructiveActionAccessMessage, 403);
  const reauth = requireRecentReauth(request, auth.user);
  if (!reauth.ok) return reauth.response;

  const { id } = await context.params;

  try {
    const existing = await prisma.product.findFirst({
      where: { id, outletId: auth.user.outletId, availability: { not: ProductAvailability.HIDDEN } }
    });

    if (!existing) return jsonError("Produk tidak ditemukan.", 404);

    await prisma.product.update({
      where: { id: existing.id },
      data: { availability: ProductAvailability.HIDDEN, isActive: false }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "PRODUCT_DELETE",
      entityType: "Product",
      entityId: existing.id,
      metadata: { name: existing.name, sku: existing.sku }
    });

    return apiSuccess({});
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menghapus produk.", 500);
  }
}
