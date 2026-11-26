"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  ChevronDown,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ToggleLeft,
  Trash2,
  X
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CollapsibleMotion } from "@/components/ui/collapsible-motion";
import { FormField, NumberStepper, PremiumInput, PremiumSelect, SegmentedChoice, ToggleSwitch } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { mockOutlet } from "@/data/mock-outlet";
import { handleInternalApiUnauthorized } from "@/lib/internal-api-client";
import { buildTableMenuUrl, generateQrPngDataUrl } from "@/lib/qr";
import { cn } from "@/lib/utils";
import type { Table } from "@/types/outletmu";

type TableRecord = Table & {
  qrLink: string;
};

type TableSource = "api" | "mock";
type TableFormState = {
  prefix: string;
  area: string;
  tableNumber: number;
  createCount: number;
  seats: number;
  useCustomName: boolean;
  customName: string;
  alias: string;
  isActive: boolean;
};
type TableDraft = {
  code: string;
  label: string;
  name: string;
  area: string;
  seats: number;
};

const defaultAreaOptions = ["Indoor", "Outdoor", "Lantai 1", "Lantai 2", "Lantai 3", "Lantai 4", "Lantai 5"];
const tablePrefixOptions = ["Meja", "Bar", "VIP", "Room", "Outdoor"].map((label) => ({ value: label, label }));
const capacityOptions = [
  { value: "1", label: "1 kursi" },
  { value: "2", label: "2" },
  { value: "4", label: "4" },
  { value: "6", label: "6" },
  { value: "8", label: "8+" }
];
const defaultForm: TableFormState = {
  prefix: "Meja",
  area: "Indoor",
  tableNumber: 5,
  createCount: 1,
  seats: 2,
  useCustomName: false,
  customName: "",
  alias: "",
  isActive: true
};

const mockTables: TableRecord[] = mockOutlet.tables.map((table) => ({
  ...table,
  area: normalizeArea(table.area),
  qrLink: buildTableMenuUrl(mockOutlet.slug, table.token)
}));

export function TablesPage() {
  const toast = useToast();
  const [tables, setTables] = useState<TableRecord[]>(mockTables);
  const [source, setSource] = useState<TableSource>("mock");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mobileSetupOpen, setMobileSetupOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | {
    type: "regenerate" | "deactivate" | "delete";
    table: TableRecord;
  }>(null);
  const [openPanels, setOpenPanels] = useState({
    tableForm: true,
    print: false,
    advanced: false
  });
  const [form, setForm] = useState(defaultForm);

  const areaOptions = useMemo(
    () => Array.from(new Set([...defaultAreaOptions, form.area].filter(Boolean))),
    [form.area]
  );
  const isEditing = Boolean(editingId);
  const tableDrafts = useMemo(
    () => Array.from({ length: isEditing ? 1 : form.createCount }, (_, index) => buildTableDraft(form, index)),
    [form, isEditing]
  );
  const previewLabel = formatDraftSummary(tableDrafts);

  const loadTables = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/tables", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        tables?: TableRecord[];
      };

      if (handleInternalApiUnauthorized(response, "/tables")) return;

      if (response.status === 403) {
        setError("Akses hanya untuk owner/manager.");
        setTables(mockTables);
        setSource("mock");
        return;
      }

      if (!response.ok || !data.tables) {
        setError(data.error ?? "Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
        setTables(mockTables);
        setSource("mock");
        return;
      }

      setTables(data.tables);
      setSource("api");
    } catch {
      setError("Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
      setTables(mockTables);
      setSource("mock");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    if (editingId) return;
    setForm((current) => ({ ...current, tableNumber: getNextSequence(tables, current.area) }));
  }, [editingId, tables]);

  const submitTable = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");

    if (!form.area.trim()) {
      setError("Area layanan wajib dipilih.");
      setSaving(false);
      return;
    }

    try {
      for (const draft of tableDrafts) {
        const response = await fetch(editingId ? `/api/tables/${editingId}` : "/api/tables", {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            number: draft.code,
            name: draft.name,
            area: draft.area,
            capacity: draft.seats,
            isActive: form.isActive
          })
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string; table?: TableRecord };

        if (handleInternalApiUnauthorized(response, "/tables")) return;

        if (response.status === 403) {
          setError("Akses hanya untuk owner/manager.");
          return;
        }

        if (!response.ok || !data.table) {
          setError(data.error ? `${draft.code}: ${data.error}` : "Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
          return;
        }
      }

      toast.success(isEditing ? "Perubahan meja berhasil disimpan" : `${tableDrafts.length} meja berhasil ditambahkan`);
      setNotice(
        isEditing
          ? `${tableDrafts[0]?.code ?? "Meja"} berhasil diperbarui.`
          : `${previewLabel} berhasil dibuat dan QR siap dipakai.`
      );
      setForm((current) => ({
        ...defaultForm,
        area: current.area,
        tableNumber: current.tableNumber + tableDrafts.length,
        seats: current.seats
      }));
      setEditingId(null);
      setMobileSetupOpen(false);
      setOpenPanels((current) => ({ ...current, advanced: false }));
      await loadTables();
    } catch {
      setError("Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
    } finally {
      setSaving(false);
    }
  };

  const editTable = (table: TableRecord) => {
    const tableNumber = extractTableSequence(table);
    const nameParts = extractTableNameParts(table.name);
    setEditingId(table.id);
    setForm({
      prefix: nameParts.prefix,
      area: normalizeArea(table.area),
      tableNumber,
      createCount: 1,
      seats: table.capacity,
      useCustomName: nameParts.useCustomName,
      customName: nameParts.customName,
      alias: nameParts.alias,
      isActive: table.isActive
    });
    setOpenPanels((current) => ({ ...current, tableForm: true }));
    setMobileSetupOpen(true);
    setNotice("");
    setError("");
  };

  const patchTable = async (table: TableRecord, payload: Partial<Pick<TableRecord, "name" | "area" | "capacity" | "isActive">>) => {
    setNotice("");
    setError("");

    try {
      const response = await fetch(`/api/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (handleInternalApiUnauthorized(response, "/tables")) return;

      if (response.status === 403) {
        setError("Akses hanya untuk owner/manager.");
        return;
      }

      if (!response.ok) {
        setError(data.error ?? "Gagal menyimpan perubahan meja.");
        return;
      }

      toast.success(payload.isActive === false ? "Meja dinonaktifkan" : "Status meja diperbarui");
      setNotice(payload.isActive === false ? "Meja dinonaktifkan. QR lama tidak bisa dipakai pelanggan." : "Status meja diperbarui.");
      await loadTables();
    } catch {
      setError("Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
    }
  };

  const regenerateTable = async (table: TableRecord) => {
    setNotice("");
    setError("");

    try {
      const response = await fetch(`/api/tables/${table.id}/regenerate-token`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (handleInternalApiUnauthorized(response, "/tables")) return;

      if (response.status === 403) {
        setError("Akses hanya untuk owner/manager.");
        return;
      }

      if (!response.ok) {
        setError(data.error ?? "Gagal regenerate QR meja.");
        return;
      }

      toast.success("QR meja digenerate ulang", "QR lama tidak berlaku lagi.");
      setNotice("QR meja berhasil digenerate ulang. QR lama tidak berlaku lagi.");
      await loadTables();
    } catch {
      setError("Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
    }
  };

  const deleteTable = async (table: TableRecord) => {
    setNotice("");
    setError("");

    try {
      const response = await fetch(`/api/tables/${table.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (handleInternalApiUnauthorized(response, "/tables")) return;

      if (response.status === 403) {
        setError("Akses hanya untuk owner/manager.");
        return;
      }

      if (!response.ok) {
        setError(data.error ?? "Gagal menghapus meja.");
        return;
      }

      toast.success("Meja dihapus", "QR meja ikut dinonaktifkan dari daftar.");
      await loadTables();
    } catch {
      setError("Database belum aktif. Jalankan PostgreSQL, migration, dan seed terlebih dahulu.");
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    const { type, table } = confirmAction;
    setConfirmAction(null);

    if (type === "regenerate") {
      await regenerateTable(table);
      return;
    }

    if (type === "deactivate") {
      await patchTable(table, { isActive: false });
      return;
    }

    await deleteTable(table);
  };

  const copyLink = async (link: string) => {
    await navigator.clipboard.writeText(link);
    toast.success("Link QR disalin");
    setNotice("Link QR meja berhasil disalin.");
  };

  const activeCount = useMemo(() => tables.filter((table) => table.isActive).length, [tables]);
  const resetForm = () => {
    setEditingId(null);
    setForm((current) => ({
      ...defaultForm,
      area: current.area,
      tableNumber: getNextSequence(tables, current.area),
      seats: current.seats
    }));
    setOpenPanels((current) => ({ ...current, advanced: false }));
    setMobileSetupOpen(false);
  };

  const renderSetupForm = () => (
    <form className="space-y-4" onSubmit={submitTable}>
      <FormField label="Nama meja">
        <SegmentedChoice
          value={form.prefix}
          options={tablePrefixOptions}
          onChange={(prefix) => setForm((current) => ({ ...current, prefix }))}
        />
      </FormField>

      <NumberStepper
        label="Nomor meja"
        value={form.tableNumber}
        min={1}
        max={999}
        onChange={(value) => setForm((current) => ({ ...current, tableNumber: value }))}
        valueLabel={(value) => formatSequence(value)}
      />

      <FormField label="Area layanan" helper="Pilih dari area yang sudah distandarkan.">
        <PremiumSelect
          value={form.area}
          options={areaOptions.map((area) => ({ value: area, label: area }))}
          onChange={(area) =>
            setForm((current) => ({
              ...current,
              area,
              tableNumber: isEditing ? current.tableNumber : getNextSequence(tables, area)
            }))
          }
        />
      </FormField>

      {!isEditing ? (
        <NumberStepper
          label="Jumlah dibuat"
          value={form.createCount}
          min={1}
          max={20}
          onChange={(value) => setForm((current) => ({ ...current, createCount: value }))}
        />
      ) : null}

      <FormField label="Kapasitas kursi">
        <SegmentedChoice
          value={String(normalizeCapacityChoice(form.seats))}
          options={capacityOptions}
          onChange={(value) => setForm((current) => ({ ...current, seats: Number(value) }))}
        />
      </FormField>

      <TablePreview drafts={tableDrafts} isEditing={isEditing} />

      <div className="rounded-2xl border border-border bg-background/60">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold transition hover:bg-secondary/60"
          onClick={() => setOpenPanels((current) => ({ ...current, advanced: !current.advanced }))}
          aria-expanded={openPanels.advanced}
        >
          Advanced details
          <ChevronDown className={cn("size-4 text-muted-foreground transition", openPanels.advanced ? "rotate-180" : "")} />
        </button>
        <CollapsibleMotion open={openPanels.advanced}>
          <div className="space-y-4 border-t border-border p-4">
            <ToggleSwitch
              label="Gunakan nama custom"
              checked={form.useCustomName}
              onChange={(useCustomName) => setForm((current) => ({ ...current, useCustomName }))}
            />
            {form.useCustomName ? (
              <FormField label="Nama custom" helper="Dipakai hanya saat label generator tidak cukup.">
                <PremiumInput
                  value={form.customName}
                  onChange={(event) => setForm((current) => ({ ...current, customName: event.target.value }))}
                  placeholder="Meja VIP Keluarga"
                  maxLength={32}
                />
              </FormField>
            ) : null}
            <FormField label="Alias opsional" helper="Contoh: Window Bar, Terrace, Private.">
              <PremiumInput
                value={form.alias}
                onChange={(event) => setForm((current) => ({ ...current, alias: event.target.value }))}
                placeholder="Window Bar, Terrace, Private"
                maxLength={32}
              />
            </FormField>
          </div>
        </CollapsibleMotion>
      </div>

      <ToggleSwitch
        label="QR aktif"
        checked={form.isActive}
        onChange={(isActive) => setForm((current) => ({ ...current, isActive }))}
      />

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button type="submit" disabled={saving || source === "mock"} className="w-full">
          <Plus className="size-4" />
          {saving ? "Menyimpan..." : isEditing ? "Simpan meja" : `Buat ${form.createCount} meja`}
        </Button>
        {isEditing ? (
          <Button variant="outline" onClick={resetForm}>
            Batal
          </Button>
        ) : null}
      </div>
    </form>
  );

  return (
    <>
      <PageHeader
        eyebrow="QR order"
        title="QR meja"
        description="Setup area, kode meja, seats, dan QR tanpa penamaan manual yang berantakan."
      />

      <div className="mb-4 xl:hidden">
        <Button className="w-full" size="lg" onClick={() => setMobileSetupOpen(true)}>
          <Plus className="size-4" />
          Tambah meja
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Next: {previewLabel}</p>
      </div>

      {mobileSetupOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-foreground/45 p-3 backdrop-blur-[2px] xl:hidden">
          <div className="max-h-[88dvh] w-full overflow-auto rounded-[28px] border border-border bg-card shadow-panel">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card/96 p-4 backdrop-blur-xl">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">Setup meja</p>
                <h2 className="text-lg font-semibold">{isEditing ? "Edit meja" : "Tambah meja"}</h2>
              </div>
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => {
                  if (isEditing) {
                    resetForm();
                    return;
                  }
                  setMobileSetupOpen(false);
                }}
                aria-label="Tutup setup meja"
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="p-4">{renderSetupForm()}</div>
          </div>
        </div>
      ) : null}

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
        <div className="hidden space-y-5 self-start xl:sticky xl:top-8 xl:block">
          <Card className="premium-surface">
            <CardHeader className="p-0">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 rounded-2xl p-5 text-left transition hover:bg-secondary/60"
                onClick={() => setOpenPanels((current) => ({ ...current, tableForm: !current.tableForm }))}
                aria-expanded={openPanels.tableForm}
              >
                <span>
                  <CardTitle>{isEditing ? "Edit Meja" : "Tambah Meja"}</CardTitle>
                  <CardDescription>Kode meja dibuat dari area dan nomor urut.</CardDescription>
                </span>
                <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", openPanels.tableForm ? "rotate-180" : "")} />
              </button>
            </CardHeader>
            <CollapsibleMotion open={openPanels.tableForm}>
              <CardContent>{renderSetupForm()}</CardContent>
            </CollapsibleMotion>
          </Card>

          <Card>
            <CardHeader className="p-0">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 rounded-2xl p-5 text-left transition hover:bg-secondary/60"
                onClick={() => setOpenPanels((current) => ({ ...current, print: !current.print }))}
                aria-expanded={openPanels.print}
              >
                <span>
                  <CardTitle>Cetak QR</CardTitle>
                  <CardDescription>SVG untuk print tajam, PNG untuk upload cepat.</CardDescription>
                </span>
                <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", openPanels.print ? "rotate-180" : "")} />
              </button>
            </CardHeader>
            <CollapsibleMotion open={openPanels.print}>
              <CardContent className="text-sm text-muted-foreground">
                <PrintTip>Gunakan halaman print untuk kartu meja 10x15 cm.</PrintTip>
              </CardContent>
            </CollapsibleMotion>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            <MetricCard label="Total meja" value={`${tables.length}`} />
            <MetricCard label="Aktif" value={`${activeCount}`} />
            <MetricCard label="Mode data" value={source === "api" ? "Database" : "Demo"} />
          </div>

          {notice ? (
            <div className="flex items-start gap-3 rounded-2xl border border-success/20 bg-success/10 p-4 text-sm text-success">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
              {notice}
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-3 rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
              Memuat daftar meja...
            </div>
          ) : null}

          <section className="grid min-w-0 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-2">
            {tables.map((table) => (
              <TableCard
                key={`${table.id}-${table.token}`}
                table={table}
                source={source}
                onCopy={copyLink}
                onEdit={editTable}
                onConfirm={setConfirmAction}
              />
            ))}
          </section>
        </div>
      </section>

      <Modal
        open={Boolean(confirmAction)}
        title={confirmTitle(confirmAction?.type)}
        description={confirmDescription(confirmAction)}
        onClose={() => setConfirmAction(null)}
      >
        <div className="flex justify-end gap-2 p-5">
          <Button variant="outline" onClick={() => setConfirmAction(null)}>
            Batal
          </Button>
          <Button variant="destructive" onClick={runConfirmedAction}>
            Lanjutkan
          </Button>
        </div>
      </Modal>
    </>
  );
}

function TableCard({
  table,
  source,
  onCopy,
  onEdit,
  onConfirm
}: {
  table: TableRecord;
  source: TableSource;
  onCopy: (link: string) => void;
  onEdit: (table: TableRecord) => void;
  onConfirm: (action: { type: "regenerate" | "deactivate" | "delete"; table: TableRecord }) => void;
}) {
  const canUseDatabaseActions = source === "api";

  return (
    <Card
      className={cn(
        "premium-press min-w-0 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel",
        !table.isActive ? "opacity-70" : undefined
      )}
    >
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="break-words text-base font-semibold">{table.name}</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {table.number} · {normalizeArea(table.area)} · {formatCapacityLabel(table.capacity)}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5 sm:flex-col sm:items-end">
            <Badge className="bg-secondary text-secondary-foreground">{table.number}</Badge>
            <Badge variant={table.isActive ? "success" : "secondary"}>
              {table.isActive ? "Aktif" : "Nonaktif"}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-4">
          <QrPreview url={table.qrLink} label={`QR ${table.name}`} />

          <div className="min-w-0 space-y-2">
            <div className="rounded-xl bg-secondary p-3">
              <p className="text-xs font-medium text-muted-foreground">Token meja</p>
              <p className="mt-1 break-all text-xs font-semibold leading-5 tracking-[0.12em] sm:text-sm">{table.token}</p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3 dark:border-white/10">
              <p className="text-xs font-medium text-muted-foreground">Operational</p>
              <p className="mt-1 break-words text-sm font-semibold leading-5">{normalizeArea(table.area)} · {formatCapacityLabel(table.capacity)}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2">
          <a
            href={table.qrLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <ExternalLink className="size-4 shrink-0" />
            <span className="truncate">Buka</span>
          </a>
          <Button variant="outline" size="sm" className="h-11 min-w-0 rounded-xl px-2" onClick={() => onCopy(table.qrLink)}>
            <Copy className="size-4 shrink-0" />
            <span className="truncate">Salin</span>
          </Button>
          <TableActionMenu
            table={table}
            canUseDatabaseActions={canUseDatabaseActions}
            onEdit={onEdit}
            onConfirm={onConfirm}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function TableActionMenu({
  table,
  canUseDatabaseActions,
  onEdit,
  onConfirm
}: {
  table: TableRecord;
  canUseDatabaseActions: boolean;
  onEdit: (table: TableRecord) => void;
  onConfirm: (action: { type: "regenerate" | "deactivate" | "delete"; table: TableRecord }) => void;
}) {
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  return (
    <div className="relative">
      <button
        type="button"
        className="premium-press flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background transition hover:border-primary/25 hover:bg-secondary"
        aria-label={`Action lanjutan ${table.name}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <MoreVertical className="size-4" />
      </button>
      <CollapsibleMotion open={open} duration={0.24} className="absolute right-0 z-20 mt-2 w-48">
        <div className="overflow-hidden rounded-2xl border border-border bg-popover p-1 text-sm shadow-panel">
          <DropdownLink href={`/tables/${table.id}/print`} disabled={!canUseDatabaseActions} icon={<Printer className="size-4" />}>
            Print
          </DropdownLink>
          <DownloadLink table={table} format="png" disabled={!canUseDatabaseActions} />
          <DownloadLink table={table} format="svg" disabled={!canUseDatabaseActions} />
          <DropdownButton disabled={!canUseDatabaseActions} onClick={() => { onEdit(table); close(); }} icon={<Pencil className="size-4" />}>
            Edit Meja
          </DropdownButton>
          <DropdownButton
            disabled={!canUseDatabaseActions}
            onClick={() => { onConfirm({ type: "regenerate", table }); close(); }}
            icon={<RefreshCw className="size-4" />}
          >
            Regenerate QR
          </DropdownButton>
          <DropdownButton
            disabled={!canUseDatabaseActions || !table.isActive}
            onClick={() => { onConfirm({ type: "deactivate", table }); close(); }}
            icon={<ToggleLeft className="size-4" />}
          >
            Nonaktifkan
          </DropdownButton>
          <DropdownButton
            danger
            disabled={!canUseDatabaseActions}
            onClick={() => { onConfirm({ type: "delete", table }); close(); }}
            icon={<Trash2 className="size-4" />}
          >
            Hapus Meja
          </DropdownButton>
        </div>
      </CollapsibleMotion>
    </div>
  );
}

function QrPreview({ url, label }: { url: string; label: string }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let active = true;
    generateQrPngDataUrl(url)
      .then((value) => {
        if (active) setSrc(value);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [url]);

  return (
    <div className="flex aspect-square w-full max-w-[96px] items-center justify-center rounded-xl border border-border bg-white p-2 shadow-sm dark:border-white/10">
      {src ? (
        <Image src={src} alt={label} width={84} height={84} className="size-full object-contain" unoptimized />
      ) : (
        <QrCode className="size-10 text-slate-950" />
      )}
    </div>
  );
}

function DownloadLink({
  table,
  format,
  disabled
}: {
  table: TableRecord;
  format: "png" | "svg";
  disabled: boolean;
}) {
  return (
    <a
      href={`/api/tables/${table.id}/qr?format=${format}`}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold uppercase transition hover:bg-secondary ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      <Download className="size-4" />
      Download {format}
    </a>
  );
}

function DropdownLink({
  href,
  children,
  icon,
  disabled
}: {
  href: string;
  children: ReactNode;
  icon: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition hover:bg-secondary ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      {icon}
      {children}
    </Link>
  );
}

function DropdownButton({
  children,
  icon,
  onClick,
  disabled,
  danger = false
}: {
  children: ReactNode;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-semibold transition hover:bg-secondary ${
        danger ? "text-destructive" : ""
      } disabled:pointer-events-none disabled:opacity-50`}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

function TablePreview({ drafts, isEditing }: { drafts: TableDraft[]; isEditing: boolean }) {
  const visibleDrafts = drafts.slice(0, 4);
  const hiddenCount = Math.max(0, drafts.length - visibleDrafts.length);

  return (
    <div className="rounded-2xl border border-primary/15 bg-primary/10 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{isEditing ? "Preview meja" : "Akan dibuat"}</p>
        <span className="rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary shadow-sm">
          {drafts.length} meja
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {visibleDrafts.map((draft) => (
          <span key={draft.code} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold shadow-sm">
            {draft.code} · {draft.label}
          </span>
        ))}
        {hiddenCount ? (
          <span className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            +{hiddenCount} lagi
          </span>
        ) : null}
      </div>
      {drafts[0]?.name ? <p className="mt-3 text-xs leading-5 text-muted-foreground">Card title: {drafts[0].name}</p> : null}
    </div>
  );
}

function PrintTip({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-background p-3 dark:border-white/10">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
      <span>{children}</span>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-soft dark:border-white/10">
      <p className="text-xs font-medium leading-5 text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function buildTableDraft(
  form: {
    prefix: string;
    area: string;
    tableNumber: number;
    seats: number;
    useCustomName: boolean;
    customName: string;
    alias: string;
  },
  index: number
): TableDraft {
  const sequence = clampNumber(form.tableNumber + index, 1, 999);
  const generatedLabel = `${form.prefix} ${formatSequence(sequence)}`;
  const customName = form.customName.trim();
  const label = form.useCustomName && customName ? customName.slice(0, 32) : generatedLabel;
  const alias = form.alias.trim();
  const name = alias ? `${label} - ${alias.slice(0, 32)}` : label;

  return {
    code: makeTableCode(form.area, sequence),
    label,
    name,
    area: normalizeArea(form.area),
    seats: normalizeCapacityChoice(form.seats)
  };
}

function formatDraftSummary(drafts: TableDraft[]) {
  if (!drafts.length) return "Meja";
  if (drafts.length === 1) return `${drafts[0].code} · ${drafts[0].label}`;
  return `${drafts[0].code}-${drafts[drafts.length - 1].code}`;
}

function makeTableCode(area: string, sequence: number) {
  const prefix = areaPrefix(area);
  const suffix = formatSequence(sequence);
  return prefix.startsWith("L") ? `${prefix}-${suffix}` : `${prefix}${suffix}`;
}

function areaPrefix(area: string) {
  const normalized = normalizeArea(area);
  if (normalized === "Outdoor") return "O";
  if (normalized.startsWith("Lantai ")) return `L${normalized.replace("Lantai ", "")}`;
  return "I";
}

function formatSequence(value: number) {
  return String(clampNumber(value, 1, 999)).padStart(2, "0");
}

function getNextSequence(tables: TableRecord[], area: string) {
  const normalizedArea = normalizeArea(area);
  const prefix = areaPrefix(normalizedArea);
  const maxSequence = tables
    .filter((table) => normalizeArea(table.area) === normalizedArea)
    .reduce((highest, table) => Math.max(highest, extractTableSequence(table)), 0);

  if (maxSequence > 0) return clampNumber(maxSequence + 1, 1, 999);

  const prefixMatches = tables
    .filter((table) => table.number.toUpperCase().startsWith(prefix))
    .reduce((highest, table) => Math.max(highest, extractTableSequence(table)), 0);

  return clampNumber(prefixMatches + 1, 1, 999);
}

function extractTableSequence(table: Pick<TableRecord, "number" | "name">) {
  const numberMatch = table.number.match(/\d+$/)?.[0] ?? table.number.match(/\d+/)?.[0];
  const nameMatch = table.name.match(/\d+/)?.[0];
  return clampNumber(Number(numberMatch ?? nameMatch ?? 1), 1, 999);
}

function extractTableNameParts(name: string) {
  const [primary, alias = ""] = name.split(/\s[-—]\s/, 2);
  const match = primary.match(/^(Meja|Bar|VIP|Room|Outdoor)\s+(\d+)$/i);

  if (!match) {
    return {
      prefix: "Meja",
      useCustomName: true,
      customName: primary.trim(),
      alias: alias.trim()
    };
  }

  const prefix = tablePrefixOptions.find((option) => option.value.toLowerCase() === match[1].toLowerCase())?.value ?? "Meja";
  return {
    prefix,
    useCustomName: false,
    customName: "",
    alias: alias.trim()
  };
}

function clampNumber(value: number, min: number, max: number) {
  const numericValue = Math.floor(Number(value));
  if (!Number.isFinite(numericValue)) return min;
  return Math.min(max, Math.max(min, numericValue));
}

function normalizeArea(area: string) {
  const normalized = area.replaceAll("-", " ").trim();
  const pretty = normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : "Indoor";
  return defaultAreaOptions.includes(pretty) ? pretty : "Indoor";
}

function normalizeCapacityChoice(value: number) {
  const safeValue = clampNumber(value, 1, 20);
  if (safeValue >= 8) return 8;
  if (safeValue >= 6) return 6;
  if (safeValue >= 4) return 4;
  if (safeValue >= 2) return 2;
  return 1;
}

function formatCapacityLabel(value: number) {
  return `${Math.max(1, value)} kursi`;
}

function confirmTitle(type?: "regenerate" | "deactivate" | "delete") {
  if (type === "regenerate") return "Regenerate QR?";
  if (type === "deactivate") return "Nonaktifkan meja?";
  if (type === "delete") return "Hapus meja?";
  return "Konfirmasi action";
}

function confirmDescription(action: null | { type: "regenerate" | "deactivate" | "delete"; table: TableRecord }) {
  if (!action) return "";
  if (action.type === "regenerate") {
    return `${action.table.name}: token akan diganti dan QR lama tidak berlaku lagi.`;
  }
  if (action.type === "deactivate") {
    return `${action.table.name}: pelanggan tidak bisa lagi order dari QR meja ini.`;
  }
  return `${action.table.name}: meja dan QR akan dihapus dari daftar.`;
}
