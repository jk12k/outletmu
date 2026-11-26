"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarDays, HandCoins, Layers3, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, PremiumInput, PremiumSelect, PremiumTextarea, SearchInput, SegmentedChoice } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { expenseCategoryOptions, getExpenseCategoryLabel } from "@/lib/expense-categories";
import { formatCurrency } from "@/lib/utils";

type Expense = {
  id: string;
  category: string;
  categoryLabel: string;
  amount: number;
  date: string;
  note: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

type ExpenseSummary = {
  totalAmount: number;
  totalCount: number;
  topCategory: null | {
    category: string;
    label: string;
    amount: number;
    count: number;
  };
};

type ExpenseFormState = {
  category: string;
  amount: string;
  date: string;
  note: string;
};

const rangeOptions = [
  { value: "today", label: "Hari ini" },
  { value: "7d", label: "7 hari" },
  { value: "30d", label: "30 hari" },
  { value: "custom", label: "Custom" }
];

const allCategoryOption = { value: "all", label: "Semua kategori" };
const categoryFilterOptions = [allCategoryOption, ...expenseCategoryOptions];
const initialSummary: ExpenseSummary = { totalAmount: 0, totalCount: 0, topCategory: null };

export function ExpensesPage() {
  const toast = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>(initialSummary);
  const [range, setRange] = useState("today");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [customFrom, setCustomFrom] = useState(getDateInputValue());
  const [customTo, setCustomTo] = useState(getDateInputValue());
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState<ExpenseFormState>(() => makeEmptyForm());

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "30");

    if (range === "custom") {
      params.set("from", customFrom);
      params.set("to", customTo);
    } else {
      params.set("range", range);
    }

    if (category !== "all") params.set("category", category);
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  }, [category, customFrom, customTo, page, range, search]);

  useEffect(() => {
    let active = true;

    async function loadExpenses() {
      setLoading(true);
      try {
        const response = await fetch(`/api/expenses?${queryString}`, { cache: "no-store" });
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
          data?: ExpenseResponseData;
        } & ExpenseResponseData;

        const payload = data.data ?? data;
        if (!active) return;

        if (!response.ok) {
          toast.error("Expense gagal dimuat", data.message ?? data.error ?? "Pengeluaran operasional belum bisa dimuat.");
          return;
        }

        setExpenses(payload.expenses ?? []);
        setSummary(payload.summary ?? initialSummary);
        setTotalPages(payload.totalPages ?? 1);
      } catch {
        if (active) toast.error("Expense gagal dimuat", "Koneksi ke API pengeluaran belum tersedia.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadExpenses();
    return () => {
      active = false;
    };
  }, [queryString, toast]);

  const openCreateForm = () => {
    setEditingExpense(null);
    setForm(makeEmptyForm());
    setFormError("");
    setFormOpen(true);
  };

  const openEditForm = (expense: Expense) => {
    setEditingExpense(expense);
    setForm({
      category: expense.category,
      amount: formatCurrency(expense.amount),
      date: getDateInputValue(new Date(expense.date)),
      note: expense.note
    });
    setFormError("");
    setFormOpen(true);
  };

  const saveExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const amount = parseRupiahInput(form.amount);
    if (amount <= 0) {
      setFormError("Nominal pengeluaran wajib lebih dari Rp0.");
      return;
    }

    if (!form.date) {
      setFormError("Tanggal pengeluaran wajib diisi.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const response = await fetch(editingExpense ? `/api/expenses/${editingExpense.id}` : "/api/expenses", {
        method: editingExpense ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: form.category,
          amount,
          date: form.date,
          note: form.note.trim() || null
        })
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        expense?: Expense;
        data?: { expense?: Expense };
      };
      const expense = data.expense ?? data.data?.expense;

      if (!response.ok || !expense) {
        setFormError(data.message ?? data.error ?? "Pengeluaran belum bisa disimpan.");
        return;
      }

      if (editingExpense) {
        setExpenses((current) => current.map((item) => (item.id === expense.id ? expense : item)));
        toast.success("Pengeluaran diperbarui", `${expense.categoryLabel} tersimpan.`);
      } else {
        setExpenses((current) => [expense, ...current].slice(0, 30));
        setSummary((current) => ({
          ...current,
          totalAmount: current.totalAmount + expense.amount,
          totalCount: current.totalCount + 1
        }));
        toast.success("Pengeluaran ditambahkan", `${expense.categoryLabel} sebesar ${formatCurrency(expense.amount)}.`);
      }

      setFormOpen(false);
      setEditingExpense(null);
    } catch {
      setFormError("Pengeluaran belum bisa disimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async () => {
    if (!deleteTarget || deleting) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/expenses/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };

      if (!response.ok) {
        toast.error("Delete gagal", data.message ?? data.error ?? "Pengeluaran belum bisa dihapus.");
        return;
      }

      setExpenses((current) => current.filter((item) => item.id !== deleteTarget.id));
      setSummary((current) => ({
        ...current,
        totalAmount: Math.max(0, current.totalAmount - deleteTarget.amount),
        totalCount: Math.max(0, current.totalCount - 1)
      }));
      toast.success("Pengeluaran dihapus", "Data tidak lagi dihitung di laporan.");
      setDeleteTarget(null);
    } catch {
      toast.error("Delete gagal", "Pengeluaran belum bisa dihapus.");
    } finally {
      setDeleting(false);
    }
  };

  const setRangeAndReset = (value: string) => {
    setRange(value);
    setPage(1);
  };

  return (
    <section className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={<HandCoins className="size-5" />}
          label="Total pengeluaran periode"
          value={formatCurrency(summary.totalAmount)}
          helper={range === "custom" ? `${customFrom} - ${customTo}` : rangeLabel(range)}
        />
        <SummaryCard
          icon={<Layers3 className="size-5" />}
          label="Kategori terbesar"
          value={summary.topCategory ? summary.topCategory.label : "-"}
          helper={summary.topCategory ? formatCurrency(summary.topCategory.amount) : "Belum ada pengeluaran"}
        />
        <SummaryCard
          icon={<ReceiptText className="size-5" />}
          label="Jumlah transaksi pengeluaran"
          value={`${summary.totalCount}`}
          helper="Transaksi expense tercatat"
        />
      </div>

      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <SegmentedChoice value={range} options={rangeOptions} onChange={setRangeAndReset} className="w-full xl:w-auto" />
            <Button className="w-full xl:w-auto" onClick={openCreateForm}>
              <Plus className="size-4" />
              Tambah pengeluaran
            </Button>
          </div>

          {range === "custom" ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:max-w-xl">
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Dari tanggal</span>
                <PremiumInput type="date" value={customFrom} onChange={(event) => { setCustomFrom(event.target.value); setPage(1); }} />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Sampai tanggal</span>
                <PremiumInput type="date" value={customTo} onChange={(event) => { setCustomTo(event.target.value); setPage(1); }} />
              </label>
            </div>
          ) : null}

          <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_240px]">
            <SearchInput
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari catatan atau kategori..."
            />
            <PremiumSelect
              value={category}
              options={categoryFilterOptions}
              onChange={(value) => {
                setCategory(value);
                setPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="hidden md:block">
            <DataTable>
              <THead>
                <TR>
                  <TH>Tanggal</TH>
                  <TH>Kategori</TH>
                  <TH>Catatan</TH>
                  <TH className="text-right">Nominal</TH>
                  <TH>Dibuat oleh</TH>
                  <TH className="w-28 text-right">Action</TH>
                </TR>
              </THead>
              <TBody>
                {expenses.map((expense) => (
                  <TR key={expense.id}>
                    <TD className="whitespace-nowrap">{formatExpenseDate(expense.date)}</TD>
                    <TD>
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                        {expense.categoryLabel}
                      </span>
                    </TD>
                    <TD className="max-w-[280px]">
                      <span className="line-clamp-2 text-muted-foreground">{expense.note || "-"}</span>
                    </TD>
                    <TD className="text-right font-semibold tabular-nums">{formatCurrency(expense.amount)}</TD>
                    <TD>{expense.createdByName}</TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="iconSm" aria-label="Edit pengeluaran" onClick={() => openEditForm(expense)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button variant="ghost" size="iconSm" aria-label="Hapus pengeluaran" onClick={() => setDeleteTarget(expense)}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </DataTable>
          </div>

          <div className="space-y-3 p-3 md:hidden">
            {expenses.map((expense) => (
              <article key={expense.id} className="rounded-2xl border border-border bg-background/64 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{expense.categoryLabel}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{formatExpenseDate(expense.date)}</p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(expense.amount)}</p>
                </div>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{expense.note || "Tidak ada catatan."}</p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="truncate text-xs text-muted-foreground">Oleh {expense.createdByName}</span>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="outline" size="iconSm" aria-label="Edit pengeluaran" onClick={() => openEditForm(expense)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="outline" size="iconSm" aria-label="Hapus pengeluaran" onClick={() => setDeleteTarget(expense)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {!loading && !expenses.length ? (
            <div className="p-8 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-6" />
              </div>
              <p className="mt-4 font-semibold">Belum ada pengeluaran</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">Tambahkan biaya operasional agar laporan laba bersih lebih akurat.</p>
            </div>
          ) : null}

          {loading ? (
            <div className="p-8 text-center text-sm font-semibold text-muted-foreground">Memuat pengeluaran...</div>
          ) : null}

          <div className="flex flex-col gap-2 border-t border-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Halaman {page} dari {totalPages}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Sebelumnya
              </Button>
              <Button variant="outline" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>
                Berikutnya
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={formOpen}
        title={editingExpense ? "Edit pengeluaran" : "Tambah pengeluaran"}
        description="Isi kategori, nominal, tanggal, dan catatan biaya operasional outlet."
        onClose={() => {
          if (!saving) setFormOpen(false);
        }}
      >
        <form className="space-y-4 p-4 sm:p-5" onSubmit={saveExpense}>
          <FormField label="Kategori">
            <PremiumSelect
              value={form.category}
              options={expenseCategoryOptions}
              onChange={(value) => setForm((current) => ({ ...current, category: value }))}
            />
          </FormField>
          <FormField label="Nominal">
            <PremiumInput
              value={form.amount}
              inputMode="numeric"
              placeholder="Rp0"
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  amount: formatRupiahInput(parseRupiahInput(event.target.value))
                }))
              }
            />
          </FormField>
          <FormField label="Tanggal">
            <PremiumInput
              type="date"
              value={form.date}
              onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
            />
          </FormField>
          <FormField label="Catatan" helper="Maksimal 240 karakter. Attachment bisa ditambahkan di iterasi berikutnya.">
            <PremiumTextarea
              value={form.note}
              maxLength={240}
              placeholder="Contoh: Test operasional"
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
            />
          </FormField>

          {formError ? (
            <div className="rounded-2xl bg-destructive/10 p-3 text-sm leading-6 text-destructive">{formError}</div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" size="lg" disabled={saving} onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? "Menyimpan..." : editingExpense ? "Simpan perubahan" : "Tambah pengeluaran"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus pengeluaran?"
        description="Pengeluaran ini tidak akan dihitung lagi di laporan laba bersih. Action ini memakai soft delete."
        confirmLabel="Hapus pengeluaran"
        variant="danger"
        isLoading={deleting}
        onConfirm={deleteExpense}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      >
        {deleteTarget ? (
          <div className="space-y-1 text-sm">
            <p className="font-semibold">{getExpenseCategoryLabel(deleteTarget.category)}</p>
            <p className="text-muted-foreground">{deleteTarget.note || "Tidak ada catatan."}</p>
            <p className="font-semibold tabular-nums">{formatCurrency(deleteTarget.amount)}</p>
          </div>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  helper
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <Card className="min-w-0 overflow-hidden rounded-[22px]">
      <CardContent className="p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10">{icon}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 break-words text-xl font-semibold tracking-tight md:text-2xl">{value}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{helper}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function makeEmptyForm(): ExpenseFormState {
  return {
    category: "OTHER",
    amount: "",
    date: getDateInputValue(),
    note: ""
  };
}

function getDateInputValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function parseRupiahInput(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

function formatRupiahInput(value: number) {
  return value > 0 ? formatCurrency(value) : "";
}

function formatExpenseDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium"
  }).format(new Date(value));
}

function rangeLabel(value: string) {
  if (value === "today") return "Hari ini";
  if (value === "7d") return "7 hari";
  if (value === "30d") return "30 hari";
  return "Periode terpilih";
}

type ExpenseResponseData = {
  expenses?: Expense[];
  summary?: ExpenseSummary;
  totalPages?: number;
};
