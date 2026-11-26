import { Badge } from "@/components/ui/badge";
import { getProductPromo } from "@/lib/product-display";
import { cn, formatCurrency } from "@/lib/utils";

type ProductPriceProduct = {
  price: number;
  compareAtPrice?: number | null;
  badges?: string[];
};

type ProductPriceProps = {
  product: ProductPriceProduct;
  size?: "sm" | "md" | "lg";
  align?: "left" | "right";
  showBadge?: boolean;
  showSavings?: boolean;
  className?: string;
};

const priceSizeClass = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg"
};

export function ProductPrice({
  product,
  size = "md",
  align = "left",
  showBadge = false,
  showSavings = true,
  className
}: ProductPriceProps) {
  const promo = getProductPromo(product);

  return (
    <div className={cn("min-w-0", align === "right" ? "text-right" : "text-left", className)}>
      <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", align === "right" ? "justify-end" : "justify-start")}>
        {promo.active ? (
          <span className="text-xs font-semibold text-muted-foreground line-through decoration-muted-foreground/70 tabular-nums">
            {formatCurrency(promo.compareAtPrice ?? product.price)}
          </span>
        ) : null}
        {showBadge && promo.hasPromoBadge ? (
          <Badge variant="outline" className="border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-700 dark:text-amber-200">
            Promo
          </Badge>
        ) : null}
      </div>
      <div className={cn("mt-0.5 font-bold leading-tight text-primary tabular-nums", priceSizeClass[size])}>
        {formatCurrency(product.price)}
      </div>
      {promo.active && showSavings ? (
        <div className={cn("mt-1 flex", align === "right" ? "justify-end" : "justify-start")}>
          <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold leading-5 text-success">
            Hemat {formatCurrency(promo.saving)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
