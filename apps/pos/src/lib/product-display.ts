export function formatProductBadgeLabel(value: string) {
  const normalized = normalizeBadgeText(value);
  const knownLabels: Record<string, string> = {
    "best seller": "Best Seller",
    bestseller: "Best Seller",
    new: "New",
    promo: "Promo",
    recommended: "Recommended",
    limited: "Limited",
    "paket hemat": "Paket Hemat",
    favorit: "Favorit",
    favorite: "Favorit",
    spicy: "Spicy",
    signature: "Signature"
  };

  return knownLabels[normalized] ?? value.trim();
}

export function isBestSellerBadge(value: string) {
  const normalized = normalizeBadgeText(value);
  return normalized === "best seller" || normalized === "bestseller";
}

export function isPromoBadge(value: string) {
  const normalized = normalizeBadgeText(value);
  return normalized === "promo" || normalized === "paket hemat";
}

export function getProductPromo(product: { price: number; compareAtPrice?: number | null; badges?: string[] }) {
  const compareAtPrice = product.compareAtPrice ?? null;
  const hasPromoBadge = (product.badges ?? []).some(isPromoBadge);
  const hasDiscountPrice = typeof compareAtPrice === "number" && compareAtPrice > product.price;

  return {
    active: hasDiscountPrice,
    hasPromoBadge: hasPromoBadge || hasDiscountPrice,
    compareAtPrice: hasDiscountPrice ? compareAtPrice : null,
    price: product.price,
    saving: hasDiscountPrice ? compareAtPrice - product.price : 0
  };
}

export function productBadgeToneClass(value: string) {
  const normalized = normalizeBadgeText(value);

  if (normalized === "best seller" || normalized === "recommended" || normalized === "favorit") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200";
  }

  if (normalized === "new" || normalized === "limited") {
    return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200";
  }

  if (normalized === "promo" || normalized === "paket hemat") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200";
  }

  if (normalized === "spicy") {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200";
  }

  return "border-border bg-secondary/70 text-foreground dark:border-white/10 dark:bg-white/[0.06]";
}

export function normalizeBadgeText(value: string) {
  return value.trim().toLowerCase().replaceAll("-", " ").replaceAll(/[^a-z0-9\s]+/g, "").replaceAll(/\s+/g, " ");
}
