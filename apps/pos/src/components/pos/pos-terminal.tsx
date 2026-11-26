"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banknote, CreditCard, Minus, PackageCheck, Plus, Printer, ShoppingCart, Store, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, PremiumInput, SearchInput, ToggleSwitch } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ProductOptionSheet } from "@/components/menu/product-option-sheet";
import { ProductPrice } from "@/components/products/product-price";
import { mockCategories, mockProducts } from "@/data/mock-products";
import { mockOutlet } from "@/data/mock-outlet";
import {
  readPersistedPosCart,
  writePersistedPosCart,
  type PosCartScope
} from "@/lib/cart-persistence";
import { formatProductBadgeLabel, productBadgeToneClass } from "@/lib/product-display";
import { resolveProductImage, shouldUnoptimizeProductImage } from "@/lib/product-image";
import { printKitchenReceipt, printReceipt } from "@/lib/receipt";
import { formatCurrency } from "@/lib/utils";
import { useOrderStore } from "@/stores/order-store";
import type { CartItem, Order, Product } from "@/types/outletmu";

const invalidCartItemCode = "INVALID_CART_ITEM";
const cashQuickAmounts = [50000, 100000, 200000];
const kitchenAutoPrintStorageKey = "outletmu.pos.auto-print-kitchen-receipt";
type PosConfirmAction = "send" | "pay-now";
type PosTerminalProps = {
  cartScope?: PosCartScope;
};
type PosApiResponse = {
  code?: string;
  message?: string;
  error?: string;
  details?: unknown;
  invalidProductIds?: unknown;
  order?: Order;
  transactionId?: string;
  receipt?: { autoPrint?: boolean; paperSize?: string };
};

export function PosTerminal({ cartScope }: PosTerminalProps) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "qris" | "card" | "transfer">("qris");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [orderMode, setOrderMode] = useState<"walk-in" | "takeaway">("walk-in");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [autoPrintKitchenReceipt, setAutoPrintKitchenReceipt] = useState(true);
  const [confirmAction, setConfirmAction] = useState<PosConfirmAction | null>(null);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [lastTransactionId, setLastTransactionId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [products, setProducts] = useState(mockProducts);
  const [productCategories, setProductCategories] = useState(mockCategories);
  const [productsSynced, setProductsSynced] = useState(false);
  const [pendingAction, setPendingAction] = useState<PosConfirmAction | null>(null);
  const actionLockRef = useRef(false);
  const addOrder = useOrderStore((state) => state.addOrder);

  const fetchProductCatalog = useCallback(async () => {
    const response = await fetch("/api/products", { cache: "no-store" });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      categories?: typeof mockCategories;
      products?: Product[];
    };
    const nextCategories = Array.isArray(data.categories) ? data.categories : [];
    const nextProducts = Array.isArray(data.products) ? data.products : [];

    setProductCategories(nextCategories);
    setProducts(nextProducts);
    setProductsSynced(true);
    return nextProducts;
  }, []);

  useEffect(() => {
    fetchProductCatalog()
      .catch(() => undefined);
  }, [fetchProductCatalog]);

  useEffect(() => {
    if (!cartScope) {
      setCartHydrated(true);
      return;
    }

    const result = readPersistedPosCart(cartScope);
    setCart(result.items);
    setCartHydrated(true);

    if (result.reset) {
      toast.success("Keranjang diperbarui agar sesuai dengan data outlet terbaru.");
    }
  }, [cartScope, toast]);

  useEffect(() => {
    if (!cartScope || !cartHydrated) return;
    writePersistedPosCart(cartScope, cart);
  }, [cart, cartHydrated, cartScope]);

  useEffect(() => {
    if (!cart.length) setPaidAmountInput("");
  }, [cart.length]);

  useEffect(() => {
    const storedAutoPrint = window.localStorage.getItem(kitchenAutoPrintStorageKey);
    if (storedAutoPrint !== null) {
      setAutoPrintKitchenReceipt(storedAutoPrint === "true");
    }
  }, []);

  useEffect(() => {
    if (!cartHydrated || !productsSynced || !cart.length) return;

    const result = reconcileCartWithProducts(cart, products);
    if (!result.changed) return;

    setCart(result.items);
    if (result.removedCount > 0) {
      toast.success("Keranjang diperbarui karena ada menu yang berubah.", "Beberapa item dihapus karena menu sudah berubah.");
    }
  }, [cart, cartHydrated, products, productsSynced, toast]);

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((product) => {
      const byCategory = category === "all" || product.categoryId === category;
      const bySearch =
        !normalized ||
        product.name.toLowerCase().includes(normalized) ||
        product.sku.toLowerCase().includes(normalized);
      return byCategory && bySearch;
    });
  }, [category, products, query]);

  const subtotal = cart.reduce((sum, item) => sum + item.totalPrice * item.quantity, 0);
  const serviceCharge = Math.round(subtotal * (mockOutlet.serviceChargePercent / 100));
  const tax = Math.round(subtotal * (mockOutlet.taxPercent / 100));
  const total = subtotal + serviceCharge + tax;
  const paidAmount = useMemo(() => parseRupiahInput(paidAmountInput), [paidAmountInput]);
  const changeAmount = paymentMethod === "cash" ? Math.max(0, paidAmount - total) : 0;
  const cashPaymentInsufficient = paymentMethod === "cash" && cart.length > 0 && paidAmount < total;
  const actionLoading = pendingAction !== null;
  const canPayNow = cart.length > 0 && !actionLoading && !cashPaymentInsufficient;
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const productCartQuantities = useMemo(() => {
    const quantities = new Map<string, number>();

    cart.forEach((item) => {
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    });

    return quantities;
  }, [cart]);

  const addProduct = (product: Product) => {
    if (product.availability === "sold-out") return;
    if (product.options?.length) {
      setSelectedProduct(product);
      return;
    }
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id && !item.modifiers.length);
      if (existing) {
        return current.map((item) =>
          item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...current,
        {
          id: crypto.randomUUID(),
          productId: product.id,
          productName: product.name,
          categoryId: product.categoryId,
          image: resolveProductImage(product),
          basePrice: product.price,
          quantity: 1,
          modifiers: [],
          totalPrice: product.price
        }
      ];
    });
  };

  const addConfiguredProduct = (item: CartItem) => {
    setCart((current) => [...current, item]);
  };

  const increase = (itemId: string) => {
    setCart((current) =>
      current.map((item) => (item.id === itemId ? { ...item, quantity: item.quantity + 1 } : item))
    );
  };

  const decrease = (itemId: string) => {
    setCart((current) => {
      const item = current.find((candidate) => candidate.id === itemId);
      if (!item) return current;
      if (item.quantity <= 1) return current.filter((candidate) => candidate.id !== itemId);
      return current.map((candidate) =>
        candidate.id === itemId ? { ...candidate, quantity: candidate.quantity - 1 } : candidate
      );
    });
  };

  const selectPaymentMethod = (method: "cash" | "qris" | "card" | "transfer") => {
    setPaymentMethod(method);
    if (method !== "cash") {
      setPaidAmountInput("");
    }
  };

  const updatePaidAmount = (value: string) => {
    setPaidAmountInput(formatRupiahInput(parseRupiahInput(value)));
  };

  const applyPaidAmount = (value: number) => {
    setPaidAmountInput(formatRupiahInput(value));
  };

  const updateKitchenAutoPrint = (value: boolean) => {
    setAutoPrintKitchenReceipt(value);
    window.localStorage.setItem(kitchenAutoPrintStorageKey, String(value));
  };

  const printKitchenOrder = (order: Order) => {
    if (!printKitchenReceipt(order)) {
      toast.error("Print kitchen belum terbuka", "Izinkan pop-up lalu klik Print Kitchen lagi.");
    }
  };

  const sendToKitchen = async () => {
    if (!cart.length || pendingAction || actionLockRef.current) return;

    actionLockRef.current = true;
    setPendingAction("send");

    try {
      const response = await fetch("/api/pos/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: orderMode,
          paymentMethod,
          paymentStatus: "unpaid",
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            note: item.note,
            modifiers: item.modifiers.map((modifier) => ({
              optionId: modifier.optionId,
              valueId: modifier.valueId,
              optionName: modifier.optionName,
              valueName: modifier.valueName
            }))
          }))
        })
      });

      const data = (await response.json().catch(() => ({}))) as PosApiResponse;
      if (!response.ok || !data.order) {
        if (isInvalidCartResponse(data)) {
          await refreshCartAfterInvalidResponse(data, fetchProductCatalog, setCart, toast);
          setConfirmAction(null);
          setMobileCartOpen(true);
          return;
        }

        if (data.details && process.env.NODE_ENV !== "production") {
          console.error("POS checkout validation failed:", data.details);
        }
        toast.error("Order belum terkirim", formatApiError(data, "Kirim order POS gagal."));
        return;
      }

      addOrder(data.order);
      setLastOrder(data.order);
      setLastTransactionId(null);
      setCart([]);
      setPaymentMethod("qris");
      setPaidAmountInput("");
      setMobileCartOpen(false);
      setConfirmAction(null);
      if (autoPrintKitchenReceipt && !printKitchenReceipt(data.order)) {
        toast.success("Order terkirim.", "Klik Print Kitchen untuk cetak struk.");
      } else {
        toast.success("Order dikirim ke kitchen.", `Order ${data.order.code} masuk antrean.`);
      }
    } catch {
      toast.error("API POS tidak tersedia", "Order belum tersimpan. Coba kirim ulang setelah koneksi normal.");
    } finally {
      actionLockRef.current = false;
      setPendingAction(null);
    }
  };

  const payNow = async () => {
    if (!cart.length || pendingAction || actionLockRef.current) return;
    if (cashPaymentInsufficient) {
      toast.error("Nominal pembayaran kurang", "Uang dibayar pelanggan harus sama dengan atau lebih besar dari total belanja.");
      return;
    }

    actionLockRef.current = true;
    setPendingAction("pay-now");

    try {
      const response = await fetch("/api/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "PAY_NOW",
          source: orderMode,
          paymentMethod,
          paidAmount: paymentMethod === "cash" ? paidAmount : total,
          paymentStatus: "paid",
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            note: item.note,
            modifiers: item.modifiers.map((modifier) => ({
              optionId: modifier.optionId,
              valueId: modifier.valueId,
              optionName: modifier.optionName,
              valueName: modifier.valueName
            }))
          }))
        })
      });

      const data = (await response.json().catch(() => ({}))) as PosApiResponse;
      if (!response.ok || !data.order) {
        if (isInvalidCartResponse(data)) {
          await refreshCartAfterInvalidResponse(data, fetchProductCatalog, setCart, toast);
          setConfirmAction(null);
          setMobileCartOpen(true);
          return;
        }

        if (data.details && process.env.NODE_ENV !== "production") {
          console.error("POS pay-now validation failed:", data.details);
        }
        toast.error("Transaksi gagal", formatApiError(data, "Bayar langsung gagal."));
        return;
      }

      addOrder(data.order);
      setLastOrder(data.order);
      setLastTransactionId(data.transactionId ?? null);
      setCart([]);
      setPaymentMethod("qris");
      setPaidAmountInput("");
      setMobileCartOpen(false);
      setConfirmAction(null);
      toast.success("Transaksi berhasil.", `Order ${data.order.code} sudah masuk omzet.`);
      if (data.transactionId && data.receipt?.autoPrint) {
        window.open(`/transactions/${data.transactionId}/receipt?print=1`, "_blank", "noopener,noreferrer");
      }
    } catch {
      toast.error("API POS tidak tersedia", "Transaksi belum tersimpan. Coba ulang setelah koneksi normal.");
    } finally {
      actionLockRef.current = false;
      setPendingAction(null);
    }
  };

  return (
    <>
      <div className="w-full min-w-0 max-w-full overflow-x-hidden px-3 sm:px-0 2xl:overflow-visible">
        <div className="mb-3 flex min-w-0 flex-col gap-2 sm:mb-6 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 max-w-3xl">
            <Badge className="mb-2 sm:mb-3">Kasir manual</Badge>
            <h1 className="text-xl font-semibold tracking-normal sm:text-3xl">POS kasir</h1>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:mt-2 sm:leading-6">
              Jalur manual untuk walk-in, takeaway, atau transaksi yang tidak dibuat pelanggan lewat QR menu.
            </p>
          </div>
        </div>

        <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="w-full min-w-0 space-y-3 sm:space-y-4">
            <div className="hidden gap-3 2xl:grid 2xl:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft dark:border-white/10">
                <div className="flex items-start gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Store className="size-5" />
                  </span>
                  <div>
                    <p className="font-semibold">POS Kasir = input manual</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Kasir memilih produk, lalu order dikirim ke Kitchen tanpa langsung masuk omzet.
                    </p>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft dark:border-white/10">
                <div className="flex items-start gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                    <PackageCheck className="size-5" />
                  </span>
                  <div>
                    <p className="font-semibold">QR Pelanggan = order otomatis</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Pelanggan isi nama dan bayar QRIS, order masuk ke Orders kolom Menunggu.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <Card className="relative z-10 min-w-0 overflow-hidden bg-white dark:bg-card/92">
              <CardContent className="space-y-2.5 p-3 sm:space-y-3 sm:p-4">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-secondary/72 p-1 sm:rounded-2xl">
                  {(["walk-in", "takeaway"] as const).map((mode) => (
                    <button
                      key={mode}
                      className={`h-10 rounded-lg px-2 text-sm font-semibold transition sm:h-11 sm:rounded-xl ${
                        orderMode === mode
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:bg-background/72 hover:text-foreground"
                      }`}
                      onClick={() => setOrderMode(mode)}
                      type="button"
                    >
                      {mode === "walk-in" ? (
                        <>
                          Walk-in <span className="hidden sm:inline">/ POS</span>
                        </>
                      ) : (
                        <>
                          Takeaway <span className="hidden sm:inline">/ POS</span>
                        </>
                      )}
                    </button>
                  ))}
                </div>
                <SearchInput
                  id="pos-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari produk atau SKU"
                  iconClassName="left-3.5 size-4 sm:left-4 sm:size-5"
                  inputClassName="h-10 pl-9 text-sm sm:h-12 sm:pl-11 sm:text-base"
                />
                <div className="no-scrollbar min-w-0 max-w-full overflow-x-auto overscroll-x-contain pb-0.5">
                  <div className="flex w-max gap-2 pr-4">
                    <CategoryButton active={category === "all"} label="Semua" onClick={() => setCategory("all")} />
                    {productCategories.map((item) => (
                      <CategoryButton
                        key={item.id}
                        active={category === item.id}
                        label={item.name}
                        onClick={() => setCategory(item.id)}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

          <div className="!mt-4 grid min-w-0 grid-cols-1 gap-2 pb-[calc(11rem+env(safe-area-inset-bottom))] sm:!mt-5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3 xl:pb-0">
            {filteredProducts.map((product) => {
              const quantityInCart = productCartQuantities.get(product.id) ?? 0;
              const productImage = resolveProductImage(product);
              const soldOut = product.availability === "sold-out";

              return (
                <button
                  key={product.id}
                  className="premium-press grid w-full min-w-0 grid-cols-[84px_minmax(0,1fr)_44px] items-center gap-2 overflow-hidden rounded-2xl border border-border bg-white p-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel disabled:opacity-60 md:flex md:h-full md:flex-col md:items-stretch md:gap-0 md:p-0 dark:border-white/10 dark:bg-card/92"
                  disabled={soldOut}
                  onClick={() => addProduct(product)}
                  type="button"
                  aria-label={soldOut ? `${product.name} sold out` : `Tambah ${product.name} ke keranjang`}
                >
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted md:h-[120px] md:w-full md:rounded-none 2xl:h-32">
                    <Image
                      src={productImage}
                      alt={product.name}
                      fill
                      sizes="(min-width: 1280px) 16vw, (min-width: 1024px) 22vw, (min-width: 640px) 45vw, 80px"
                      className="object-cover"
                      loading="lazy"
                      unoptimized={shouldUnoptimizeProductImage(productImage)}
                    />
                    {soldOut ? (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-popover/88 px-2 py-0.5 text-[10px] font-semibold text-popover-foreground backdrop-blur-sm md:left-3 md:top-3 md:px-2.5 md:py-1 md:text-xs">
                        Sold out
                      </span>
                    ) : null}
                    {product.badges.length ? (
                      <span className="absolute bottom-2 left-2 hidden max-w-[calc(100%-1rem)] flex-wrap gap-1 md:flex">
                        {product.badges.slice(0, 2).map((badge) => (
                          <span
                            key={badge}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-sm ${productBadgeToneClass(badge)}`}
                          >
                            {formatProductBadgeLabel(badge)}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center py-1 md:p-2.5">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[15px] font-semibold leading-snug md:text-[13px] xl:text-sm">{product.name}</p>
                      <ProductPrice product={product} size="sm" showBadge showSavings={false} className="mt-1" />
                      <div className="mt-1 flex min-h-0 min-w-0 flex-wrap items-center gap-1 text-xs font-medium text-muted-foreground md:min-h-[18px]">
                        <span className="max-w-full truncate">{product.sku}</span>
                        {product.options?.length ? (
                          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                            {product.options.length} opsi
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 md:mt-auto md:justify-between md:pt-2">
                      <span className="min-h-6 min-w-0 flex-1 text-xs font-medium text-primary tabular-nums md:min-h-6">
                        {quantityInCart ? (
                          <span className="inline-flex max-w-full items-center rounded-full bg-primary/10 px-2 py-0.5 md:px-2.5 md:py-1">
                            <span className="truncate">{quantityInCart} di cart</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="hidden h-7 shrink-0 items-center justify-center gap-1 rounded-lg bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground shadow-sm md:inline-flex">
                        <Plus className="size-3" />
                        {soldOut ? "Habis" : "Tambah"}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm md:hidden">
                    <Plus className="size-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="hidden min-w-0 xl:block xl:self-start">
          <div className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
            <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3 p-4">
              <div>
                <CardTitle className="text-base">Keranjang kasir</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {orderMode === "walk-in" ? "Walk-in / POS" : "Takeaway / POS"} · {cart.length} jenis
                </p>
              </div>
              <ShoppingCart className="size-5 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-3 p-4 pt-0">
              <div className="min-h-[148px] space-y-2">
                {cart.length ? (
                  cart.map((item) => (
                    <div key={item.id} className="flex items-center gap-2 rounded-xl border border-border bg-background p-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.productName}</p>
                        {item.modifiers.length ? (
                          <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-muted-foreground">
                            {formatModifiers(item)}
                          </p>
                        ) : null}
                        {item.note ? <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">Catatan: {item.note}</p> : null}
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{formatCurrency(item.totalPrice)} / item</p>
                      </div>
                      <Button variant="outline" size="icon" aria-label="Kurangi" onClick={() => decrease(item.id)}>
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-5 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                      <Button variant="outline" size="icon" aria-label="Tambah" onClick={() => increase(item.id)}>
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  ))
                ) : (
                  <div className="flex h-[148px] flex-col items-center justify-center rounded-xl border border-dashed border-border text-center">
                    <ShoppingCart className="size-7 text-muted-foreground" />
                    <p className="mt-2 text-sm font-semibold">Belum ada item</p>
                    <p className="mt-1 text-xs text-muted-foreground">Tap produk untuk menambah transaksi.</p>
                  </div>
                )}
              </div>

            <div className="grid grid-cols-4 gap-2">
              {(["qris", "cash", "card", "transfer"] as const).map((method) => (
                <button
                  key={method}
                    className={`min-h-11 rounded-xl border text-[11px] font-semibold uppercase transition xl:text-xs ${
                    paymentMethod === method
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:bg-secondary dark:border-white/10"
                  }`}
                  onClick={() => selectPaymentMethod(method)}
                >
                  {method}
                </button>
              ))}
            </div>
            {paymentMethod === "qris" ? (
              <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs leading-5 text-muted-foreground">
                Pastikan pembayaran QRIS manual sudah masuk sebelum menyimpan transaksi.
              </p>
            ) : null}
            {paymentMethod === "cash" ? (
              <CashPaymentPanel
                total={total}
                paidAmount={paidAmount}
                paidAmountInput={paidAmountInput}
                changeAmount={changeAmount}
                onInputChange={updatePaidAmount}
                onQuickAmount={applyPaidAmount}
              />
            ) : null}

            <div className="space-y-1 rounded-xl border border-border bg-background/72 p-2">
              <ToggleSwitch
                label="Auto print Kitchen"
                checked={autoPrintKitchenReceipt}
                onChange={updateKitchenAutoPrint}
              />
              <p className="px-1 text-[11px] leading-4 text-muted-foreground">
                Struk kitchen dicetak setelah order tersimpan. Print ulang tetap tersedia.
              </p>
            </div>

            <div className="rounded-xl bg-secondary p-3 text-sm">
              <Row label="Subtotal" value={subtotal} />
              <Row label="Service" value={serviceCharge} />
              <Row label="Pajak" value={tax} />
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(total)}</span>
              </div>
            </div>

            {lastOrder ? (
              <div className="rounded-xl border border-success/20 bg-success/10 p-3 text-sm font-semibold text-success">
                <p>
                  {lastOrder.paymentStatus === "paid"
                    ? `Transaksi ${lastOrder.code} berhasil.`
                    : `Order ${lastOrder.code} dikirim ke Kitchen.`}
                </p>
                {lastOrder.paymentStatus === "paid" ? (
                  lastTransactionId ? (
                    <Link
                      href={`/transactions/${lastTransactionId}/receipt`}
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-success/25 bg-background px-3 text-sm font-semibold text-foreground transition hover:bg-secondary"
                    >
                      <Printer className="size-4" />
                      Cetak struk
                    </Link>
                  ) : (
                    <button
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-success/25 bg-background px-3 text-sm font-semibold text-foreground transition hover:bg-secondary"
                      onClick={() => printReceipt(lastOrder, mockOutlet)}
                    >
                      <Printer className="size-4" />
                      Cetak struk
                    </button>
                  )
                ) : (
                  <button
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-success/25 bg-background px-3 text-sm font-semibold text-foreground transition hover:bg-secondary"
                    onClick={() => printKitchenOrder(lastOrder)}
                  >
                    <Printer className="size-4" />
                    Print Kitchen
                  </button>
                )}
              </div>
            ) : null}

            <p className="text-xs leading-5 text-muted-foreground">
              Kirim ke Kitchen untuk pesanan yang perlu diproses dapur. Bayar Langsung untuk item siap jual seperti pastry, minuman botol, atau produk display.
            </p>

            <div className="grid gap-2">
              <Button size="lg" className="h-12 text-sm" disabled={!cart.length || actionLoading} onClick={() => setConfirmAction("send")}>
                <PackageCheck className="size-5" />
                {pendingAction === "send" ? "Mengirim..." : "Kirim ke Kitchen"}
              </Button>
              <Button size="lg" variant="outline" className="h-12 text-sm" disabled={!canPayNow} onClick={() => setConfirmAction("pay-now")}>
                <CreditCard className="size-5" />
                {pendingAction === "pay-now" ? "Memproses..." : "Bayar Langsung"}
              </Button>
              <Button variant="outline" className="h-11 text-sm" aria-label="Kosongkan keranjang" onClick={() => setCart([])} disabled={actionLoading}>
                <Trash2 className="size-5" />
                Kosongkan
              </Button>
            </div>
            </CardContent>
            </Card>
          </div>
        </aside>
        </section>
      </div>
      {cart.length && !mobileCartOpen ? (
        <div className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto max-w-md 2xl:hidden">
          <div className="rounded-2xl border border-primary/20 bg-card/94 p-2.5 shadow-panel backdrop-blur-xl sm:p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-10">
                  <ShoppingCart className="size-4 sm:size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{cartItemCount} item di keranjang</span>
                  <span className="block text-base font-bold text-primary tabular-nums">{formatCurrency(total)}</span>
                </span>
              </span>
              <span className="shrink-0 text-right text-[10px] font-semibold uppercase text-muted-foreground sm:text-[11px]">
                {orderMode === "walk-in" ? "Walk-in" : "Takeaway"}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_1fr] gap-2">
              <button
                className="premium-press inline-flex h-10 min-w-0 items-center justify-center rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:bg-secondary"
                onClick={() => setMobileCartOpen(true)}
                type="button"
              >
                <span className="truncate">Lihat Pesanan</span>
              </button>
              <button
                className="premium-press inline-flex h-10 min-w-0 items-center justify-center rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                disabled={actionLoading || cashPaymentInsufficient}
                onClick={() => setConfirmAction("pay-now")}
                type="button"
              >
                <span className="truncate">{pendingAction === "pay-now" ? "Memproses..." : "Bayar"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {mobileCartOpen ? (
        <div className="premium-dim fixed inset-0 z-[60] flex items-end backdrop-blur-[2px] 2xl:hidden">
          <div className="flex max-h-[min(85dvh,860px)] w-full min-h-0 flex-col overflow-hidden rounded-t-[28px] border border-border bg-popover shadow-panel">
            <div className="z-10 flex shrink-0 items-center justify-between border-b border-border bg-popover p-3 sm:p-4">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">
                  {cartItemCount} item · {formatCurrency(total)}
                </p>
                <h2 className="mt-1 text-lg font-semibold">Keranjang kasir</h2>
              </div>
              <Button variant="ghost" size="icon" aria-label="Tutup keranjang" onClick={() => setMobileCartOpen(false)}>
                <X className="size-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-popover p-3 sm:p-4">
              <div className="space-y-2.5 sm:space-y-3">
                {cart.map((item) => (
                  <div key={item.id} className="flex min-w-0 items-center gap-2 rounded-2xl border border-border bg-card p-2.5 shadow-sm">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.productName}</p>
                      {item.modifiers.length ? (
                        <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-muted-foreground">{formatModifiers(item)}</p>
                      ) : null}
                      {item.note ? <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">Catatan: {item.note}</p> : null}
                      <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(item.totalPrice)} / item</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="outline" size="icon" aria-label="Kurangi" onClick={() => decrease(item.id)}>
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-6 text-center font-semibold tabular-nums">{item.quantity}</span>
                      <Button variant="outline" size="icon" aria-label="Tambah" onClick={() => increase(item.id)}>
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["qris", "cash", "card", "transfer"] as const).map((method) => (
                    <button
                      key={method}
                      className={`min-h-10 rounded-xl border text-[11px] font-semibold uppercase transition sm:min-h-11 ${
                        paymentMethod === method
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background hover:bg-secondary"
                      }`}
                      onClick={() => selectPaymentMethod(method)}
                    >
                      {method}
                    </button>
                  ))}
                </div>
                {paymentMethod === "qris" ? (
                  <details className="rounded-xl border border-warning/15 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer font-semibold text-foreground">Info QRIS manual</summary>
                    <p className="mt-1 leading-5">Pastikan pembayaran sudah masuk sebelum menyimpan transaksi.</p>
                  </details>
                ) : null}
                {paymentMethod === "cash" ? (
                  <CashPaymentPanel
                    total={total}
                    paidAmount={paidAmount}
                    paidAmountInput={paidAmountInput}
                    changeAmount={changeAmount}
                    onInputChange={updatePaidAmount}
                    onQuickAmount={applyPaidAmount}
                  />
                ) : null}
                <div className="rounded-2xl border border-border bg-secondary/78 p-3 text-sm">
                  <Row label="Subtotal" value={subtotal} />
                  <Row label="Service" value={serviceCharge} />
                  <Row label="Pajak" value={tax} />
                  <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatCurrency(total)}</span>
                  </div>
                </div>
                <div className="space-y-1 rounded-2xl border border-border bg-background/72 p-2">
                  <ToggleSwitch
                    label="Auto print Kitchen"
                    checked={autoPrintKitchenReceipt}
                    onChange={updateKitchenAutoPrint}
                  />
                  <p className="px-1 text-[11px] leading-4 text-muted-foreground">
                    Setelah order kitchen tersimpan, browser akan mencoba membuka cetak struk.
                  </p>
                </div>
                <p className="rounded-xl bg-secondary/45 px-3 py-2 text-xs leading-5 text-muted-foreground">
                  Kirim ke Kitchen untuk pesanan dapur. Bayar Langsung untuk item siap jual.
                </p>
              </div>
            </div>
            <div className="shrink-0 border-t border-border bg-popover p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" className="h-11 w-full text-sm sm:h-12" disabled={!cart.length || actionLoading} onClick={() => setConfirmAction("send")}>
                  <PackageCheck className="size-5" />
                  {pendingAction === "send" ? "Mengirim..." : "Kirim ke Kitchen"}
                </Button>
                <Button size="lg" variant="outline" className="h-11 w-full text-sm sm:h-12" disabled={!canPayNow} onClick={() => setConfirmAction("pay-now")}>
                  <CreditCard className="size-5" />
                  {pendingAction === "pay-now" ? "Memproses..." : "Bayar Langsung"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {lastOrder && !cart.length ? (
        <div className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 rounded-2xl border border-success/20 bg-card/94 p-3 shadow-panel backdrop-blur-xl 2xl:hidden">
          <p className="text-sm font-semibold text-success">
            {lastOrder.paymentStatus === "paid"
              ? `Transaksi ${lastOrder.code} berhasil.`
              : `Order ${lastOrder.code} dikirim ke Kitchen.`}
          </p>
          {lastOrder.paymentStatus === "paid" ? (
            lastTransactionId ? (
              <Link
                href={`/transactions/${lastTransactionId}/receipt`}
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:bg-secondary"
              >
                <Printer className="size-4" />
                Cetak struk
              </Link>
            ) : (
              <button
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:bg-secondary"
                onClick={() => printReceipt(lastOrder, mockOutlet)}
              >
                <Printer className="size-4" />
                Cetak struk
              </button>
            )
          ) : (
            <button
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:bg-secondary"
              onClick={() => printKitchenOrder(lastOrder)}
            >
              <Printer className="size-4" />
              Print Kitchen
            </button>
          )}
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmAction === "send"}
        title="Kirim pesanan ke kitchen?"
        description="Pesanan akan masuk ke Orders dan Kitchen. Belum masuk omzet dan stok belum dikurangi."
        confirmLabel="Kirim ke Kitchen"
        cancelLabel="Batal"
        variant="default"
        isLoading={pendingAction === "send"}
        onCancel={() => {
          if (!actionLoading) setConfirmAction(null);
        }}
        onConfirm={sendToKitchen}
      >
        <OrderConfirmDetails
          items={cart}
          itemCount={cartItemCount}
          orderMode={orderMode}
          subtotal={subtotal}
          serviceCharge={serviceCharge}
          tax={tax}
          total={total}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmAction === "pay-now"}
        title="Konfirmasi bayar langsung"
        description="Transaksi akan langsung dianggap PAID, masuk omzet, dan stok produk akan berkurang. Pastikan item, total, dan metode pembayaran sudah benar."
        confirmLabel="Ya, Bayar & Simpan Transaksi"
        cancelLabel="Batal"
        variant="warning"
        isLoading={pendingAction === "pay-now"}
        requireCheckbox
        checkboxLabel="Saya sudah cek item, total, dan metode pembayaran."
        onCancel={() => {
          if (!actionLoading) setConfirmAction(null);
        }}
        onConfirm={payNow}
      >
        <OrderConfirmDetails
          items={cart}
          itemCount={cartItemCount}
          orderMode={orderMode}
          subtotal={subtotal}
          serviceCharge={serviceCharge}
          tax={tax}
          total={total}
          paymentMethod={paymentMethod}
          paidAmount={paymentMethod === "cash" ? paidAmount : undefined}
          changeAmount={paymentMethod === "cash" ? changeAmount : undefined}
          note="Gunakan ini untuk item siap jual seperti pastry, minuman botol, atau produk display."
        />
      </ConfirmDialog>
      <ProductOptionSheet
        product={selectedProduct}
        open={Boolean(selectedProduct)}
        contextLabel="POS kasir manual"
        scrollMode="contained"
        onClose={() => setSelectedProduct(null)}
        onAdd={addConfiguredProduct}
      />
    </>
  );
}

function CashPaymentPanel({
  total,
  paidAmount,
  paidAmountInput,
  changeAmount,
  onInputChange,
  onQuickAmount
}: {
  total: number;
  paidAmount: number;
  paidAmountInput: string;
  changeAmount: number;
  onInputChange: (value: string) => void;
  onQuickAmount: (value: number) => void;
}) {
  const insufficient = paidAmount < total;

  return (
    <div className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-3">
      <FormField
        label="Uang dibayar pelanggan"
        error={insufficient ? "Nominal pembayaran kurang" : undefined}
        helper={!insufficient ? "Masukkan nominal Rupiah penuh." : undefined}
      >
        <div className="relative">
          <Banknote className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
          <PremiumInput
            value={paidAmountInput}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="Rp 0"
            inputMode="numeric"
            className="pl-9 text-base font-semibold tabular-nums"
          />
        </div>
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="premium-press min-h-10 rounded-xl border border-primary/20 bg-background px-3 text-xs font-semibold text-primary transition hover:bg-primary/10"
          onClick={() => onQuickAmount(total)}
        >
          Uang pas
        </button>
        {cashQuickAmounts.map((amount) => (
          <button
            key={amount}
            type="button"
            className="premium-press min-h-10 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-secondary"
            onClick={() => onQuickAmount(amount)}
          >
            {formatCurrency(amount)}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-background/78 p-3 text-sm">
        <Row label="Total belanja" value={total} />
        <Row label="Uang dibayar" value={paidAmount} />
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2 font-semibold">
          <span>Kembalian</span>
          <span className="tabular-nums">{formatCurrency(changeAmount)}</span>
        </div>
      </div>
    </div>
  );
}

function CategoryButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition sm:h-10 sm:px-4 ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-muted-foreground hover:text-foreground"
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between py-1 text-muted-foreground">
      <span>{label}</span>
      <span className="text-foreground tabular-nums">{formatCurrency(value)}</span>
    </div>
  );
}

function OrderConfirmDetails({
  items,
  itemCount,
  orderMode,
  subtotal,
  serviceCharge,
  tax,
  total,
  paymentMethod,
  paidAmount,
  changeAmount,
  note
}: {
  items: CartItem[];
  itemCount: number;
  orderMode: "walk-in" | "takeaway";
  subtotal: number;
  serviceCharge: number;
  tax: number;
  total: number;
  paymentMethod?: "cash" | "qris" | "card" | "transfer";
  paidAmount?: number;
  changeAmount?: number;
  note?: string;
}) {
  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <InfoPill label="Jumlah item" value={`${itemCount} item`} />
        <InfoPill label="Order type" value={orderMode === "takeaway" ? "Takeaway" : "Walk-in"} />
        {paymentMethod ? <InfoPill label="Metode bayar" value={paymentMethod.toUpperCase()} /> : null}
        <InfoPill label="Total estimasi" value={formatCurrency(total)} />
        {paymentMethod === "cash" && typeof paidAmount === "number" ? (
          <InfoPill label="Uang dibayar" value={formatCurrency(paidAmount)} />
        ) : null}
        {paymentMethod === "cash" && typeof changeAmount === "number" ? (
          <InfoPill label="Kembalian" value={formatCurrency(changeAmount)} />
        ) : null}
      </div>
      <div className="max-h-44 space-y-2 overflow-y-auto rounded-2xl border border-border bg-card/70 p-3">
        {items.map((item) => (
          <div key={item.id} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-semibold">{item.quantity}x {item.productName}</span>
              {item.modifiers.length ? (
                <span className="block truncate text-xs text-muted-foreground">{formatModifiers(item)}</span>
              ) : null}
              {item.note ? <span className="block truncate text-xs text-muted-foreground">Catatan: {item.note}</span> : null}
            </span>
            <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-background/70 p-3">
        <Row label="Subtotal" value={subtotal} />
        <Row label="Service" value={serviceCharge} />
        <Row label="Pajak" value={tax} />
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatCurrency(total)}</span>
        </div>
      </div>
      {note ? <p className="rounded-2xl bg-background/70 p-3 text-xs leading-5 text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-background/70 p-3">
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function formatModifiers(item: CartItem) {
  return item.modifiers.map((modifier) => modifier.valueName).join(" · ");
}

function parseRupiahInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return 0;
  return Math.min(Number(digits), Number.MAX_SAFE_INTEGER);
}

function formatRupiahInput(value: number) {
  return value > 0 ? formatCurrency(value) : "";
}

async function refreshCartAfterInvalidResponse(
  data: PosApiResponse,
  fetchProductCatalog: () => Promise<Product[] | null>,
  setCart: (value: CartItem[] | ((current: CartItem[]) => CartItem[])) => void,
  toast: ReturnType<typeof useToast>
) {
  const invalidProductIds = getInvalidProductIds(data);
  const latestProducts = await fetchProductCatalog().catch(() => null);

  setCart((current) => {
    const filtered = invalidProductIds.length
      ? current.filter((item) => !invalidProductIds.includes(item.productId))
      : [];

    return latestProducts ? reconcileCartWithProducts(filtered, latestProducts).items : filtered;
  });

  toast.success(
    "Keranjang diperbarui karena ada produk yang sudah berubah.",
    "Silakan cek pesanan lagi."
  );
}

function isInvalidCartResponse(data: PosApiResponse) {
  const message = `${data.message ?? data.error ?? ""}`.toLowerCase();
  return (
    data.code === invalidCartItemCode ||
    message.includes("produk tidak valid") ||
    message.includes("keranjang sudah tidak valid") ||
    message.includes("menu berubah")
  );
}

function getInvalidProductIds(data: PosApiResponse) {
  return Array.isArray(data.invalidProductIds)
    ? data.invalidProductIds.filter((productId): productId is string => typeof productId === "string" && productId.length > 0)
    : [];
}

function reconcileCartWithProducts(items: CartItem[], products: Product[]) {
  const productById = new Map(products.map((product) => [product.id, product]));
  let changed = false;
  let removedCount = 0;
  const nextItems: CartItem[] = [];

  items.forEach((item) => {
    const product = productById.get(item.productId);
    const normalized = product ? normalizeCartItemAgainstProduct(item, product) : null;

    if (!normalized) {
      changed = true;
      removedCount += 1;
      return;
    }

    if (cartItemChanged(item, normalized)) {
      changed = true;
    }
    nextItems.push(normalized);
  });

  return { items: nextItems, changed, removedCount };
}

function normalizeCartItemAgainstProduct(item: CartItem, product: Product): CartItem | null {
  if (product.isActive === false || product.availability === "sold-out") {
    return null;
  }

  const selectedByOption = new Map<string, string[]>();
  const resolvedModifiers: CartItem["modifiers"] = [];

  for (const modifier of item.modifiers) {
    const option = resolveProductOption(product, modifier);
    if (!option) return null;

    const value = resolveProductOptionValue(option, modifier);
    if (!value?.available) return null;

    const currentValues = selectedByOption.get(option.id) ?? [];
    selectedByOption.set(option.id, [...currentValues, value.id]);
    resolvedModifiers.push({
      optionId: option.id,
      optionName: option.name,
      valueId: value.id,
      valueName: value.name,
      priceDelta: value.priceDelta
    });
  }

  for (const option of product.options ?? []) {
    const visible = !option.appliesWhen || selectedByOption.get(option.appliesWhen.optionId)?.includes(option.appliesWhen.valueId);
    const selectedValueIds = selectedByOption.get(option.id) ?? [];

    if (!visible && selectedValueIds.length) return null;
    if (visible && option.required && !selectedValueIds.length) return null;
    if (visible && option.type === "single" && selectedValueIds.length > 1) return null;

    for (const valueId of selectedValueIds) {
      const value = option.values.find((candidate) => candidate.id === valueId);
      if (!value?.available) return null;
    }
  }

  const modifierTotal = resolvedModifiers.reduce((sum, modifier) => sum + modifier.priceDelta, 0);
  return {
    ...item,
    productName: product.name,
    categoryId: product.categoryId,
    image: resolveProductImage(product),
    basePrice: product.price,
    totalPrice: product.price + modifierTotal,
    modifiers: resolvedModifiers
  };
}

function resolveProductOption(product: Product, modifier: CartItem["modifiers"][number]) {
  if (modifier.optionId) {
    const byId = product.options?.find((option) => option.id === modifier.optionId);
    if (byId) return byId;
  }

  const incomingName = normalizeCartOptionName(modifier.optionName);
  return product.options?.find((option) => normalizeCartOptionName(option.name) === incomingName) ?? null;
}

function resolveProductOptionValue(
  option: NonNullable<Product["options"]>[number],
  modifier: CartItem["modifiers"][number]
) {
  if (modifier.valueId) {
    const byId = option.values.find((value) => value.id === modifier.valueId);
    if (byId) return byId;
  }

  const incomingName = normalizeCartOptionName(modifier.valueName);
  return option.values.find((value) => normalizeCartOptionName(value.name) === incomingName) ?? null;
}

function normalizeCartOptionName(value: string) {
  return value.trim().toLowerCase().replaceAll(/[^a-z0-9]+/g, " ");
}

function cartItemChanged(current: CartItem, next: CartItem) {
  return (
    current.productName !== next.productName ||
    current.categoryId !== next.categoryId ||
    current.image !== next.image ||
    current.basePrice !== next.basePrice ||
    current.totalPrice !== next.totalPrice ||
    JSON.stringify(current.modifiers) !== JSON.stringify(next.modifiers)
  );
}

function formatApiError(data: { message?: string; error?: string; details?: unknown }, fallback: string) {
  const detail = Array.isArray(data.details) && data.details[0] && typeof data.details[0] === "object"
    ? "message" in data.details[0]
      ? String((data.details[0] as { message?: unknown }).message)
      : ""
    : "";

  return detail ? `${data.message ?? data.error ?? fallback}: ${detail}` : data.message ?? data.error ?? fallback;
}
