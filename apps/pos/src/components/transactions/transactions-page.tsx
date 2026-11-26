"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Ban, Eye, FileDown, Printer, ReceiptText, RefreshCcw, Search, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, PremiumInput, PremiumTextarea, SegmentedChoice } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ReauthDialog } from "@/components/ui/reauth-dialog";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { getPaymentMethodLabel, normalizePaymentMethodKey } from "@/lib/payment-method-labels";
import { hasFreshReauth, withReauthHeader } from "@/lib/reauth-client";
import { canVoidTransaction } from "@/lib/role-permissions";
import { cn, formatCurrency } from "@/lib/utils";
import type { Transaction } from "@/types/outletmu";

const rangeOptions = [
  { value: "today", label: "Hari ini" },
  { value: "7d", label: "7 hari" },
  { value: "30d", label: "30 hari" }
];

type TransactionsResponse = {
  transactions?: Transaction[];
  totalCount?: number;
  outletTimezone?: string;
  error?: string;
  message?: string;
};

type TransactionDetailResponse = {
  transaction?: Transaction;
  error?: string;
  message?: string;
};

type SessionResponse = {
  user?: { role?: string };
};

export function TransactionsPage() {
  const toast = useToast();
  const [range, setRange] = useState("today");
  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [outletTimezone, setOutletTimezone] = useState("Asia/Jakarta");
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthAfter, setReauthAfter] = useState<(() => void) | null>(null);

  const canVoid = canVoidTransaction(role);
  const canExport = canVoid;

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range, pageSize: "50" });
      if (committedQuery.trim()) params.set("q", committedQuery.trim());
      const response = await fetch(`/api/transactions?${params.toString()}`, { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as TransactionsResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/transactions";
        return;
      }

      if (!response.ok || !data.transactions) {
        toast.error("Transaksi gagal dimuat", data.message ?? data.error ?? "Coba refresh halaman.");
        setTransactions([]);
        setTotalCount(0);
        return;
      }

      setTransactions(data.transactions);
      setOutletTimezone(data.outletTimezone ?? "Asia/Jakarta");
      setTotalCount(data.totalCount ?? data.transactions.length);
    } catch {
      toast.error("Transaksi gagal dimuat", "API belum bisa diakses.");
    } finally {
      setLoading(false);
    }
  }, [committedQuery, range, toast]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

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

  const paidTotal = useMemo(
    () => transactions.filter((transaction) => transaction.status === "success").reduce((sum, transaction) => sum + transaction.amount, 0),
    [transactions]
  );

  const openDetail = async (transaction: Transaction) => {
    setSelected(transaction);
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/transactions/${transaction.id}`, { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as TransactionDetailResponse;
      if (!response.ok || !data.transaction) {
        toast.error("Detail transaksi gagal dimuat", data.message ?? data.error ?? "Coba ulang.");
        return;
      }
      setSelected(data.transaction);
    } catch {
      toast.error("Detail transaksi gagal dimuat", "API belum bisa diakses.");
    } finally {
      setDetailLoading(false);
    }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCommittedQuery(query.trim());
  };

  const submitVoid = async () => {
    if (!voidTarget || voiding) return;
    const reason = voidReason.trim();
    if (reason.length < 5) {
      toast.error("Alasan wajib diisi", "Minimal 5 karakter untuk void transaksi.");
      return;
    }

    setVoiding(true);
    try {
      const response = await fetch(`/api/transactions/${voidTarget.id}/void`, {
        method: "POST",
        headers: withReauthHeader({ "Content-Type": "application/json" }),
        body: JSON.stringify({ reason })
      });
      const data = (await response.json().catch(() => ({}))) as TransactionDetailResponse;

      if (!response.ok || !data.transaction) {
        toast.error("Void transaksi gagal", data.message ?? data.error ?? "Coba ulang.");
        return;
      }

      toast.success("Transaksi di-void", `${data.transaction.orderCode ?? data.transaction.transactionNumber} tidak lagi dihitung omzet.`);
      setVoidTarget(null);
      setVoidReason("");
      setSelected(data.transaction);
      await loadTransactions();
    } catch {
      toast.error("Void transaksi gagal", "API belum bisa diakses.");
    } finally {
      setVoiding(false);
    }
  };

  return (
    <>
      <section className="grid min-w-0 items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden border-border/80 shadow-soft">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Filter transaksi</p>
                <p className="text-xs leading-5 text-muted-foreground">Cari transaksi selesai berdasarkan periode atau kata kunci.</p>
              </div>
              <span className="w-fit rounded-full border border-primary/15 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                {rangeOptions.find((option) => option.value === range)?.label ?? "Filter aktif"}
              </span>
            </div>
            <div className="grid min-w-0 gap-3 lg:grid-cols-[auto_minmax(280px,1fr)] lg:items-center">
              <SegmentedChoice value={range} options={rangeOptions} onChange={setRange} className="min-w-0" />
              <form className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] lg:justify-self-end lg:w-[min(100%,560px)]" onSubmit={submitSearch}>
              <label className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <PremiumInput
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari nomor, customer, kasir"
                  className="h-11 pl-9"
                />
              </label>
              <Button type="submit" variant="outline" className="h-11 w-full px-5 sm:w-auto sm:min-w-24">
                <Search className="size-4 sm:hidden" />
                Cari
              </Button>
              </form>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-primary/10 bg-gradient-to-br from-card to-secondary/45 shadow-soft">
          <CardContent className="flex h-full min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ReceiptText className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Total paid</p>
                <p className="mt-1 break-words text-2xl font-semibold leading-tight tabular-nums tracking-normal">{formatCurrency(paidTotal)}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{transactions.length} transaksi tampil</p>
              </div>
            </div>
            <div className={cn("grid gap-2", canExport ? "grid-cols-2" : "grid-cols-1")}>
              {canExport ? (
                <a href={`/api/export/transactions?range=${encodeURIComponent(range)}`}>
                  <Button variant="outline" size="icon" className="h-11 w-full rounded-xl bg-background/70" aria-label="Export CSV transaksi">
                    <FileDown className="size-4" />
                  </Button>
                </a>
              ) : null}
              <Button variant="outline" size="icon" className="h-11 w-full rounded-xl bg-background/70" aria-label="Refresh transaksi" onClick={loadTransactions} disabled={loading}>
                <RefreshCcw className="size-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <Card className="mt-4 overflow-hidden border-border/80 shadow-soft">
        <CardHeader className="flex flex-col gap-3 border-b border-border/70 bg-secondary/24 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <CardTitle className="text-lg">Riwayat transaksi</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{totalCount} transaksi selesai untuk filter aktif.</p>
          </div>
          <span className="inline-flex w-fit shrink-0 rounded-full border border-border/80 bg-background/72 px-3 py-1 text-xs font-semibold text-muted-foreground">
            {transactions.length} tampil
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 sm:p-5">
              <SkeletonRows />
            </div>
          ) : transactions.length ? (
            <>
              <div className="space-y-3 p-3 sm:p-4 md:hidden">
                {transactions.map((transaction) => (
                  <TransactionMobileCard
                    key={transaction.id}
                    transaction={transaction}
                    outletTimezone={outletTimezone}
                    canVoid={canVoid}
                    onDetail={() => openDetail(transaction)}
                    onVoid={() => {
                      requestReauth(() => {
                        setVoidTarget(transaction);
                        setVoidReason("");
                      });
                    }}
                  />
                ))}
              </div>

              <div className="hidden px-2 pb-2 pt-1 md:block">
                <DataTable className="min-w-[860px]">
                  <THead className="bg-secondary/45 text-[11px] uppercase tracking-[0.08em]">
                    <TR>
                      <TH className="px-3 py-3">Nomor</TH>
                      <TH className="px-3 py-3">Waktu</TH>
                      <TH className="px-3 py-3">Kasir</TH>
                      <TH className="px-3 py-3">Metode</TH>
                      <TH className="px-3 py-3">Status</TH>
                      <TH className="px-3 py-3 text-right">Total</TH>
                      <TH className="px-3 py-3 text-right">Aksi</TH>
                    </TR>
                  </THead>
                  <TBody className="divide-y divide-border/70">
                    {transactions.map((transaction) => (
                      <TR key={transaction.id} className="transition-colors hover:bg-secondary/35">
                        <TD className="min-w-[170px] px-3 py-3">
                          <p className="font-semibold leading-5">{transaction.transactionNumber ?? transaction.orderCode ?? transaction.id.slice(0, 8)}</p>
                          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{transaction.customerName ?? "Walk-in / POS"}</p>
                        </TD>
                        <TD className="min-w-[145px] px-3 py-3 text-sm text-muted-foreground">{formatDateTime(transaction.paidAt, outletTimezone)}</TD>
                        <TD className="min-w-[110px] px-3 py-3 font-medium">{transaction.cashierName ?? "System"}</TD>
                        <TD className="px-3 py-3">
                          <PaymentMethodBadge method={transaction.method} />
                        </TD>
                        <TD className="px-3 py-3">
                          <TransactionStatusBadge status={transaction.status} />
                        </TD>
                        <TD className="px-3 py-3 text-right text-base font-semibold tabular-nums">{formatCurrency(transaction.amount)}</TD>
                        <TD className="px-3 py-3">
                          <div className="ml-auto inline-flex items-center justify-end gap-1.5 rounded-2xl border border-border/70 bg-background/72 p-1">
                            <Button
                              variant="ghost"
                              size="iconSm"
                              className="rounded-xl text-muted-foreground hover:text-foreground"
                              aria-label="Detail transaksi"
                              onClick={() => openDetail(transaction)}
                            >
                              <Eye className="size-4" />
                            </Button>
                            <Link href={`/transactions/${transaction.id}/receipt`} aria-label="Cetak ulang struk">
                              <Button variant="ghost" size="iconSm" className="rounded-xl text-muted-foreground hover:text-foreground">
                                <Printer className="size-4" />
                              </Button>
                            </Link>
                            {canVoid && transaction.status === "success" ? (
                              <Button
                                variant="ghost"
                                size="iconSm"
                                className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                                aria-label="Void transaksi"
                                onClick={() => {
                                  requestReauth(() => {
                                    setVoidTarget(transaction);
                                    setVoidReason("");
                                  });
                                }}
                              >
                                <Ban className="size-4" />
                              </Button>
                            ) : null}
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </DataTable>
              </div>
            </>
          ) : (
            <div className="p-4 sm:p-5">
              <EmptyState title="Belum ada transaksi" description="Transaksi paid/final akan muncul di sini setelah pembayaran berhasil." />
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selected)}
        title="Detail transaksi"
        description={selected ? selected.transactionNumber ?? selected.orderCode : undefined}
        onClose={() => setSelected(null)}
        className="max-w-2xl"
      >
        {selected ? (
          <div className="space-y-4 p-4 sm:p-5">
            {detailLoading ? <div className="h-20 animate-pulse rounded-2xl bg-secondary" /> : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <Info label="Total" value={formatCurrency(selected.amount)} />
              <Info label="Metode" value={getPaymentMethodLabel(selected.method)} />
              <Info label="Kasir" value={selected.cashierName ?? "System"} />
            </div>
            <div className="rounded-2xl border border-border bg-background/72 p-4">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <span className="text-sm font-semibold text-muted-foreground">Item</span>
                <span className="text-sm font-semibold text-muted-foreground">Subtotal</span>
              </div>
              <div className="divide-y divide-border">
                {(selected.order?.items ?? []).map((item) => (
                  <div key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold">{item.quantity}x {item.productName}</span>
                      {item.modifiers.length ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.modifiers.map((modifier) => modifier.valueName).join(" · ")}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-2 rounded-2xl bg-secondary p-4 text-sm">
              <SummaryRow label="Subtotal" value={selected.subtotal ?? selected.order?.subtotal ?? 0} />
              <SummaryRow label="Service" value={selected.serviceCharge ?? selected.order?.serviceCharge ?? 0} />
              <SummaryRow label="Pajak" value={selected.tax ?? selected.order?.tax ?? 0} />
              <div className="flex justify-between border-t border-border pt-2 font-semibold">
                <span>Total</span>
                <span>{formatCurrency(selected.total ?? selected.order?.total ?? selected.amount)}</span>
              </div>
              {selected.method === "cash" ? (
                <>
                  <SummaryRow label="Uang dibayar" value={selected.paidAmount ?? selected.amount} />
                  <SummaryRow label="Kembalian" value={selected.changeAmount ?? 0} />
                </>
              ) : null}
            </div>
            {selected.status === "refunded" ? (
              <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
                <p className="font-semibold">Transaksi sudah void/refund.</p>
                {selected.voidReason ? <p className="mt-1">{selected.voidReason}</p> : null}
              </div>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Link href={`/transactions/${selected.id}/receipt`}>
                <Button variant="outline" className="w-full sm:w-auto">
                  <Printer className="size-4" />
                  Cetak ulang
                </Button>
              </Link>
              {canVoid && selected.status === "success" ? (
                <Button
                  variant="destructive"
                  onClick={() => {
                    requestReauth(() => {
                      setVoidTarget(selected);
                      setVoidReason("");
                    });
                  }}
                >
                  <XCircle className="size-4" />
                  Void Transaksi
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void transaksi ini?"
        description="Transaksi akan ditandai refund/void, tidak dihitung laporan, dan stok item akan dikembalikan."
        confirmLabel="Void Transaksi"
        cancelLabel="Batal"
        variant="danger"
        isLoading={voiding}
        requireCheckbox
        checkboxLabel="Saya paham transaksi ini akan dibatalkan dan memengaruhi laporan."
        onCancel={() => {
          if (!voiding) {
            setVoidTarget(null);
            setVoidReason("");
          }
        }}
        onConfirm={submitVoid}
      >
        <div className="space-y-4">
          {voidTarget ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Info label="Nomor" value={voidTarget.transactionNumber ?? voidTarget.orderCode ?? voidTarget.id.slice(0, 8)} />
              <Info label="Total" value={formatCurrency(voidTarget.amount)} />
            </div>
          ) : null}
          <FormField label="Alasan void" helper="Wajib diisi untuk audit log.">
            <PremiumTextarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Contoh: salah input item / transaksi batal"
              className="min-h-24 bg-background"
            />
          </FormField>
        </div>
      </ConfirmDialog>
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

function TransactionStatusBadge({ status }: { status: Transaction["status"] }) {
  const styles: Record<Transaction["status"], string> = {
    success: "border-success/20 bg-success/10 text-success",
    pending: "border-warning/25 bg-warning/15 text-amber-700 dark:text-amber-300",
    failed: "border-border bg-secondary text-secondary-foreground",
    refunded: "border-destructive/20 bg-destructive/10 text-destructive"
  };

  return (
    <Badge variant="outline" className={cn("min-w-[84px] justify-center px-2.5 py-1", styles[status])}>
      {status === "refunded" ? "VOID" : status.toUpperCase()}
    </Badge>
  );
}

function PaymentMethodBadge({ method }: { method: Transaction["method"] }) {
  const methodKey = normalizePaymentMethodKey(method);
  const styles: Record<string, string> = {
    qris: "border-primary/20 bg-primary/10 text-primary",
    cash: "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    card: "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    transfer: "border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    "member-balance": "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
  };

  return (
    <Badge variant="outline" className={cn("min-w-[76px] justify-center px-2.5 py-1", styles[methodKey] ?? styles.cash)}>
      {getPaymentMethodLabel(method)}
    </Badge>
  );
}

function TransactionMobileCard({
  transaction,
  outletTimezone,
  canVoid,
  onDetail,
  onVoid
}: {
  transaction: Transaction;
  outletTimezone: string;
  canVoid: boolean;
  onDetail: () => void;
  onVoid: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-background/72 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{transaction.transactionNumber ?? transaction.orderCode ?? transaction.id.slice(0, 8)}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{transaction.customerName ?? "Walk-in / POS"}</p>
        </div>
        <TransactionStatusBadge status={transaction.status} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <Info label="Total" value={formatCurrency(transaction.amount)} />
        <div className="rounded-2xl border border-border bg-background/72 p-3">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Metode</p>
          <div className="mt-1">
            <PaymentMethodBadge method={transaction.method} />
          </div>
        </div>
        <Info label="Waktu" value={formatDateTime(transaction.paidAt, outletTimezone)} />
        <Info label="Kasir" value={transaction.cashierName ?? "System"} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={onDetail}>
          <Eye className="size-4" />
          Detail
        </Button>
        <Link href={`/transactions/${transaction.id}/receipt`} className="min-w-0">
          <Button variant="outline" size="sm" className="w-full">
            <Printer className="size-4" />
            Print
          </Button>
        </Link>
        {canVoid && transaction.status === "success" ? (
          <Button variant="destructive" size="sm" className="col-span-2" onClick={onVoid}>
            <Ban className="size-4" />
            Void Transaksi
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-background/72 p-3">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="text-foreground tabular-nums">{formatCurrency(value)}</span>
    </div>
  );
}

function SkeletonRows() {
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
    <div className="rounded-[24px] border border-dashed border-border bg-secondary/24 p-8 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-background text-muted-foreground shadow-sm">
        <ReceiptText className="size-6" />
      </div>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function formatDateTime(value: string, timezone = "Asia/Jakarta") {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(new Date(value));
}
