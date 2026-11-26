"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type DragEvent,
  type FormEvent,
  type ReactNode,
  type SetStateAction
} from "react";
import { CheckCircle2, Edit3, ImagePlus, MoreVertical, PackageOpen, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, FormFooter, PremiumInput, PremiumSelect, PremiumTextarea, SearchInput, ToggleSwitch } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ReauthDialog } from "@/components/ui/reauth-dialog";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { ProductPrice } from "@/components/products/product-price";
import { mockCategories, mockProducts } from "@/data/mock-products";
import { productImagePlaceholder, resolveProductImage } from "@/lib/product-image";
import { formatProductBadgeLabel, productBadgeToneClass } from "@/lib/product-display";
import { hasFreshReauth, withReauthHeader } from "@/lib/reauth-client";
import { canEditProduct } from "@/lib/role-permissions";
import type { Category, Product } from "@/types/outletmu";

type ProductsResponse = {
  error?: string;
  categories?: Category[];
  products?: Product[];
};

type ProductSaveResponse = {
  error?: string;
  message?: string;
  details?: Array<{
    path?: string;
    message?: string;
  }>;
};

type ProductImageUploadResponse = {
  error?: string;
  message?: string;
  imageUrl?: string;
  data?: {
    imageUrl?: string;
  };
};

type DashboardRole = "ADMIN" | "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "STAFF";

type SessionResponse = {
  user?: { role?: DashboardRole };
};

type ProductForm = {
  name: string;
  categoryId: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  cost: string;
  stock: string;
  lowStockThreshold: string;
  description: string;
  image: string;
  isActive: boolean;
  soldOut: boolean;
  badges: string[];
  badgeInput: string;
  options: ProductOptionGroupForm[];
};

type ProductFormErrorField =
  | "name"
  | "categoryId"
  | "sku"
  | "price"
  | "compareAtPrice"
  | "cost"
  | "stock"
  | "lowStockThreshold"
  | "image";

type ProductFormErrors = Partial<Record<ProductFormErrorField, string>>;

type ProductOptionGroupForm = {
  id?: string;
  clientId: string;
  name: string;
  type: "single" | "multiple";
  required: boolean;
  values: ProductOptionValueForm[];
};

type ProductOptionValueForm = {
  id?: string;
  clientId: string;
  name: string;
  priceDelta: string;
  available: boolean;
};

type OptionDeleteTarget =
  | { type: "group"; groupClientId: string; label: string }
  | { type: "value"; groupClientId: string; valueClientId: string; label: string };

type OptionTemplate = {
  label: string;
  group: {
    name: string;
    type: "single" | "multiple";
    required: boolean;
    values: Array<[string, number]>;
  };
};

const createDefaultForm = (): ProductForm => ({
  name: "",
  categoryId: "",
  sku: "",
  price: "",
  compareAtPrice: "",
  cost: "0",
  stock: "0",
  lowStockThreshold: "5",
  description: "",
  image: "",
  isActive: true,
  soldOut: false,
  badges: [],
  badgeInput: "",
  options: []
});

const badgeShortcuts = ["Best Seller", "New", "Promo", "Recommended", "Limited", "Paket Hemat", "Favorit", "Spicy", "Signature"];

const optionTemplates: OptionTemplate[] = [
  {
    label: "Temperature",
    group: {
      name: "Temperature",
      type: "single" as const,
      required: true,
      values: [
        ["Hot", 0],
        ["Ice", 0]
      ]
    }
  },
  {
    label: "Level gula",
    group: {
      name: "Level gula",
      type: "single" as const,
      required: false,
      values: [
        ["Normal", 0],
        ["Less sugar", 0],
        ["No sugar", 0]
      ]
    }
  },
  {
    label: "Susu",
    group: {
      name: "Susu",
      type: "single" as const,
      required: false,
      values: [
        ["Fresh milk", 0],
        ["Oat milk", 7000],
        ["Almond milk", 8000]
      ]
    }
  },
  {
    label: "Add-ons",
    group: {
      name: "Add-ons",
      type: "multiple" as const,
      required: false,
      values: [
        ["Extra shot", 8000],
        ["Ice cream", 10000],
        ["Whipped cream", 6000]
      ]
    }
  }
];

export function ProductManagement() {
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>(mockCategories);
  const [products, setProducts] = useState<Product[]>(mockProducts);
  const [source, setSource] = useState<"api" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthAfter, setReauthAfter] = useState<(() => void) | null>(null);
  const [form, setForm] = useState<ProductForm>(() => createDefaultForm());
  const [formErrors, setFormErrors] = useState<ProductFormErrors>({});
  const [role, setRole] = useState<DashboardRole | null>(null);
  const [optionDeleteTarget, setOptionDeleteTarget] = useState<OptionDeleteTarget | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as ProductsResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/products";
        return;
      }

      if (!response.ok || !data.products || !data.categories) {
        setSource("mock");
        setProducts(mockProducts);
        setCategories(mockCategories);
        toast.error("Produk memakai data demo", data.error ?? "Database belum aktif.");
        return;
      }

      setSource("api");
      setProducts(data.products);
      setCategories(data.categories);
    } catch {
      setSource("mock");
      setProducts(mockProducts);
      setCategories(mockCategories);
      toast.error("Produk memakai data demo", "API belum bisa diakses atau database belum aktif.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json() as Promise<SessionResponse>)
      .then((data) => {
        if (active) setRole(data.user?.role ?? null);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const categoryById = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories]);
  const canManageCost = canEditProduct(role);
  const priceNumber = Number(form.price);
  const costNumber = Number(form.cost);
  const showCostWarning =
    canManageCost &&
    Number.isFinite(priceNumber) &&
    Number.isFinite(costNumber) &&
    form.price.trim() !== "" &&
    form.cost.trim() !== "" &&
    priceNumber < costNumber;

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return products;
    return products.filter((product) =>
      [product.name, product.sku, product.description, categoryById.get(product.categoryId) ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(normalized)
    );
  }, [categoryById, products, query]);

  const openCreate = () => {
    setEditingProduct(null);
    setFormErrors({});
    setImageUploading(false);
    setForm({ ...createDefaultForm(), categoryId: categories[0]?.id ?? "" });
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditingProduct(product);
    setFormErrors({});
    setImageUploading(false);
    setForm({
      name: product.name,
      categoryId: product.categoryId,
      sku: product.sku,
      price: String(product.price),
      compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : "",
      cost: String(product.cost ?? 0),
      stock: String(product.stock),
      lowStockThreshold: String(product.lowStockThreshold),
      description: product.description,
      image: getStoredProductImage(product),
      isActive: product.isActive ?? true,
      soldOut: product.availability === "sold-out",
      badges: product.badges ?? [],
      badgeInput: "",
      options: productOptionsToForm(product)
    });
    setModalOpen(true);
  };

  const updateFormValue = <K extends keyof ProductForm>(field: K, value: ProductForm[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    clearProductFormError(field, setFormErrors);
  };

  const submitProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (source === "mock") {
      toast.error("Database belum aktif", "Tambah/edit produk butuh PostgreSQL dan session login.");
      return;
    }

    const nextFormErrors = validateProductForm(form, canManageCost);
    if (Object.keys(nextFormErrors).length) {
      setFormErrors(nextFormErrors);
      toast.error("Produk gagal disimpan", getFirstProductFormError(nextFormErrors));
      return;
    }

    if (imageUploading) {
      toast.error("Tunggu upload foto selesai", "Produk belum bisa disimpan saat foto masih diunggah.");
      return;
    }

    const optionError = validateProductOptionForm(form.options);
    if (optionError) {
      toast.error("Opsi produk belum lengkap", optionError);
      return;
    }

    setSaving(true);
    const cost = form.cost;
    const optionGroups = buildProductOptionsPayload(form.options);
    const payload = {
      name: form.name,
      categoryId: form.categoryId,
      sku: form.sku,
      description: form.description,
      image: form.image,
      imageUrl: form.image,
      isActive: form.isActive,
      soldOut: form.soldOut,
      price: Number(form.price),
      compareAtPrice: form.compareAtPrice.trim() ? Number(form.compareAtPrice) : null,
      ...(canManageCost ? { cost: Number(cost) } : {}),
      stock: Number(form.stock),
      lowStockThreshold: Number(form.lowStockThreshold),
      badges: normalizeFormBadges(form.badges),
      optionGroups
    };

    try {
      const response = await fetch(editingProduct ? `/api/products/${editingProduct.id}` : "/api/products", {
        method: editingProduct ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await response.json().catch(() => ({}))) as ProductSaveResponse;

      if (!response.ok) {
        const serverFormErrors = getProductFormErrorsFromDetails(data.details);
        if (Object.keys(serverFormErrors).length) {
          setFormErrors(serverFormErrors);
        }
        toast.error("Produk gagal disimpan", getProductSaveErrorMessage(data, serverFormErrors));
        return;
      }

      toast.success(editingProduct ? "Produk diperbarui" : "Produk ditambahkan");
      setModalOpen(false);
      await loadProducts();
    } catch {
      toast.error("Produk gagal disimpan", "API belum bisa diakses.");
    } finally {
      setSaving(false);
    }
  };

  const patchProduct = async (product: Product, payload: Record<string, unknown>, successMessage: string) => {
    if (source === "mock") {
      toast.error("Database belum aktif", "Action produk butuh PostgreSQL dan session login.");
      return;
    }

    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        toast.error("Produk gagal diperbarui", data.error ?? "Coba lagi.");
        return;
      }

      toast.success(successMessage);
      await loadProducts();
    } catch {
      toast.error("Produk gagal diperbarui", "API belum bisa diakses.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteProduct) return;
    if (source === "mock") {
      toast.error("Database belum aktif", "Hapus produk butuh PostgreSQL dan session login.");
      return;
    }

    try {
      const response = await fetch(`/api/products/${deleteProduct.id}`, {
        method: "DELETE",
        headers: withReauthHeader()
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        toast.error("Produk gagal dihapus", data.error ?? "Coba lagi.");
        return;
      }

      toast.success("Produk dihapus");
      setDeleteProduct(null);
      await loadProducts();
    } catch {
      toast.error("Produk gagal dihapus", "API belum bisa diakses.");
    }
  };

  const confirmOptionDelete = () => {
    if (!optionDeleteTarget) return;

    if (optionDeleteTarget.type === "group") {
      removeOptionGroup(optionDeleteTarget.groupClientId, setForm);
    } else {
      removeOptionValue(optionDeleteTarget.groupClientId, optionDeleteTarget.valueClientId, setForm);
    }

    setOptionDeleteTarget(null);
  };

  return (
    <>
      <PageHeader
        eyebrow="Menu management"
        title="Produk dan menu"
        description="Kelola produk, harga, stok, status jual, badge, dan modifier QR order."
        action={
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            Tambah Produk
          </Button>
        }
      />

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Daftar produk</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                {products.length} produk · mode {source === "api" ? "database" : "demo fallback"}
              </p>
            </div>
            <Badge variant={source === "api" ? "success" : "secondary"}>
              {source === "api" ? "API aktif" : "Demo"}
            </Badge>
          </div>
          <SearchInput
            className="max-w-xl"
            id="product-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari produk, kategori, atau SKU"
          />
        </CardHeader>
        <CardContent>
          {loading ? (
            <ProductSkeleton />
          ) : filteredProducts.length ? (
            <>
              <div className="space-y-3 md:hidden">
                {filteredProducts.map((product) => (
                  <ProductMobileCard
                    key={product.id}
                    product={product}
                    categoryName={categoryById.get(product.categoryId) ?? "Tanpa kategori"}
                    canManage={canManageCost}
                    onEdit={() => openEdit(product)}
                    onToggleSoldOut={() => patchProduct(product, { soldOut: product.availability === "available" }, "Status sold out diperbarui")}
                    onToggleActive={() => patchProduct(product, { isActive: !(product.isActive ?? true) }, "Status aktif diperbarui")}
                    onDelete={() => requestReauth(() => setDeleteProduct(product))}
                  />
                ))}
              </div>

              <div className="hidden md:block">
                <DataTable>
                  <THead>
                    <TR>
                      <TH>Produk</TH>
                      <TH>Kategori</TH>
                      <TH>Harga</TH>
                      <TH>Stok</TH>
                      <TH>Status</TH>
                      <TH className="text-right">Aksi</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {filteredProducts.map((product) => (
                      <TR key={product.id}>
                        <TD>
                          <div className="flex items-center gap-3">
                            <div
                              className="size-12 shrink-0 rounded-xl bg-cover bg-center bg-muted"
                              style={{ backgroundImage: `url(${resolveProductImage(product)})` }}
                              aria-label={product.name}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold">{product.name}</p>
                              <p className="text-xs text-muted-foreground">{product.sku}</p>
                              <div className="mt-1 flex flex-wrap gap-1.5">
                                <ProductBadgePills badges={product.badges} />
                                {product.options?.length ? (
                                  <span className="rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground dark:border-white/10">
                                    {product.options.length} opsi
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </TD>
                        <TD>{categoryById.get(product.categoryId) ?? "Tanpa kategori"}</TD>
                        <TD>
                          <ProductPrice product={product} size="sm" showBadge />
                        </TD>
                        <TD className="tabular-nums">{product.stock}</TD>
                        <TD>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant={product.availability === "available" ? "success" : "destructive"}>
                              {product.availability === "available" ? "Tersedia" : "Sold out"}
                            </Badge>
                            {product.isActive === false ? <Badge variant="secondary">Nonaktif</Badge> : null}
                          </div>
                        </TD>
                        <TD>
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => openEdit(product)}>
                              <Edit3 className="size-4" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => patchProduct(product, { soldOut: product.availability === "available" }, "Status sold out diperbarui")}
                            >
                              {product.availability === "available" ? "Sold out" : "Restock"}
                            </Button>
                            <details className="relative">
                              <summary
                                className="flex h-10 list-none items-center justify-center rounded-xl border border-border bg-background px-2.5 transition hover:bg-secondary dark:border-white/10"
                                aria-label={`Action lanjutan ${product.name}`}
                              >
                                <MoreVertical className="size-4" />
                              </summary>
                              <div className="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-2xl border border-border bg-popover p-1 text-sm shadow-panel dark:border-white/10">
                                <ProductDropdownButton
                                  onClick={() => patchProduct(product, { isActive: !(product.isActive ?? true) }, "Status aktif diperbarui")}
                                >
                                  {(product.isActive ?? true) ? "Nonaktifkan" : "Aktifkan"}
                                </ProductDropdownButton>
                                <ProductDropdownButton danger onClick={() => requestReauth(() => setDeleteProduct(product))} icon={<Trash2 className="size-4" />}>
                                  Hapus produk
                                </ProductDropdownButton>
                              </div>
                            </details>
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </DataTable>
              </div>
            </>
          ) : (
            <EmptyState title="Produk tidak ditemukan" description="Ubah pencarian atau tambahkan produk baru." />
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        title={editingProduct ? "Edit produk" : "Tambah produk"}
        description="Gunakan field terstruktur agar menu pelanggan dan POS tetap rapi."
        onClose={() => {
          setModalOpen(false);
          setFormErrors({});
          setImageUploading(false);
        }}
        className="max-h-[90vh] max-w-4xl overflow-hidden"
      >
        <form className="flex max-h-[calc(90vh-96px)] min-h-0 flex-col" onSubmit={submitProduct}>
          <div className="grid min-h-0 min-w-0 flex-1 gap-4 overflow-y-auto p-4 sm:p-5 md:grid-cols-2">
            <Field label="Nama produk" value={form.name} error={formErrors.name} onChange={(value) => updateFormValue("name", value)} />
            <FormField label="Kategori" error={formErrors.categoryId}>
              <PremiumSelect
                value={form.categoryId}
                onChange={(categoryId) => updateFormValue("categoryId", categoryId)}
                options={categories.map((category) => ({ value: category.id, label: category.name }))}
                placeholder="Pilih kategori"
              />
            </FormField>
            <Field label="SKU opsional" value={form.sku} error={formErrors.sku} onChange={(value) => updateFormValue("sku", value)} />
          <Field
            label="Harga dasar"
            type="number"
            value={form.price}
            error={formErrors.price}
            onChange={(value) => updateFormValue("price", value)}
          />
          <FormField
            label="Harga sebelum promo"
            helper="Opsional. Isi lebih besar dari harga dasar untuk menampilkan harga coret dan hemat."
            error={formErrors.compareAtPrice}
          >
            <PremiumInput
              type="number"
              min={0}
              value={form.compareAtPrice}
              onChange={(event) => updateFormValue("compareAtPrice", event.target.value)}
              placeholder="Contoh: 35000"
            />
          </FormField>
          {canManageCost ? (
            <FormField
              label="HPP / Modal per item"
              helper="Dipakai untuk menghitung laba kotor. Tidak tampil ke kasir/pelanggan."
            >
              <PremiumInput
                type="number"
                min={0}
                value={form.cost}
                onChange={(event) => updateFormValue("cost", event.target.value)}
              />
              {formErrors.cost ? (
                <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                  {formErrors.cost}
                </p>
              ) : null}
              {showCostWarning ? (
                <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-200">
                  Harga jual lebih kecil dari HPP. Produk tetap bisa disimpan, tetapi margin akan negatif.
                </p>
              ) : null}
            </FormField>
          ) : null}
          <Field
            label="Stok awal"
            type="number"
            value={form.stock}
            error={formErrors.stock}
            onChange={(value) => updateFormValue("stock", value)}
          />
          <Field
            label="Low stock threshold"
            type="number"
            value={form.lowStockThreshold}
            error={formErrors.lowStockThreshold}
            onChange={(value) => updateFormValue("lowStockThreshold", value)}
          />
          <ProductImageUpload
            value={form.image}
            error={formErrors.image}
            onChange={(value) => updateFormValue("image", value)}
            onUploadingChange={setImageUploading}
          />
          <FormField label="Deskripsi" helper="Tampil di menu pelanggan, jaga tetap singkat." className="md:col-span-2">
            <PremiumTextarea
              value={form.description}
              onChange={(event) => updateFormValue("description", event.target.value)}
              placeholder="Deskripsi singkat yang tampil di menu pelanggan"
            />
          </FormField>
          <div className="grid gap-2 md:col-span-2 md:grid-cols-2">
            <ToggleSwitch label="Aktif" checked={form.isActive} onChange={(value) => updateFormValue("isActive", value)} />
            <ToggleSwitch label="Sold out" checked={form.soldOut} onChange={(value) => updateFormValue("soldOut", value)} />
          </div>
          <div className="space-y-4 rounded-[24px] border border-border bg-secondary/24 p-4 shadow-sm md:col-span-2 sm:p-5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Badge produk</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Badge tampil di halaman produk, menu pelanggan, dan POS sebagai pill kecil.
                </p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <PremiumInput
                value={form.badgeInput}
                onChange={(event) => updateFormValue("badgeInput", event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addBadgeToForm(form.badgeInput, setForm);
                }}
                placeholder="Contoh: Promo, Signature, Paket Hemat"
              />
              <Button className="min-h-11" variant="outline" onClick={() => addBadgeToForm(form.badgeInput, setForm)}>
                <Plus className="size-4" />
                Tambah badge
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 rounded-2xl border border-border/70 bg-background/50 p-2 dark:border-white/10">
              {badgeShortcuts.map((badge) => (
                <button
                  key={badge}
                  type="button"
                  className="premium-press min-h-9 rounded-full border border-border bg-background/72 px-3 text-xs font-semibold text-muted-foreground transition hover:-translate-y-0.5 hover:bg-secondary hover:text-foreground dark:border-white/10"
                  onClick={() => addBadgeToForm(badge, setForm)}
                >
                  {badge}
                </button>
              ))}
            </div>
            <div className="rounded-2xl border border-dashed border-border/70 bg-background/45 p-3 dark:border-white/10">
              <ProductBadgePills badges={form.badges} onRemove={(badge) => removeBadgeFromForm(badge, setForm)} />
            </div>
          </div>
          <div className="space-y-4 rounded-[24px] border border-border bg-secondary/24 p-4 shadow-sm md:col-span-2 sm:p-5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Opsi produk</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Tambahkan pilihan seperti level gula, susu, atau add-ons dengan harga tambahan.
                </p>
              </div>
              <Button className="min-h-10 w-full sm:w-auto" variant="outline" size="sm" onClick={() => addEmptyOptionGroup(setForm)}>
                <Plus className="size-4" />
                Tambah opsi
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 rounded-2xl border border-border/70 bg-background/50 p-2 dark:border-white/10">
              {optionTemplates.map((template) => (
                <button
                  key={template.label}
                  type="button"
                  className="premium-press min-h-9 rounded-full border border-border bg-background/72 px-3 text-xs font-semibold text-muted-foreground transition hover:-translate-y-0.5 hover:bg-secondary hover:text-foreground dark:border-white/10"
                  onClick={() => addOptionTemplate(template.group, setForm)}
                >
                  {template.label}
                </button>
              ))}
            </div>
            {form.options.length ? (
              <div className="space-y-3">
                {form.options.map((group) => (
                  <OptionGroupEditor
                    key={group.clientId}
                    group={group}
                    setForm={setForm}
                    onRequestRemoveGroup={(target) => setOptionDeleteTarget(target)}
                    onRequestRemoveValue={(target) => setOptionDeleteTarget(target)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-background/50 px-3 py-4 text-sm text-muted-foreground dark:border-white/10">
                Belum ada opsi. Produk tetap bisa dijual tanpa modifier.
              </p>
            )}
          </div>
          </div>
          <FormFooter className="mx-0 mb-0 shrink-0 sm:mx-0 sm:mb-0">
            <Button
              variant="outline"
              onClick={() => {
                setModalOpen(false);
                setFormErrors({});
                setImageUploading(false);
              }}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving || imageUploading}>
              {imageUploading ? "Mengunggah foto..." : saving ? "Menyimpan..." : editingProduct ? "Simpan produk" : "Tambah produk"}
            </Button>
          </FormFooter>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteProduct)}
        title="Hapus produk?"
        description="Produk akan disembunyikan dari POS dan menu pelanggan. Data order lama tetap aman."
        onClose={() => setDeleteProduct(null)}
      >
        <div className="flex justify-end gap-2 p-5">
          <Button variant="outline" onClick={() => setDeleteProduct(null)}>
            Batal
          </Button>
          <Button variant="destructive" onClick={confirmDelete}>
            Hapus produk
          </Button>
        </div>
      </Modal>
      <ConfirmDialog
        open={Boolean(optionDeleteTarget)}
        title={optionDeleteTarget?.type === "group" ? "Hapus group opsi?" : "Hapus pilihan opsi?"}
        description={
          optionDeleteTarget?.type === "group"
            ? "Group opsi ini dan semua pilihannya akan dihapus dari form produk ini."
            : "Pilihan ini akan dihapus dari group opsi pada form produk ini."
        }
        confirmLabel={optionDeleteTarget?.type === "group" ? "Hapus group" : "Hapus pilihan"}
        cancelLabel="Batal"
        variant="danger"
        onCancel={() => setOptionDeleteTarget(null)}
        onConfirm={confirmOptionDelete}
      />
      <ReauthDialog
        open={reauthOpen}
        onCancel={() => {
          setReauthOpen(false);
          setReauthAfter(null);
        }}
        onVerified={() => {
          setReauthOpen(false);
          reauthAfter?.();
          setReauthAfter(null);
        }}
      />
    </>
  );

  function requestReauth(action: () => void) {
    if (hasFreshReauth()) {
      action();
      return;
    }
    setReauthAfter(() => action);
    setReauthOpen(true);
  }
}

function ProductMobileCard({
  product,
  categoryName,
  canManage,
  onEdit,
  onToggleSoldOut,
  onToggleActive,
  onDelete
}: {
  product: Product;
  categoryName: string;
  canManage: boolean;
  onEdit: () => void;
  onToggleSoldOut: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft dark:bg-background/34">
      <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-3">
        <div
          className="size-16 rounded-xl bg-cover bg-center bg-muted"
          style={{ backgroundImage: `url(${resolveProductImage(product)})` }}
          aria-label={product.name}
        />
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</h3>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{categoryName} · {product.sku}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <ProductBadgePills badges={product.badges} />
                {product.options?.length ? (
                  <span className="rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground dark:border-white/10">
                    {product.options.length} opsi
                  </span>
                ) : null}
              </div>
            </div>
            <Badge variant={product.availability === "available" ? "success" : "destructive"} className="shrink-0">
              {product.availability === "available" ? "Ready" : "Sold"}
            </Badge>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <MetricPill label="Harga" value={<ProductPrice product={product} size="sm" showBadge showSavings={false} />} />
            <MetricPill label="Stok" value={`${product.stock}`} />
          </div>
        </div>
      </div>
      {canManage ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Edit3 className="size-4" />
            Edit
          </Button>
          <Button variant="outline" size="sm" onClick={onToggleSoldOut}>
            {product.availability === "available" ? "Sold out" : "Restock"}
          </Button>
          <Button variant="outline" size="sm" onClick={onToggleActive}>
            {(product.isActive ?? true) ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          <Button variant="destructive" size="sm" onClick={onDelete}>
            <Trash2 className="size-4" />
            Hapus
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function MetricPill({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl bg-secondary/70 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <div className="mt-0.5 min-w-0 font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  error,
  helper,
  className
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  error?: string;
  helper?: string;
  className?: string;
}) {
  return (
    <FormField label={label} error={error} helper={helper} className={className}>
      <PremiumInput type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}

function ProductImageUpload({
  value,
  error,
  onChange,
  onUploadingChange
}: {
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const actionSequenceRef = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const trimmedValue = value.trim();
  const hasPreview = isPreviewImageValue(trimmedValue);

  const setUploadState = (nextUploading: boolean) => {
    setUploading(nextUploading);
    onUploadingChange?.(nextUploading);
  };

  const showUploadError = () => {
    toast.error("Foto gagal diunggah. Gunakan JPG, PNG, atau WEBP maksimal 3MB.");
  };

  const uploadFile = async (file: File) => {
    if (uploading) return;

    if (!isAcceptedProductImageFile(file)) {
      showUploadError();
      return;
    }

    const sequence = actionSequenceRef.current + 1;
    actionSequenceRef.current = sequence;
    setUploadState(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/uploads/product-image", {
        method: "POST",
        body
      });
      const data = (await response.json().catch(() => ({}))) as ProductImageUploadResponse;
      const imageUrl = data.imageUrl ?? data.data?.imageUrl;

      if (!response.ok || !imageUrl) {
        showUploadError();
        return;
      }

      if (actionSequenceRef.current === sequence) {
        onChange(imageUrl);
      }
    } catch {
      showUploadError();
    } finally {
      setUploadState(false);
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void uploadFile(file);
  };

  const handleUrlChange = (nextValue: string) => {
    actionSequenceRef.current += 1;
    onChange(nextValue);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    void uploadFile(file);
  };

  return (
    <div className="space-y-3 md:col-span-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Foto produk</span>
        {trimmedValue ? (
          <button
            type="button"
            className="text-xs font-semibold text-destructive transition hover:opacity-80"
            onClick={() => {
              actionSequenceRef.current += 1;
              onChange("");
            }}
          >
            Hapus foto
          </button>
        ) : null}
      </div>

      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.72fr)]">
        <div
          className={`relative h-40 overflow-hidden rounded-[24px] border border-dashed bg-secondary/45 transition sm:h-48 dark:bg-white/[0.03] ${
            dragging
              ? "border-primary bg-primary/10 ring-2 ring-primary/20"
              : error
                ? "border-destructive/60"
                : "border-border dark:border-white/10"
          } ${uploading ? "cursor-wait opacity-90" : "cursor-pointer"}`}
          role="button"
          tabIndex={0}
          aria-label="Upload foto produk"
          aria-disabled={uploading}
          onClick={() => {
            if (!uploading) fileInputRef.current?.click();
          }}
          onKeyDown={(event) => {
            if (uploading || (event.key !== "Enter" && event.key !== " ")) return;
            event.preventDefault();
            fileInputRef.current?.click();
          }}
          onDragEnter={(event) => {
            event.preventDefault();
            if (!uploading) setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            if (!uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileInputChange}
            disabled={uploading}
          />
          {hasPreview ? (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${trimmedValue.replace(/"/g, "%22")}")` }} />
          ) : null}
          <div
            className={`relative z-10 flex h-full w-full flex-col items-center justify-center rounded-xl p-4 text-center transition ${
              hasPreview ? "bg-slate-950/24 text-white opacity-0 backdrop-blur-sm hover:opacity-100" : "text-muted-foreground"
            }`}
          >
            <span className={`flex size-12 items-center justify-center rounded-2xl ${hasPreview ? "bg-white/15" : "bg-background"}`}>
              <ImagePlus className={`size-5 ${hasPreview ? "" : "text-primary"}`} />
            </span>
            <p className={`mt-3 text-sm font-semibold ${hasPreview ? "text-white" : "text-foreground"}`}>
              {uploading ? "Mengunggah foto..." : hasPreview ? "Preview gambar produk" : "Pilih atau drop foto"}
            </p>
            <p className={`mt-1 text-xs leading-5 ${hasPreview ? "text-white/75" : "text-muted-foreground"}`}>
              Upload JPG, PNG, atau WEBP maksimal 3MB. Bisa juga pakai URL gambar publik.
            </p>
          </div>
        </div>

        <FormField
          label="URL gambar"
          helper="Tempel URL gambar publik. Kosongkan jika produk belum punya foto."
          error={error}
        >
          <PremiumInput
            value={value}
            onChange={(event) => handleUrlChange(event.target.value)}
            placeholder="https://images.unsplash.com/..."
          />
        </FormField>
      </div>

      <p className="rounded-2xl border border-dashed border-border/70 bg-background/50 px-3 py-2 text-xs leading-5 text-muted-foreground dark:border-white/10">
        Upload JPG, PNG, atau WEBP maksimal 3MB. Bisa juga pakai URL gambar publik.
      </p>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
      ))}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-border p-6 text-center">
      <PackageOpen className="size-10 text-muted-foreground" />
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function ProductDropdownButton({
  children,
  onClick,
  icon,
  danger = false
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-semibold transition hover:bg-secondary ${
        danger ? "text-destructive" : ""
      }`}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

function ProductBadgePills({ badges, onRemove }: { badges?: string[]; onRemove?: (badge: string) => void }) {
  if (!badges?.length) {
    return onRemove ? <p className="text-xs text-muted-foreground">Belum ada badge produk.</p> : null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {badges.map((badge) =>
        onRemove ? (
          <button
            key={badge}
            type="button"
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition hover:border-destructive/35 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30 ${productBadgeToneClass(badge)}`}
            onClick={() => onRemove(badge)}
            aria-label={`Hapus badge ${formatProductBadgeLabel(badge)}`}
          >
            {formatProductBadgeLabel(badge)}
            <Trash2 className="size-3.5" />
          </button>
        ) : (
          <span
            key={badge}
            className={`inline-flex min-h-6 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${productBadgeToneClass(badge)}`}
          >
            {formatProductBadgeLabel(badge)}
          </span>
        )
      )}
    </div>
  );
}

function OptionGroupEditor({
  group,
  setForm,
  onRequestRemoveGroup,
  onRequestRemoveValue
}: {
  group: ProductOptionGroupForm;
  setForm: Dispatch<SetStateAction<ProductForm>>;
  onRequestRemoveGroup: (target: Extract<OptionDeleteTarget, { type: "group" }>) => void;
  onRequestRemoveValue: (target: Extract<OptionDeleteTarget, { type: "value" }>) => void;
}) {
  return (
    <div className="rounded-[22px] border border-border bg-background/78 p-3 shadow-sm sm:p-4 dark:border-white/10 dark:bg-background/45">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_150px_118px] lg:items-end">
        <Field
          label="Nama group"
          value={group.name}
          onChange={(value) => updateOptionGroup(group.clientId, { name: value }, setForm)}
        />
        <FormField label="Jenis pilihan">
          <PremiumSelect
            value={group.type}
            onChange={(value) => updateOptionGroup(group.clientId, { type: value === "multiple" ? "multiple" : "single" }, setForm)}
            options={[
              { value: "single", label: "Pilih satu" },
              { value: "multiple", label: "Bisa pilih banyak" }
            ]}
          />
        </FormField>
        <ToggleSwitch
          label="Wajib dipilih"
          checked={group.required}
          onChange={(value) => updateOptionGroup(group.clientId, { required: value }, setForm)}
        />
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 w-full justify-center border-destructive/25 bg-destructive/5 px-3 text-destructive hover:bg-destructive/10"
          onClick={() =>
            onRequestRemoveGroup({
              type: "group",
              groupClientId: group.clientId,
              label: group.name.trim() || "Group opsi"
            })
          }
        >
          <Trash2 className="size-4" />
          Hapus
        </Button>
      </div>
      <div className="mt-4 space-y-2.5 rounded-2xl border border-border/70 bg-secondary/28 p-2.5 dark:border-white/10">
        {group.values.map((value) => (
          <div
            key={value.clientId}
            className="grid gap-2 rounded-2xl border border-border/60 bg-background/82 p-2.5 sm:grid-cols-[minmax(0,1fr)_160px_112px_116px] lg:grid-cols-[minmax(0,1fr)_170px_118px_118px] dark:border-white/10"
          >
            <PremiumInput
              value={value.name}
              onChange={(event) => updateOptionValue(group.clientId, value.clientId, { name: event.target.value }, setForm)}
              placeholder="Nama pilihan"
            />
            <PremiumInput
              type="number"
              min={0}
              value={value.priceDelta}
              onChange={(event) => updateOptionValue(group.clientId, value.clientId, { priceDelta: event.target.value }, setForm)}
              placeholder="Harga tambahan"
            />
            <OptionValueActiveToggle
              checked={value.available}
              onChange={(checked) => updateOptionValue(group.clientId, value.clientId, { available: checked }, setForm)}
            />
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 w-full justify-center border-destructive/25 bg-destructive/5 px-3 text-destructive hover:bg-destructive/10"
              onClick={() =>
                onRequestRemoveValue({
                  type: "value",
                  groupClientId: group.clientId,
                  valueClientId: value.clientId,
                  label: value.name.trim() || "Pilihan opsi"
                })
              }
              aria-label={`Hapus pilihan ${value.name || "opsi"}`}
            >
              <Trash2 className="size-4" />
              Hapus
            </Button>
          </div>
        ))}
        <Button className="min-h-10 w-full justify-center sm:w-auto" variant="outline" size="sm" onClick={() => addOptionValue(group.clientId, setForm)}>
          <Plus className="size-4" />
          Tambah pilihan
        </Button>
      </div>
    </div>
  );
}

function OptionValueActiveToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
        checked
          ? "border-success/25 bg-success/10 text-success"
          : "border-border bg-secondary/70 text-muted-foreground dark:border-white/10"
      }`}
      onClick={() => onChange(!checked)}
    >
      <span
        className={`flex size-5 items-center justify-center rounded-full border transition ${
          checked ? "border-success bg-success text-white dark:text-background" : "border-border bg-background dark:border-white/10"
        }`}
      >
        {checked ? <CheckCircle2 className="size-3.5" /> : null}
      </span>
      {checked ? "Aktif" : "Nonaktif"}
    </button>
  );
}

function productOptionsToForm(product: Product): ProductOptionGroupForm[] {
  return (product.options ?? []).map((option) => ({
    id: option.id,
    clientId: makeClientId(),
    name: option.name,
    type: option.type,
    required: option.required,
    values: option.values.map((value) => ({
      id: value.id,
      clientId: makeClientId(),
      name: value.name,
      priceDelta: String(value.priceDelta),
      available: value.available
    }))
  }));
}

function buildProductOptionsPayload(options: ProductOptionGroupForm[]) {
  return options
    .map((group, groupIndex) => ({
      id: group.id,
      name: group.name.trim(),
      type: group.type,
      required: group.required,
      sortOrder: groupIndex,
      values: group.values
        .map((value, valueIndex) => ({
          id: value.id,
          name: value.name.trim(),
          priceDelta: Math.max(0, Math.floor(Number(value.priceDelta) || 0)),
          available: value.available,
          isActive: value.available,
          sortOrder: valueIndex
        }))
        .filter((value) => value.name)
    }))
    .filter((group) => group.name && group.values.length);
}

function validateProductForm(form: ProductForm, canManageCost: boolean): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const name = form.name.trim();
  const sku = form.sku.trim();
  const price = parseRequiredInteger(form.price);
  const compareAtPrice = parseOptionalInteger(form.compareAtPrice);
  const cost = parseOptionalInteger(form.cost);
  const stock = parseRequiredInteger(form.stock);
  const lowStockThreshold = parseRequiredInteger(form.lowStockThreshold);
  const image = form.image.trim();

  if (!name) {
    errors.name = "Nama produk wajib diisi.";
  } else if (name.length > 120) {
    errors.name = "Nama produk maksimal 120 karakter.";
  }

  if (!form.categoryId.trim()) {
    errors.categoryId = "Kategori wajib dipilih.";
  }

  if (sku.length > 64) {
    errors.sku = "SKU maksimal 64 karakter.";
  }

  if (price === null) {
    errors.price = "Harga dasar wajib diisi dengan angka.";
  } else if (price <= 0) {
    errors.price = "Harga dasar harus lebih dari 0.";
  }

  if (compareAtPrice === "invalid") {
    errors.compareAtPrice = "Harga sebelum promo harus angka 0 atau lebih.";
  } else if (typeof compareAtPrice === "number" && price !== null && compareAtPrice <= price) {
    errors.compareAtPrice = "Harga sebelum promo harus lebih besar dari harga dasar.";
  }

  if (canManageCost && cost === "invalid") {
    errors.cost = "HPP harus angka 0 atau lebih.";
  }

  if (stock === null) {
    errors.stock = "Stok awal wajib diisi dengan angka 0 atau lebih.";
  }

  if (lowStockThreshold === null) {
    errors.lowStockThreshold = "Low stock threshold wajib diisi dengan angka 0 atau lebih.";
  }

  if (image.startsWith("data:image/") || image.startsWith("blob:")) {
    errors.image = "Gunakan upload foto produk, bukan data/blob lokal.";
  } else if (image && !isValidProductImageValue(image)) {
    errors.image = "Gunakan URL gambar publik atau path /uploads/products/ yang valid.";
  }

  return errors;
}

function parseRequiredInteger(value: string) {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) return null;
  return number;
}

function parseOptionalInteger(value: string): number | "invalid" | null {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) return "invalid";
  return number;
}

function getFirstProductFormError(errors: ProductFormErrors) {
  return Object.values(errors).find(Boolean) ?? "Periksa field produk yang ditandai.";
}

function clearProductFormError(field: keyof ProductForm, setFormErrors: Dispatch<SetStateAction<ProductFormErrors>>) {
  if (!isProductFormErrorField(field)) return;

  setFormErrors((current) => {
    if (!current[field]) return current;
    const next = { ...current };
    delete next[field];
    return next;
  });
}

function isProductFormErrorField(field: keyof ProductForm): field is ProductFormErrorField {
  return [
    "name",
    "categoryId",
    "sku",
    "price",
    "compareAtPrice",
    "cost",
    "stock",
    "lowStockThreshold",
    "image"
  ].includes(field);
}

function getProductFormErrorsFromDetails(details: ProductSaveResponse["details"]): ProductFormErrors {
  if (!Array.isArray(details)) return {};

  return details.reduce<ProductFormErrors>((errors, detail) => {
    const field = getProductErrorFieldFromPath(detail.path);
    if (!field || errors[field]) return errors;
    errors[field] = getFriendlyProductValidationMessage(field, detail.message);
    return errors;
  }, {});
}

function getProductErrorFieldFromPath(path?: string): ProductFormErrorField | null {
  const field = path?.split(".")[0];

  if (field === "imageUrl") return "image";
  if (field === "costPrice") return "cost";
  if (
    field === "name" ||
    field === "categoryId" ||
    field === "sku" ||
    field === "price" ||
    field === "compareAtPrice" ||
    field === "cost" ||
    field === "stock" ||
    field === "lowStockThreshold" ||
    field === "image"
  ) {
    return field;
  }

  return null;
}

function getFriendlyProductValidationMessage(field: ProductFormErrorField, message?: string) {
  if (message && !message.toLowerCase().includes("invalid")) return message;

  const fallback: Record<ProductFormErrorField, string> = {
    name: "Nama produk wajib diisi.",
    categoryId: "Kategori wajib dipilih.",
    sku: "SKU maksimal 64 karakter.",
    price: "Harga dasar harus lebih dari 0.",
    compareAtPrice: "Harga sebelum promo harus lebih besar dari harga dasar.",
    cost: "HPP harus angka 0 atau lebih.",
    stock: "Stok awal harus angka 0 atau lebih.",
    lowStockThreshold: "Low stock threshold harus angka 0 atau lebih.",
    image: "Gunakan URL gambar publik atau upload foto produk."
  };

  return fallback[field];
}

function getProductSaveErrorMessage(data: ProductSaveResponse, fieldErrors: ProductFormErrors) {
  const fieldError = getFirstProductFormError(fieldErrors);
  if (fieldError !== "Periksa field produk yang ditandai.") return fieldError;

  const message = data.error ?? data.message;
  if (!message || message === "Input tidak valid.") {
    return "Periksa nama, kategori, harga, stok, dan foto produk.";
  }

  return message;
}

function isHttpImageUrl(value: string) {
  return value.startsWith("http://") || value.startsWith("https://");
}

function getStoredProductImage(product: Pick<Product, "image" | "imageUrl">) {
  return product.imageUrl?.trim() || product.image?.trim() || "";
}

function isLocalProductUploadUrl(value: string) {
  return (
    (value.startsWith("/uploads/products/") || value.startsWith("/images/products/")) &&
    !value.includes("..") &&
    !value.includes("\\")
  );
}

function isValidProductImageValue(value: string) {
  return isHttpImageUrl(value) || isLocalProductUploadUrl(value);
}

function isPreviewImageValue(value: string) {
  return isValidProductImageValue(value) || value === fallbackImage;
}

function isAcceptedProductImageFile(file: File) {
  return acceptedProductImageTypes.has(file.type) && file.size > 0 && file.size <= maxProductImageFileSize;
}

function validateProductOptionForm(options: ProductOptionGroupForm[]) {
  const touchedGroups = options.filter(
    (group) => group.name.trim() || group.values.some((value) => value.name.trim() || value.priceDelta.trim())
  );

  for (const group of touchedGroups) {
    if (!group.name.trim()) {
      return "Nama group opsi wajib diisi atau hapus group kosong.";
    }

    if (!group.values.some((value) => value.name.trim())) {
      return `Tambahkan minimal satu pilihan untuk group ${group.name}.`;
    }

    const invalidPrice = group.values.find((value) => value.priceDelta.trim() && !Number.isFinite(Number(value.priceDelta)));
    if (invalidPrice) {
      return `Harga tambahan untuk ${invalidPrice.name || group.name} harus angka.`;
    }
  }

  return "";
}

function normalizeFormBadges(badges: string[]) {
  const seen = new Set<string>();
  return badges
    .map((badge) => badge.trim().replaceAll(/\s+/g, " "))
    .filter((badge) => {
      const key = badge.toLowerCase();
      if (!badge || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function addBadgeToForm(label: string, setForm: Dispatch<SetStateAction<ProductForm>>) {
  const normalized = label.trim().replaceAll(/\s+/g, " ");
  if (!normalized) return;
  setForm((current) => ({
    ...current,
    badgeInput: "",
    badges: normalizeFormBadges([...current.badges, normalized]).slice(0, 12)
  }));
}

function removeBadgeFromForm(label: string, setForm: Dispatch<SetStateAction<ProductForm>>) {
  setForm((current) => ({
    ...current,
    badges: current.badges.filter((badge) => badge !== label)
  }));
}

function addEmptyOptionGroup(setForm: Dispatch<SetStateAction<ProductForm>>) {
  setForm((current) => ({
    ...current,
    options: [
      ...current.options,
      {
        clientId: makeClientId(),
        name: "",
        type: "single",
        required: false,
        values: [createOptionValue()]
      }
    ]
  }));
}

function addOptionTemplate(
  template: { name: string; type: "single" | "multiple"; required: boolean; values: Array<[string, number]> },
  setForm: Dispatch<SetStateAction<ProductForm>>
) {
  setForm((current) => ({
    ...current,
    options: [
      ...current.options,
      {
        clientId: makeClientId(),
        name: template.name,
        type: template.type,
        required: template.required,
        values: template.values.map(([name, priceDelta]) => createOptionValue(name, priceDelta))
      }
    ]
  }));
}

function updateOptionGroup(
  clientId: string,
  patch: Partial<Pick<ProductOptionGroupForm, "name" | "type" | "required">>,
  setForm: Dispatch<SetStateAction<ProductForm>>
) {
  setForm((current) => ({
    ...current,
    options: current.options.map((group) => (group.clientId === clientId ? { ...group, ...patch } : group))
  }));
}

function removeOptionGroup(clientId: string, setForm: Dispatch<SetStateAction<ProductForm>>) {
  setForm((current) => ({
    ...current,
    options: current.options.filter((group) => group.clientId !== clientId)
  }));
}

function addOptionValue(groupClientId: string, setForm: Dispatch<SetStateAction<ProductForm>>) {
  setForm((current) => ({
    ...current,
    options: current.options.map((group) =>
      group.clientId === groupClientId ? { ...group, values: [...group.values, createOptionValue()] } : group
    )
  }));
}

function updateOptionValue(
  groupClientId: string,
  valueClientId: string,
  patch: Partial<Pick<ProductOptionValueForm, "name" | "priceDelta" | "available">>,
  setForm: Dispatch<SetStateAction<ProductForm>>
) {
  setForm((current) => ({
    ...current,
    options: current.options.map((group) =>
      group.clientId === groupClientId
        ? {
            ...group,
            values: group.values.map((value) => (value.clientId === valueClientId ? { ...value, ...patch } : value))
          }
        : group
    )
  }));
}

function removeOptionValue(groupClientId: string, valueClientId: string, setForm: Dispatch<SetStateAction<ProductForm>>) {
  setForm((current) => ({
    ...current,
    options: current.options.map((group) =>
      group.clientId === groupClientId
        ? {
            ...group,
            values: group.values.filter((value) => value.clientId !== valueClientId)
          }
        : group
    )
  }));
}

function createOptionValue(name = "", priceDelta = 0): ProductOptionValueForm {
  return {
    clientId: makeClientId(),
    name,
    priceDelta: String(priceDelta),
    available: true
  };
}

function makeClientId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const acceptedProductImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxProductImageFileSize = 3 * 1024 * 1024;
const fallbackImage = productImagePlaceholder;
