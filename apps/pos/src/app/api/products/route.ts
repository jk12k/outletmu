import { ProductAvailability, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  stringValue,
  validateJsonBody
} from "@/lib/api-utils";
import { productCreateSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  findProductForResponse,
  isInvalidCompareAtPrice,
  normalizeBadges,
  normalizeCompareAtPrice,
  normalizeInt,
  normalizeOptionPresets,
  normalizeProductOptions,
  normalizeSku,
  replaceProductOptions,
  syncOptionPresets,
} from "@/lib/product-api";
import { serializeCategory, serializeProduct } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) return auth.response;
  const includeCost = auth.user.role === Role.ADMIN || auth.user.role === Role.OWNER || auth.user.role === Role.MANAGER;

  try {
    const [categories, products] = await Promise.all([
      prisma.category.findMany({
        where: { outletId: auth.user.outletId, isActive: true },
        orderBy: { sortOrder: "asc" }
      }),
      prisma.product.findMany({
        where: {
          outletId: auth.user.outletId,
          availability: { not: "HIDDEN" }
        },
        orderBy: [{ categoryId: "asc" }, { name: "asc" }],
        include: {
          options: {
            orderBy: { sortOrder: "asc" },
            include: { values: { orderBy: { sortOrder: "asc" } } }
          }
        }
      })
    ]);

    return apiSuccess({
      categories: categories.map(serializeCategory),
      products: products.map((product) => serializeProduct(product, { includeCost }))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat produk.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(request, productCreateSchema, { exposeValidationDetails: true });
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const name = body.name;
  const categoryId = body.categoryId;
  const price = normalizeInt(body.price, 0);
  if (isInvalidCompareAtPrice(body.compareAtPrice, price)) {
    return jsonError("Harga sebelum promo harus lebih besar dari harga jual.", 400);
  }

  const compareAtPrice = normalizeCompareAtPrice(body.compareAtPrice, price);
  const cost = normalizeInt(body.costPrice ?? body.cost, 0);
  const sku = normalizeSku(body.sku || name);
  const availability = body.soldOut ? ProductAvailability.SOLD_OUT : ProductAvailability.AVAILABLE;
  const badges = normalizeBadges(body as Record<string, unknown>);
  const image = stringValue(body.image) || stringValue(body.imageUrl) || null;
  const customOptionsInput = body.options ?? body.optionGroups;

  try {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, outletId: auth.user.outletId, isActive: true }
    });

    if (!category) return jsonError("Kategori tidak ditemukan.", 404);

    const product = await prisma.$transaction(async (tx) => {
      const createdProduct = await tx.product.create({
        data: {
          outletId: auth.user.outletId,
          categoryId,
          name,
          description: stringValue(body.description),
          price,
          compareAtPrice,
          cost,
          image,
          badges,
          availability,
          stock: normalizeInt(body.stock, 0),
          lowStockThreshold: normalizeInt(body.lowStockThreshold, 5),
          sku,
          isActive: typeof body.isActive === "boolean" ? body.isActive : true
        }
      });

      if (customOptionsInput !== undefined) {
        await replaceProductOptions(tx, createdProduct.id, normalizeProductOptions(customOptionsInput));
      }

      return createdProduct;
    });

    if (customOptionsInput === undefined) {
      await syncOptionPresets(product.id, normalizeOptionPresets(body.optionPresets));
    }

    const created = await findProductForResponse(product.id, auth.user.outletId);
    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "PRODUCT_CREATE",
      entityType: "Product",
      entityId: product.id,
      metadata: { name: product.name, sku: product.sku, costProvided: body.cost !== undefined || body.costPrice !== undefined }
    });

    return apiSuccess({ product: created ? serializeProduct(created, { includeCost: true }) : null }, 201);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menambahkan produk. Pastikan SKU belum dipakai.", 500);
  }
}
