import productImageData from "@/data/product-images.json";

type ProductImageInput = {
  image?: string | null;
  imageUrl?: string | null;
  sku?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  category?: string | null;
  name?: string | null;
};

type ProductImageCategory = keyof typeof productImageData.categoryPlaceholders;

export const productImagePlaceholders = productImageData.categoryPlaceholders;
export const productImagePlaceholder = productImageData.defaultPlaceholder;
export const stableProductImageBySku = productImageData.skuImages;
export const featuredProductSkus = productImageData.landingCollections.featuredProducts;
export const bestSellerProductSkus = productImageData.landingCollections.bestSellerProducts;
export const signatureProductSkus = productImageData.landingCollections.signatureProducts;

export function resolveProductImage(product: ProductImageInput) {
  return product.imageUrl?.trim() || product.image?.trim() || resolveProductPlaceholder(product);
}

export function resolveProductPlaceholder(product: ProductImageInput) {
  const category = getProductImageCategory(product);
  return category ? productImageData.categoryPlaceholders[category] : productImageData.defaultPlaceholder;
}

export function getStableProductImageBySku(sku?: string | null) {
  if (!sku) return "";
  const directSku = sku.trim().toUpperCase();
  return (
    stableProductImageBySku[directSku as keyof typeof stableProductImageBySku] ??
    stableProductImageBySku[normalizeSku(sku) as keyof typeof stableProductImageBySku] ??
    ""
  );
}

export function shouldUnoptimizeProductImage(imageUrl: string) {
  return imageUrl.startsWith("/uploads/products/") || imageUrl.endsWith(".svg");
}

export function getLandingProductCollections<T extends ProductImageInput>(products: T[]) {
  return {
    featuredProducts: pickProductsBySku(products, featuredProductSkus).map(withResolvedImage),
    bestSellerProducts: pickProductsBySku(products, bestSellerProductSkus).map(withResolvedImage),
    signatureProducts: pickProductsBySku(products, signatureProductSkus).map(withResolvedImage)
  };
}

function pickProductsBySku<T extends ProductImageInput>(products: T[], skus: readonly string[]) {
  const productBySku = new Map(products.map((product) => [normalizeSku(product.sku), product]));
  return skus.map((sku) => productBySku.get(normalizeSku(sku))).filter((product): product is T => Boolean(product));
}

function withResolvedImage<T extends ProductImageInput>(product: T) {
  return {
    ...product,
    imageUrl: resolveProductImage(product)
  };
}

function getProductImageCategory(product: ProductImageInput): ProductImageCategory | null {
  const source = [product.categoryName, product.category, product.categoryId, product.sku, product.name]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (source.includes("coffee") || source.includes("kopi") || source.includes("cof-") || source.includes("cof_")) return "coffee";
  if (source.includes("non") || source.includes("tea") || source.includes("drink") || source.includes("nco-") || source.includes("nco_")) {
    return "nonCoffee";
  }
  if (
    source.includes("snack") ||
    source.includes("dessert") ||
    source.includes("snk-") ||
    source.includes("snk_") ||
    source.includes("dst-") ||
    source.includes("dst_")
  ) {
    return "snack";
  }
  if (
    source.includes("food") ||
    source.includes("makanan") ||
    source.includes("main") ||
    source.includes("foo-") ||
    source.includes("foo_")
  ) {
    return "food";
  }

  return null;
}

function normalizeSku(sku?: string | null) {
  return sku?.trim().toUpperCase().replaceAll("_", "-") ?? "";
}
