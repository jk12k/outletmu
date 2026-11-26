"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, ClipboardList, PackageOpen, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, FormFooter, PremiumInput, PremiumSelect } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { mockOutlet } from "@/data/mock-outlet";
import { mockProducts } from "@/data/mock-products";
import type { Product, StockLog } from "@/types/outletmu";

type InventoryItem = Product & {
  actualStock?: number;
  variance?: number;
  status?: "aman" | "menipis" | "habis";
};

type InventoryResponse = {
  error?: string;
  items?: InventoryItem[];
  logs?: StockLog[];
};

const fallbackLogs: StockLog[] = [
  {
    id: "log-001",
    outletId: mockOutlet.id,
    productId: "prd-003",
    productName: "Manual Brew Flores",
    type: "out",
    qty: 6,
    balanceAfter: 8,
    note: "Terjual di operasional pagi",
    createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    createdBy: "Nadia"
  },
  {
    id: "log-002",
    outletId: mockOutlet.id,
    productId: "prd-009",
    productName: "Butter Croissant",
    type: "waste",
    qty: 2,
    balanceAfter: 5,
    note: "Reject quality display",
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    createdBy: "Rian"
  }
];

export function InventoryPage() {
  const toast = useToast();
  const [items, setItems] = useState<InventoryItem[]>(mockProducts.map(toInventoryItem));
  const [logs, setLogs] = useState<StockLog[]>(fallbackLogs);
  const [source, setSource] = useState<"api" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [movementOpen, setMovementOpen] = useState(false);
  const [wasteConfirmOpen, setWasteConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: mockProducts[0]?.id ?? "",
    physicalStock: "",
    note: ""
  });
  const [movementForm, setMovementForm] = useState({
    type: "restock" as "restock" | "waste",
    productId: mockProducts[0]?.id ?? "",
    quantity: "1",
    note: "",
    supplier: ""
  });

  const loadInventory = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/inventory", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as InventoryResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/inventory";
        return;
      }

      if (!response.ok || !data.items || !data.logs) {
        setSource("mock");
        setItems(mockProducts.map(toInventoryItem));
        setLogs(fallbackLogs);
        toast.error("Inventory memakai data demo", data.error ?? "Database belum aktif.");
        return;
      }

      const apiItems = data.items;
      setSource("api");
      setItems(apiItems);
      setLogs(data.logs);
      setForm((current) => ({ ...current, productId: apiItems[0]?.id ?? current.productId }));
    } catch {
      setSource("mock");
      setItems(mockProducts.map(toInventoryItem));
      setLogs(fallbackLogs);
      toast.error("Inventory memakai data demo", "API belum bisa diakses atau database belum aktif.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const selectedProduct = useMemo(
    () => items.find((item) => item.id === form.productId) ?? items[0],
    [form.productId, items]
  );
  const selectedMovementProduct = useMemo(
    () => items.find((item) => item.id === movementForm.productId) ?? items[0],
    [movementForm.productId, items]
  );
  const lowStock = useMemo(() => items.filter((item) => item.status !== "aman"), [items]);
  const variance = selectedProduct && form.physicalStock !== "" ? Number(form.physicalStock) - selectedProduct.stock : 0;

  const openOpname = (product?: InventoryItem) => {
    const selected = product ?? items[0];
    setForm({
      productId: selected?.id ?? "",
      physicalStock: selected ? String(selected.stock) : "",
      note: ""
    });
    setModalOpen(true);
  };

  const openMovement = (type: "restock" | "waste", product?: InventoryItem) => {
    const selected = product ?? items[0];
    setMovementForm({
      type,
      productId: selected?.id ?? "",
      quantity: "1",
      note: "",
      supplier: ""
    });
    setMovementOpen(true);
  };

  const submitOpname = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (source === "mock") {
      toast.error("Database belum aktif", "Stock opname butuh PostgreSQL dan session login.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/inventory/stock-opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: form.productId,
          physicalStock: Number(form.physicalStock),
          note: form.note
        })
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        toast.error("Stock opname gagal", data.error ?? "Periksa input opname.");
        return;
      }

      toast.success("Stock opname tersimpan", `Selisih ${variance >= 0 ? "+" : ""}${variance} unit dicatat.`);
      setModalOpen(false);
      await loadInventory();
    } catch {
      toast.error("Stock opname gagal", "API belum bisa diakses.");
    } finally {
      setSaving(false);
    }
  };

  const submitMovement = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (source === "mock") {
      toast.error("Database belum aktif", "Restock/Waste butuh PostgreSQL dan session login.");
      return;
    }

    if (movementForm.type === "waste" && event) {
      setWasteConfirmOpen(true);
      return;
    }

    setSaving(true);
    try {
      const endpoint = movementForm.type === "restock" ? "/api/inventory/restock" : "/api/inventory/waste";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: movementForm.productId,
          quantity: Number(movementForm.quantity),
          note: movementForm.note,
          supplier: movementForm.supplier
        })
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };

      if (!response.ok) {
        toast.error(movementForm.type === "restock" ? "Restock gagal" : "Waste gagal", data.message ?? data.error ?? "Periksa input stok.");
        return;
      }

      toast.success(
        movementForm.type === "restock" ? "Restock tersimpan" : "Waste tercatat",
        `${selectedMovementProduct?.name ?? "Produk"} · ${Number(movementForm.quantity)} unit.`
      );
      setMovementOpen(false);
      setWasteConfirmOpen(false);
      await loadInventory();
    } catch {
      toast.error(movementForm.type === "restock" ? "Restock gagal" : "Waste gagal", "API belum bisa diakses.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Stok dan inventory"
        description="Pantau stok, produk menipis, dan aktivitas opname terbaru."
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => openMovement("restock")}>
              <PackagePlus className="size-4" />
              Restock
            </Button>
            <Button onClick={() => openOpname()}>
              <PackagePlus className="size-4" />
              Stock Opname
            </Button>
          </div>
        }
      />

      <section className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Stok prioritas</CardTitle>
            <p className="text-sm text-muted-foreground">{lowStock.length} item perlu dicek</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? <SkeletonRows /> : null}
            {!loading && lowStock.length
              ? lowStock.map((product) => (
                  <button
                    key={product.id}
                    className="w-full rounded-2xl border border-border bg-background p-4 text-left transition hover:border-primary/35 hover:bg-secondary dark:border-white/10"
                    onClick={() => openOpname(product)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{product.name}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{product.sku}</p>
                      </div>
                      <StatusBadge item={product} />
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-warning"
                        style={{ width: `${Math.max(8, Math.min(100, (product.stock / Math.max(product.lowStockThreshold, 1)) * 100))}%` }}
                      />
                    </div>
                  </button>
                ))
              : null}
            {!loading && !lowStock.length ? (
            <EmptyState title="Semua stok aman" description="Tidak ada produk yang melewati batas minimum." />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Inventory produk</CardTitle>
              <p className="text-sm text-muted-foreground">{source === "api" ? "Database aktif" : "Demo fallback"}</p>
            </div>
            <PackageOpen className="size-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <SkeletonRows />
            ) : (
              <>
                <div className="space-y-3 md:hidden">
                  {items.map((item) => (
                    <InventoryMobileCard
                      key={item.id}
                      item={item}
                      onRestock={() => openMovement("restock", item)}
                      onWaste={() => openMovement("waste", item)}
                      onOpname={() => openOpname(item)}
                    />
                  ))}
                </div>

                <div className="hidden md:block">
                  <DataTable>
                    <THead>
                      <TR>
                        <TH>Produk</TH>
                        <TH>Sistem</TH>
                        <TH>Aktual</TH>
                        <TH>Selisih</TH>
                        <TH>Status</TH>
                        <TH className="text-right">Aksi</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {items.map((item) => (
                        <TR key={item.id}>
                          <TD>
                            <p className="font-semibold">{item.name}</p>
                            <p className="text-xs text-muted-foreground">{item.sku}</p>
                          </TD>
                          <TD className="tabular-nums">{item.stock}</TD>
                          <TD className="tabular-nums">{item.actualStock ?? item.stock}</TD>
                          <TD className="tabular-nums">{item.variance ?? 0}</TD>
                          <TD>
                            <StatusBadge item={item} />
                          </TD>
                          <TD>
                            <div className="flex justify-end gap-2">
                              <Button variant="outline" size="sm" onClick={() => openMovement("restock", item)}>
                                Restock
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => openMovement("waste", item)}>
                                Waste
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => openOpname(item)}>
                                Opname
                              </Button>
                            </div>
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </DataTable>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="mt-4">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Aktivitas stok</CardTitle>
            <p className="text-sm text-muted-foreground">Riwayat opname dan perubahan stok terakhir.</p>
          </div>
          <ClipboardList className="size-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {logs.length ? (
            <>
              <div className="space-y-3 md:hidden">
                {logs.map((log) => (
                  <StockLogMobileCard key={log.id} log={log} />
                ))}
              </div>
              <div className="hidden md:block">
                <DataTable>
                  <THead>
                    <TR>
                      <TH>Produk</TH>
                      <TH>Tipe</TH>
                      <TH>Qty</TH>
                      <TH>Balance</TH>
                      <TH>Petugas</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {logs.map((log) => (
                      <TR key={log.id}>
                        <TD>
                          <p className="font-semibold">{log.productName}</p>
                          <p className="text-xs text-muted-foreground">{log.note}</p>
                        </TD>
                        <TD>
                          <StockLogBadge type={log.type} />
                        </TD>
                        <TD className="tabular-nums">{log.qty}</TD>
                        <TD className="tabular-nums">{log.balanceAfter}</TD>
                        <TD>{log.createdBy}</TD>
                      </TR>
                    ))}
                  </TBody>
                </DataTable>
              </div>
            </>
          ) : (
            <EmptyState title="Belum ada aktivitas stok" description="Aktivitas akan muncul setelah stock opname pertama." />
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        title="Stock opname"
        description="Masukkan stok fisik aktual. Sistem akan menyimpan log OPNAME."
        onClose={() => setModalOpen(false)}
      >
        <form className="space-y-4 p-5" onSubmit={submitOpname}>
          <FormField label="Produk">
            <PremiumSelect
              value={form.productId}
              onChange={(productId) => {
                const product = items.find((item) => item.id === productId);
                setForm((current) => ({
                  ...current,
                  productId,
                  physicalStock: product ? String(product.stock) : current.physicalStock
                }));
              }}
              options={items.map((item) => ({ value: item.id, label: item.name, description: item.sku }))}
            />
          </FormField>
          <div className="grid grid-cols-3 gap-3 rounded-2xl bg-secondary p-3 text-sm">
            <Metric label="Stok sistem" value={selectedProduct?.stock ?? 0} />
            <Metric label="Stok fisik" value={Number(form.physicalStock || 0)} />
            <Metric label="Selisih" value={variance} />
          </div>
          <FormField label="Stok fisik">
            <PremiumInput
              type="number"
              min={0}
              value={form.physicalStock}
              onChange={(event) => setForm((current) => ({ ...current, physicalStock: event.target.value }))}
            />
          </FormField>
          <FormField label="Alasan / keterangan">
            <PremiumInput
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
              placeholder="Contoh: Opname closing outlet"
            />
          </FormField>
          <FormFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan adjustment"}
            </Button>
          </FormFooter>
        </form>
      </Modal>

      <Modal
        open={movementOpen}
        title={movementForm.type === "restock" ? "Restock / barang masuk" : "Waste / barang rusak"}
        description={
          movementForm.type === "restock"
            ? "Tambahkan stok barang masuk dan catat log IN."
            : "Kurangi stok barang rusak/hilang dengan log WASTE."
        }
        onClose={() => setMovementOpen(false)}
      >
        <form className="space-y-4 p-5" onSubmit={submitMovement}>
          <FormField label="Produk">
            <PremiumSelect
              value={movementForm.productId}
              onChange={(productId) => setMovementForm((current) => ({ ...current, productId }))}
              options={items.map((item) => ({ value: item.id, label: item.name, description: `${item.sku} · stok ${item.stock}` }))}
            />
          </FormField>
          <div className="grid gap-3 rounded-2xl bg-secondary p-3 text-sm sm:grid-cols-2">
            <Metric label="Stok sekarang" value={selectedMovementProduct?.stock ?? 0} />
            <Metric
              label="Stok setelah"
              value={
                (selectedMovementProduct?.stock ?? 0) +
                (movementForm.type === "restock" ? 1 : -1) * Number(movementForm.quantity || 0)
              }
            />
          </div>
          <FormField label="Quantity">
            <PremiumInput
              type="number"
              min={1}
              value={movementForm.quantity}
              onChange={(event) => setMovementForm((current) => ({ ...current, quantity: event.target.value }))}
            />
          </FormField>
          {movementForm.type === "restock" ? (
            <FormField label="Supplier" helper="Opsional.">
              <PremiumInput
                value={movementForm.supplier}
                onChange={(event) => setMovementForm((current) => ({ ...current, supplier: event.target.value }))}
                placeholder="Contoh: Supplier roti pagi"
              />
            </FormField>
          ) : null}
          <FormField label={movementForm.type === "restock" ? "Catatan" : "Alasan waste"}>
            <PremiumInput
              value={movementForm.note}
              onChange={(event) => setMovementForm((current) => ({ ...current, note: event.target.value }))}
              placeholder={movementForm.type === "restock" ? "Contoh: Barang masuk pagi" : "Contoh: rusak / expired / jatuh"}
            />
          </FormField>
          <FormFooter>
            <Button variant="outline" onClick={() => setMovementOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" variant={movementForm.type === "waste" ? "destructive" : "default"} disabled={saving}>
              {saving ? "Menyimpan..." : movementForm.type === "restock" ? "Simpan Restock" : "Lanjut Waste"}
            </Button>
          </FormFooter>
        </form>
      </Modal>

      <ConfirmDialog
        open={wasteConfirmOpen}
        title="Catat waste produk?"
        description="Stok produk akan berkurang dan log WASTE akan dicatat. Pastikan alasan dan quantity sudah benar."
        confirmLabel="Catat Waste"
        cancelLabel="Batal"
        variant="danger"
        isLoading={saving}
        requireCheckbox
        checkboxLabel="Saya paham stok produk akan dikurangi karena waste."
        onCancel={() => {
          if (!saving) setWasteConfirmOpen(false);
        }}
        onConfirm={() => submitMovement()}
      >
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background/70 p-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Produk</p>
            <p className="mt-1 font-semibold">{selectedMovementProduct?.name ?? "-"}</p>
          </div>
          <Metric label="Quantity" value={Number(movementForm.quantity || 0)} />
          <div className="rounded-2xl border border-border bg-background/70 p-3 sm:col-span-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Alasan</p>
            <p className="mt-1 font-semibold">{movementForm.note || "-"}</p>
          </div>
        </div>
      </ConfirmDialog>
    </>
  );
}

function toInventoryItem(product: Product): InventoryItem {
  return {
    ...product,
    actualStock: product.stock,
    variance: 0,
    status: product.stock <= 0 ? "habis" : product.stock <= product.lowStockThreshold ? "menipis" : "aman"
  };
}

function StatusBadge({ item }: { item: InventoryItem }) {
  const status = item.status ?? (item.stock <= 0 ? "habis" : item.stock <= item.lowStockThreshold ? "menipis" : "aman");
  if (status === "habis") return <Badge variant="destructive">Habis</Badge>;
  if (status === "menipis") {
    return (
      <Badge variant="warning">
        <AlertTriangle className="mr-1 size-3" />
        Menipis
      </Badge>
    );
  }
  return <Badge variant="success">Aman</Badge>;
}

function InventoryMobileCard({
  item,
  onRestock,
  onWaste,
  onOpname
}: {
  item: InventoryItem;
  onRestock: () => void;
  onWaste: () => void;
  onOpname: () => void;
}) {
  const percent = Math.max(8, Math.min(100, (item.stock / Math.max(item.lowStockThreshold, 1)) * 100));

  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{item.name}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.sku}</p>
        </div>
        <StatusBadge item={item} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <MetricPill label="Sistem" value={item.stock} />
        <MetricPill label="Aktual" value={item.actualStock ?? item.stock} />
        <MetricPill label="Min." value={item.lowStockThreshold} />
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary/80" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button variant="outline" size="sm" onClick={onRestock}>
          Restock
        </Button>
        <Button variant="outline" size="sm" onClick={onWaste}>
          Waste
        </Button>
        <Button variant="outline" size="sm" onClick={onOpname}>
          Opname
        </Button>
      </div>
    </article>
  );
}

function StockLogMobileCard({ log }: { log: StockLog }) {
  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{log.productName}</h3>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{log.note || "Tidak ada catatan"}</p>
        </div>
        <StockLogBadge type={log.type} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <MetricPill label="Qty" value={log.qty} />
        <MetricPill label="Balance" value={log.balanceAfter} />
        <div className="rounded-xl bg-secondary/70 px-3 py-2">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">Petugas</p>
          <p className="mt-0.5 truncate font-semibold">{log.createdBy}</p>
        </div>
      </div>
    </article>
  );
}

function StockLogBadge({ type }: { type: StockLog["type"] }) {
  return (
    <Badge variant={type === "opname" || type === "in" ? "success" : type === "waste" ? "destructive" : "secondary"}>
      {type}
    </Badge>
  );
}

function MetricPill({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-secondary/70 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
      ))}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-background/60 p-5 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
