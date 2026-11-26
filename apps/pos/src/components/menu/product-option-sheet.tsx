"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Check, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { AnimatedSection } from "@/components/ui/animated-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductPrice } from "@/components/products/product-price";
import { resolveProductImage, shouldUnoptimizeProductImage } from "@/lib/product-image";
import { cn, formatCurrency } from "@/lib/utils";
import type { CartItem, CartItemModifier, Product, ProductOption } from "@/types/outletmu";

type ProductOptionSheetProps = {
  product: Product | null;
  open: boolean;
  contextLabel?: string;
  scrollMode?: "default" | "contained";
  onClose: () => void;
  onAdd: (item: CartItem) => void;
};

export function ProductOptionSheet({
  product,
  open,
  contextLabel = "Order item",
  scrollMode = "default",
  onClose,
  onAdd
}: ProductOptionSheetProps) {
  const [quantity, setQuantity] = useState(1);
  const [singleSelections, setSingleSelections] = useState<Record<string, string>>({});
  const [multipleSelections, setMultipleSelections] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [requiredNoticeOptionId, setRequiredNoticeOptionId] = useState("");

  useEffect(() => {
    if (!product || !open) return;

    const initialSingles: Record<string, string> = {};
    product.options?.forEach((option) => {
      if (option.required && option.type === "single" && !option.appliesWhen) {
        const firstAvailable = option.values.find((value) => value.available);
        if (firstAvailable) {
          initialSingles[option.id] = firstAvailable.id;
        }
      }
    });

    setQuantity(1);
    setSingleSelections(initialSingles);
    setMultipleSelections({});
    setNote("");
    setError("");
    setRequiredNoticeOptionId("");
  }, [open, product]);

  const visibleOptions = useMemo(() => {
    if (!product?.options) return [];
    return product.options.filter((option) => isOptionVisible(option, singleSelections));
  }, [product, singleSelections]);

  useEffect(() => {
    if (!product || !open) return;

    setSingleSelections((current) => {
      const next = { ...current };
      let changed = false;

      product.options?.forEach((option) => {
        if (!isOptionVisible(option, next)) {
          if (next[option.id]) {
            delete next[option.id];
            changed = true;
          }
          return;
        }

        if (option.required && option.type === "single" && !next[option.id]) {
          const firstAvailable = option.values.find((value) => value.available);
          if (firstAvailable) {
            next[option.id] = firstAvailable.id;
            changed = true;
          }
        }
      });

      return changed ? next : current;
    });
  }, [open, product, singleSelections]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!requiredNoticeOptionId) return;
    if (!visibleOptions.some((option) => option.id === requiredNoticeOptionId)) {
      setRequiredNoticeOptionId("");
    }
  }, [requiredNoticeOptionId, visibleOptions]);

  const modifiers = useMemo(() => {
    if (!product) return [];

    const nextModifiers: CartItemModifier[] = [];

    visibleOptions.forEach((option) => {
      if (option.type === "single") {
        const selectedValue = option.values.find((value) => value.id === singleSelections[option.id]);
        if (selectedValue) {
          nextModifiers.push({
            optionId: option.id,
            optionName: option.name,
            valueId: selectedValue.id,
            valueName: selectedValue.name,
            priceDelta: selectedValue.priceDelta
          });
        }
        return;
      }

      const selectedValues = Array.from(new Set(multipleSelections[option.id] ?? []));
      selectedValues.forEach((valueId) => {
        const selectedValue = option.values.find((value) => value.id === valueId);
        if (selectedValue) {
          nextModifiers.push({
            optionId: option.id,
            optionName: option.name,
            valueId: selectedValue.id,
            valueName: selectedValue.name,
            priceDelta: selectedValue.priceDelta
          });
        }
      });
    });

    return nextModifiers;
  }, [multipleSelections, product, singleSelections, visibleOptions]);

  if (!open || !product) {
    return null;
  }

  const unitPrice = product.price + modifiers.reduce((sum, modifier) => sum + modifier.priceDelta, 0);
  const totalPrice = unitPrice * quantity;
  const containedScroll = scrollMode === "contained";
  const productImage = resolveProductImage(product);

  const handleAdd = () => {
    const missingRequired = visibleOptions.find((option) => {
      if (!option.required) return false;
      return option.type === "single" ? !singleSelections[option.id] : !(multipleSelections[option.id] ?? []).length;
    });

    if (missingRequired) {
      setRequiredNoticeOptionId(missingRequired.id);
      setError(`Pilih ${missingRequired.name} terlebih dahulu.`);
      return;
    }

    onAdd({
      id: crypto.randomUUID(),
      productId: product.id,
      productName: product.name,
      categoryId: product.categoryId,
      image: resolveProductImage(product),
      basePrice: product.price,
      quantity,
      modifiers,
      note: note.trim() || undefined,
      totalPrice: unitPrice
    });
    onClose();
  };

  const handleSelectSingle = (option: ProductOption, valueId: string) => {
    setError("");

    if (singleSelections[option.id] === valueId) {
      if (option.required) {
        setRequiredNoticeOptionId(option.id);
        return;
      }

      setRequiredNoticeOptionId("");
      setSingleSelections((current) => {
        const next = { ...current };
        delete next[option.id];
        return next;
      });
      return;
    }

    setRequiredNoticeOptionId("");
    setSingleSelections((current) => ({ ...current, [option.id]: valueId }));
  };

  const handleToggleMultiple = (option: ProductOption, valueId: string) => {
    setError("");

    const selectedValues = multipleSelections[option.id] ?? [];
    if (selectedValues.includes(valueId) && option.required && selectedValues.length <= 1) {
      setRequiredNoticeOptionId(option.id);
      return;
    }

    setRequiredNoticeOptionId("");
    setMultipleSelections((current) => {
      const selected = current[option.id] ?? [];
      const next = selected.includes(valueId)
        ? selected.filter((item) => item !== valueId)
        : Array.from(new Set([...selected, valueId]));

      if (!next.length) {
        const withoutOption = { ...current };
        delete withoutOption[option.id];
        return withoutOption;
      }

      return { ...current, [option.id]: next };
    });
  };

  const quantitySummary = (
    <div data-sheet-item className={cn("rounded-[22px] border border-stone-200 bg-white p-4 opacity-100 shadow-sm", containedScroll && "rounded-2xl p-3")}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">Quantity</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size={containedScroll ? "iconSm" : "icon"}
            aria-label="Kurangi quantity"
            onClick={() => setQuantity((current) => Math.max(1, current - 1))}
          >
            <Minus className="size-4" />
          </Button>
          <span key={quantity} className="w-8 text-center font-semibold tabular-nums transition">{quantity}</span>
          <Button
            variant="outline"
            size={containedScroll ? "iconSm" : "icon"}
            aria-label="Tambah quantity"
            onClick={() => setQuantity((current) => current + 1)}
          >
            <Plus className="size-4" />
          </Button>
        </div>
      </div>
      <div className={cn("flex items-center justify-between border-t border-border", containedScroll ? "mt-3 pt-3" : "mt-4 pt-4")}>
        <span className="text-sm font-medium text-muted-foreground">Total item</span>
        <span className="text-lg font-semibold tabular-nums">{formatCurrency(totalPrice)}</span>
      </div>
    </div>
  );

  const addButton = (
    <Button
      data-sheet-item
      className={cn("w-full rounded-2xl shadow-sm", containedScroll ? "h-11" : "md:h-12 md:w-auto md:min-w-[220px]")}
      size={containedScroll ? "md" : "lg"}
      onClick={handleAdd}
    >
      <ShoppingBag className="size-5" />
      Tambah ke Keranjang
    </Button>
  );

  return (
    <div
      className={cn(
        "premium-dim fixed inset-0 z-50 flex justify-center bg-black/50 backdrop-blur-sm",
        containedScroll ? "items-end p-3 sm:items-center sm:p-6" : "items-center p-3 md:p-6"
      )}
    >
      <AnimatedSection
        className={cn(
          "isolate z-50 w-full border border-stone-200 bg-white opacity-100 shadow-panel backdrop-blur-none",
          containedScroll
            ? "flex max-h-[calc(100dvh-2rem)] max-w-lg flex-col overflow-hidden rounded-3xl shadow-xl sm:max-w-xl"
            : "flex max-h-[calc(100dvh-1.5rem)] max-w-md flex-col overflow-hidden rounded-[28px] shadow-xl md:max-h-[calc(100dvh-3rem)] md:max-w-4xl xl:max-w-5xl"
        )}
        y={16}
        itemSelector="[data-sheet-item]"
      >
        <div
          className={cn(
            "z-10 flex shrink-0 items-center justify-between border-b border-stone-200 bg-white p-4 opacity-100 backdrop-blur-none",
            !containedScroll && "md:p-5"
          )}
        >
          <div>
            <p data-sheet-item className="text-xs font-semibold uppercase text-primary">{contextLabel}</p>
            <h2 data-sheet-item className="mt-1 text-lg font-semibold">Pilih detail produk</h2>
          </div>
          <Button variant="ghost" size="icon" aria-label="Tutup opsi produk" onClick={onClose}>
            <X className="size-5" />
          </Button>
        </div>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white opacity-100",
            containedScroll
              ? "space-y-4 p-4"
              : "p-4 md:p-5"
          )}
        >
          <div className={cn(containedScroll ? "space-y-4" : "md:grid md:grid-cols-[320px_minmax(0,1fr)] md:gap-6")}>
            <div data-sheet-item className={cn(!containedScroll && "space-y-3 md:sticky md:top-0 md:self-start")}>
              <div
                className={cn(
                  "relative w-full overflow-hidden rounded-2xl bg-muted shadow-soft",
                  containedScroll ? "h-32 sm:h-40" : "h-36 md:h-56 xl:h-64"
                )}
              >
                <Image
                  src={productImage}
                  alt={product.name}
                  fill
                  sizes={containedScroll ? "260px" : "(min-width: 1280px) 320px, (min-width: 768px) 320px, 100vw"}
                  className="object-cover"
                  unoptimized={shouldUnoptimizeProductImage(productImage)}
                />
              </div>
              <div
                className={cn(
                  "rounded-[22px] border border-stone-200 bg-[#fffaf3] p-4 opacity-100 shadow-sm",
                  containedScroll ? "mt-3 rounded-2xl p-3" : "mt-3"
                )}
              >
                {product.badges?.length ? (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {product.badges.slice(0, 3).map((badge) => (
                      <span key={badge} className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                        {badge}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className={cn("font-semibold", containedScroll ? "text-base" : "text-lg leading-tight md:text-xl")}>{product.name}</p>
                <ProductPrice product={product} size={containedScroll ? "lg" : "md"} className={containedScroll ? "mt-2" : "mt-3"} showBadge />
                <p className={cn("mt-2 text-sm text-muted-foreground", containedScroll ? "line-clamp-2 leading-5" : "leading-6")}>{product.description}</p>
              </div>
            </div>

            <div className={cn("space-y-4", containedScroll ? "space-y-3" : "mt-4 md:mt-0")}>
              {visibleOptions.map((option) => (
                <div data-sheet-item key={option.id}>
                  <OptionGroup
                    option={option}
                    compact={containedScroll}
                    requiredNotice={requiredNoticeOptionId === option.id}
                    selectedSingle={singleSelections[option.id]}
                    selectedMultiple={multipleSelections[option.id] ?? []}
                    onSelectSingle={(valueId) => handleSelectSingle(option, valueId)}
                    onToggleMultiple={(valueId) => handleToggleMultiple(option, valueId)}
                  />
                </div>
              ))}

              <label data-sheet-item className="block space-y-2">
                <span className="text-sm font-medium">Catatan item opsional</span>
                <Input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="rounded-2xl border-stone-200 bg-white"
                  placeholder="Contoh: pisah es, tanpa bawang, dsb."
                />
              </label>

              {error ? <p className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
            </div>
          </div>
        </div>
        {containedScroll ? (
          <div className="z-10 shrink-0 space-y-3 border-t border-stone-200 bg-white p-4 opacity-100 backdrop-blur-none">
            {quantitySummary}
            {addButton}
          </div>
        ) : (
          <div className="z-10 shrink-0 border-t border-stone-200 bg-white p-4 opacity-100 backdrop-blur-none md:p-5">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="rounded-2xl border border-stone-200 bg-[#fffaf3] p-3 opacity-100 shadow-sm md:p-3">
                <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
                  <div className="flex items-center justify-between gap-3 sm:justify-start">
                    <span className="text-sm font-medium text-muted-foreground">Qty</span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="iconSm"
                        aria-label="Kurangi quantity"
                        onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                      >
                        <Minus className="size-4" />
                      </Button>
                      <span key={quantity} className="w-8 text-center font-semibold tabular-nums transition">{quantity}</span>
                      <Button
                        variant="outline"
                        size="iconSm"
                        aria-label="Tambah quantity"
                        onClick={() => setQuantity((current) => current + 1)}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-medium text-muted-foreground">Total</span>
                    <span className="text-lg font-semibold tabular-nums">{formatCurrency(totalPrice)}</span>
                  </div>
                </div>
              </div>
              {addButton}
            </div>
          </div>
        )}
      </AnimatedSection>
    </div>
  );
}

function OptionGroup({
  option,
  compact = false,
  requiredNotice = false,
  selectedSingle,
  selectedMultiple,
  onSelectSingle,
  onToggleMultiple
}: {
  option: ProductOption;
  compact?: boolean;
  requiredNotice?: boolean;
  selectedSingle?: string;
  selectedMultiple: string[];
  onSelectSingle: (valueId: string) => void;
  onToggleMultiple: (valueId: string) => void;
}) {
  return (
    <section className={cn("rounded-[22px] border border-stone-200 bg-white opacity-100 shadow-sm", compact ? "p-3" : "p-3 md:p-4")}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{option.name}</h3>
        {option.required ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Wajib</span>
        ) : null}
      </div>
      <div className="grid gap-2">
        {option.values.map((value) => {
          const selected =
            option.type === "single" ? selectedSingle === value.id : selectedMultiple.includes(value.id);
          return (
            <button
              key={value.id}
              aria-pressed={selected}
              disabled={!value.available}
              className={cn(
                "premium-press flex cursor-pointer items-center justify-between gap-3 rounded-xl border bg-white text-left text-sm transition",
                compact ? "p-3" : "min-h-11 p-3 md:px-4",
                selected
                  ? "border-emerald-600 bg-emerald-50 text-foreground shadow-sm ring-1 ring-emerald-600"
                  : "border-stone-200 bg-white hover:-translate-y-0.5 hover:border-primary/25 hover:bg-stone-50",
                "disabled:pointer-events-none disabled:border-stone-200 disabled:bg-stone-100 disabled:text-muted-foreground"
              )}
              onClick={() =>
                option.type === "single" ? onSelectSingle(value.id) : onToggleMultiple(value.id)
              }
            >
              <span className="min-w-0 font-medium">{value.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                {value.priceDelta ? (
                  <span className="text-xs font-semibold text-primary">+{formatCurrency(value.priceDelta)}</span>
                ) : (
                  <span className="text-xs text-muted-foreground">Included</span>
                )}
                {selected ? (
                  <span className="flex size-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check className="size-3.5" />
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {requiredNotice ? (
        <p className="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-xs font-medium text-warning">
          Pilihan ini wajib dipilih.
        </p>
      ) : null}
    </section>
  );
}

function isOptionVisible(option: ProductOption, singleSelections: Record<string, string>) {
  if (!option.appliesWhen) return true;
  return singleSelections[option.appliesWhen.optionId] === option.appliesWhen.valueId;
}
