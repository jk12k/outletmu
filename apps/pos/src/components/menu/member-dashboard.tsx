"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleAlert, Clock3, Coins, LogOut, Mail, Phone, QrCode, ReceiptText, UserRound, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { cn, formatCurrency } from "@/lib/utils";

type MemberProfile = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  balance: number;
};

type MemberTransaction = {
  id: string;
  transactionNumber: string;
  receiptToken?: string;
  amount: number;
  method: string;
  status: string;
  paidAt: string;
  order?: {
    code: string;
    items?: Array<{
      id: string;
      productName: string;
      quantity: number;
      totalPrice: number;
    }>;
  };
};

type BalanceLedger = {
  id: string;
  type: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId?: string;
  note?: string;
  createdAt: string;
};

type MemberTopUpTransaction = {
  id: string;
  amount: number;
  status: "PENDING" | "PAID" | "EXPIRED" | "FAILED";
  paymentMethod?: string;
  providerReference?: string;
  expiresAt: string;
  paidAt?: string;
  createdAt: string;
};

type TopUpPaymentState = {
  id: string;
  token: string;
  url: string;
  qrDataUrl?: string;
  amount: number;
  expiresAt: string;
  status: "waiting" | "confirmed" | "expired" | "error";
  message?: string;
};

type MemberDashboardProps = {
  outlet: {
    id: string;
    slug: string;
    name: string;
  };
  table: {
    number: string;
    name: string;
  };
  member: MemberProfile;
  transactions: MemberTransaction[];
  ledger: BalanceLedger[];
  topUps: MemberTopUpTransaction[];
  menuSessionExpiresAt: string;
};

const topUpPresets = [25_000, 50_000, 100_000, 200_000] as const;

const ledgerTypeLabels: Record<string, string> = {
  TOPUP: "Top up",
  PAYMENT: "Pembayaran",
  REFUND: "Refund",
  ADJUSTMENT: "Penyesuaian"
};

export function MemberDashboard({
  outlet,
  table,
  member,
  transactions,
  ledger,
  topUps,
  menuSessionExpiresAt
}: MemberDashboardProps) {
  const router = useRouter();
  const toast = useToast();
  const [currentMember, setCurrentMember] = useState(member);
  const [topUpHistory, setTopUpHistory] = useState(topUps);
  const [topupOpen, setTopupOpen] = useState(false);
  const [topUpSelection, setTopUpSelection] = useState<number | "custom">(topUpPresets[1]);
  const [customTopUpInput, setCustomTopUpInput] = useState("");
  const [topUpPayment, setTopUpPayment] = useState<TopUpPaymentState | null>(null);
  const [topUpSecondsLeft, setTopUpSecondsLeft] = useState(0);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [topUpError, setTopUpError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const menuHref = `/menu/${encodeURIComponent(outlet.slug)}`;
  const topUpCopy = getTopUpPaymentCopy(topUpPayment?.status ?? "waiting", topUpPayment?.message);
  const TopUpStatusIcon = topUpCopy.icon;
  const selectedTopUpAmount = useMemo(() => {
    if (topUpSelection === "custom") return parseRupiahInput(customTopUpInput);
    return topUpSelection;
  }, [customTopUpInput, topUpSelection]);

  useEffect(() => {
    setCurrentMember(member);
  }, [member]);

  useEffect(() => {
    setTopUpHistory(topUps);
  }, [topUps]);

  useEffect(() => {
    if (!topupOpen || !topUpPayment?.token || topUpPayment.status !== "waiting") return;

    const checkStatus = async () => {
      try {
        const params = new URLSearchParams({
          outletSlug: outlet.slug,
          token: topUpPayment.token
        });
        const response = await fetch(`/api/menu/member/topup/status?${params.toString()}`, { cache: "no-store" });
        const data = (await response.json().catch(() => ({}))) as TopUpStatusResponse;
        const topUpTransaction = data.topUpTransaction ?? data.data?.topUpTransaction;
        const status = data.status ?? data.data?.status ?? topUpTransaction?.status;

        if (!response.ok || !topUpTransaction) return;

        upsertTopUpHistory(topUpTransaction);

        if (typeof (data.memberBalance ?? data.data?.memberBalance) === "number") {
          const memberBalance = data.memberBalance ?? data.data?.memberBalance;
          setCurrentMember((current) => ({ ...current, balance: memberBalance as number }));
        }

        if (status === "PAID") {
          setTopUpPayment((current) =>
            current?.token === topUpPayment.token ? { ...current, status: "confirmed", message: "Top up berhasil" } : current
          );
          toast.success("Top up berhasil", `Saldo Member bertambah ${formatCurrency(topUpTransaction.amount)}.`);
          router.refresh();
        }

        if (status === "EXPIRED" || status === "FAILED") {
          setTopUpPayment((current) =>
            current?.token === topUpPayment.token
              ? { ...current, status: status === "EXPIRED" ? "expired" : "error", message: data.message ?? data.data?.message }
              : current
          );
        }
      } catch {
        // Polling is best effort; explicit confirmation still shows API errors.
      }
    };

    void checkStatus();
    const interval = window.setInterval(checkStatus, 3000);
    return () => window.clearInterval(interval);
  }, [outlet.slug, router, toast, topUpPayment?.status, topUpPayment?.token, topupOpen]);

  useEffect(() => {
    if (!topupOpen || !topUpPayment?.expiresAt || topUpPayment.status !== "waiting") return;

    const updateCountdown = () => {
      const expiresAt = new Date(topUpPayment.expiresAt).getTime();
      const secondsLeft = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setTopUpSecondsLeft(secondsLeft);

      if (secondsLeft <= 0) {
        const params = new URLSearchParams({
          outletSlug: outlet.slug,
          token: topUpPayment.token
        });
        void fetch(`/api/menu/member/topup/status?${params.toString()}`, { cache: "no-store" }).catch(() => undefined);
        setTopUpPayment((current) =>
          current?.token === topUpPayment.token && current.status === "waiting"
            ? { ...current, status: "expired", message: "Waktu pembayaran top up habis." }
            : current
        );
        setTopUpHistory((current) =>
          current.map((entry) => (entry.id === topUpPayment.id && entry.status === "PENDING" ? { ...entry, status: "EXPIRED" } : entry))
        );
      }
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [outlet.slug, topUpPayment?.expiresAt, topUpPayment?.id, topUpPayment?.status, topUpPayment?.token, topupOpen]);

  const upsertTopUpHistory = (entry: MemberTopUpTransaction) => {
    setTopUpHistory((current) => {
      const exists = current.some((item) => item.id === entry.id);
      const next = exists ? current.map((item) => (item.id === entry.id ? { ...item, ...entry } : item)) : [entry, ...current];
      return next.slice(0, 20);
    });
  };

  const resetTopUpForm = () => {
    setTopUpSelection(topUpPresets[1]);
    setCustomTopUpInput("");
    setTopUpError("");
  };

  const createTopUp = async () => {
    if (topUpLoading) return;

    if (selectedTopUpAmount <= 0) {
      setTopUpError("Nominal top up wajib lebih dari Rp 0.");
      return;
    }

    setTopUpLoading(true);
    setTopUpError("");

    try {
      const response = await fetch("/api/menu/member/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletSlug: outlet.slug,
          amount: selectedTopUpAmount
        })
      });
      const data = (await response.json().catch(() => ({}))) as TopUpCreateResponse;
      const topUpTransaction = data.topUpTransaction ?? data.data?.topUpTransaction;
      const mockPaymentToken = data.mockPaymentToken ?? data.data?.mockPaymentToken;
      const mockPaymentUrl = data.mockPaymentUrl ?? data.data?.mockPaymentUrl;
      const mockPaymentExpiresAt = data.mockPaymentExpiresAt ?? data.data?.mockPaymentExpiresAt;
      const mockPaymentQrDataUrl = data.mockPaymentQrDataUrl ?? data.data?.mockPaymentQrDataUrl;

      if (!response.ok || !topUpTransaction || !mockPaymentToken || !mockPaymentUrl || !mockPaymentExpiresAt) {
        setTopUpError(formatApiError(data, "Top up saldo belum bisa dibuat."));
        return;
      }

      upsertTopUpHistory(topUpTransaction);
      setTopUpPayment({
        id: topUpTransaction.id,
        token: mockPaymentToken,
        url: mockPaymentUrl,
        qrDataUrl: mockPaymentQrDataUrl,
        amount: topUpTransaction.amount,
        expiresAt: mockPaymentExpiresAt,
        status: "waiting",
        message: "Menunggu pembayaran top up"
      });
    } catch {
      setTopUpError("Top up saldo belum bisa dibuat.");
    } finally {
      setTopUpLoading(false);
    }
  };

  const confirmTopUp = async () => {
    if (!topUpPayment?.token || topUpLoading || topUpPayment.status !== "waiting") return;

    setTopUpLoading(true);
    setTopUpError("");

    try {
      const response = await fetch("/api/menu/member/topup/mock/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletSlug: outlet.slug,
          token: topUpPayment.token
        })
      });
      const data = (await response.json().catch(() => ({}))) as TopUpConfirmResponse;
      const topUpTransaction = data.topUpTransaction ?? data.data?.topUpTransaction;
      const member = data.member ?? data.data?.member;

      if (!response.ok || !topUpTransaction || !member) {
        const message = formatApiError(data, "Konfirmasi top up saldo belum bisa diproses.");
        setTopUpError(message);
        if (response.status === 410) {
          setTopUpPayment((current) => (current ? { ...current, status: "expired", message } : current));
        }
        return;
      }

      upsertTopUpHistory(topUpTransaction);
      setCurrentMember(member);
      setTopUpPayment((current) => (current ? { ...current, status: "confirmed", message: "Top up berhasil" } : current));
      toast.success("Top up berhasil", `Saldo Member sekarang ${formatCurrency(member.balance)}.`);
      router.refresh();
    } catch {
      setTopUpError("Konfirmasi top up saldo belum bisa diproses.");
    } finally {
      setTopUpLoading(false);
    }
  };

  const logoutMember = async () => {
    setLoggingOut(true);

    try {
      await fetch("/api/menu/member/logout", { method: "POST" });
    } catch {
      // Logout member remains local if the network is temporarily unavailable.
    } finally {
      window.localStorage.removeItem(`poskasir-member:${outlet.id}`);
      toast.success("Berhasil keluar dari akun member.");
      router.push(menuHref);
      router.refresh();
    }
  };

  return (
    <main className="min-h-dvh bg-background px-3 py-4 text-foreground sm:px-5 sm:py-6">
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href={menuHref}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-fit"
          >
            <ArrowLeft className="size-4" />
            Kembali ke menu
          </Link>
          <Button variant="outline" onClick={logoutMember} disabled={loggingOut}>
            <LogOut className="size-4" />
            {loggingOut ? "Keluar..." : "Logout member"}
          </Button>
        </div>

        <section className="overflow-hidden rounded-[28px] border border-border bg-card shadow-soft">
          <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0">
              <Badge>Member {outlet.name}</Badge>
              <h1 className="mt-3 text-2xl font-semibold tracking-normal sm:text-4xl">Dashboard Member</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                Saldo Member hanya untuk penggunaan internal di outlet ini. Guest checkout tetap tersedia dari menu QR.
              </p>
              <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
                <InfoPill icon={UserRound} label="Nama" value={currentMember.name} />
                <InfoPill icon={Mail} label="Email" value={currentMember.email ?? "-"} />
                <InfoPill icon={Phone} label="Nomor HP" value={currentMember.phone ?? "-"} />
              </div>
            </div>
            <div className="rounded-[24px] border border-primary/15 bg-primary/10 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-primary">Saldo Member</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums tracking-normal">
                    {formatCurrency(currentMember.balance)}
                  </p>
                </div>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Coins className="size-5" />
                </span>
              </div>
              <div className="mt-4 grid gap-2">
                <Button onClick={() => setTopupOpen(true)}>
                  <Coins className="size-4" />
                  Top Up Saldo
                </Button>
                <Link
                  href={menuHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Bayar dengan Saldo Member
                </Link>
              </div>
            </div>
          </div>
          <div className="border-t border-border bg-secondary/55 px-4 py-3 text-xs font-semibold text-muted-foreground sm:px-6">
            {table.name} · Sesi menu aktif sampai {formatDateTime(menuSessionExpiresAt)}
          </div>
        </section>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Riwayat Transaksi</CardTitle>
                <p className="text-sm text-muted-foreground">{transactions.length} transaksi terakhir</p>
              </div>
              <ReceiptText className="size-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {transactions.length ? (
                <div className="space-y-3">
                  {transactions.map((transaction) => (
                    <article key={transaction.id} className="rounded-2xl border border-border bg-background/64 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{transaction.transactionNumber}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(transaction.paidAt)}</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(transaction.amount)}</p>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Badge variant="success">{transaction.status}</Badge>
                        <Badge variant="outline">{getPaymentMethodLabel(transaction.method)}</Badge>
                      </div>
                      {transaction.order?.items?.length ? (
                        <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {transaction.order.items
                            .slice(0, 3)
                            .map((item) => `${item.quantity}x ${item.productName}`)
                            .join(", ")}
                        </p>
                      ) : null}
                      {transaction.receiptToken ? (
                        <Link
                          href={`/receipt/${encodeURIComponent(transaction.receiptToken)}`}
                          className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-background px-3 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ReceiptText className="size-4" />
                          Lihat Struk
                        </Link>
                      ) : null}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState title="Belum ada transaksi member" description="Transaksi guest tetap bisa dilakukan dari menu QR." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Riwayat Top Up</CardTitle>
                <p className="text-sm text-muted-foreground">{topUpHistory.length} top up terakhir</p>
              </div>
              <QrCode className="size-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {topUpHistory.length ? (
                <div className="space-y-3">
                  {topUpHistory.slice(0, 10).map((entry) => (
                    <article key={entry.id} className="rounded-2xl border border-border bg-background/64 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">Top Up Saldo</p>
                          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(entry.createdAt)}</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(entry.amount)}</p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge variant={entry.status === "PAID" ? "success" : entry.status === "PENDING" ? "warning" : "outline"}>
                          {topUpStatusLabel(entry.status)}
                        </Badge>
                        <Badge variant="outline">QRIS Demo</Badge>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">
                        {entry.status === "PENDING"
                          ? `Kedaluwarsa ${formatDateTime(entry.expiresAt)}`
                          : entry.paidAt
                            ? `Berhasil ${formatDateTime(entry.paidAt)}`
                            : "Belum berhasil dikonfirmasi."}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState title="Belum ada riwayat top up" description="Top Up Saldo dimulai dari member dan dikonfirmasi via QRIS Demo." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Riwayat Saldo</CardTitle>
                <p className="text-sm text-muted-foreground">{ledger.length} mutasi terakhir</p>
              </div>
              <Clock3 className="size-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {ledger.length ? (
                <div className="space-y-3">
                  {ledger.map((entry) => (
                    <article key={entry.id} className="rounded-2xl border border-border bg-background/64 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{ledgerTypeLabels[entry.type] ?? entry.type}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(entry.createdAt)}</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatLedgerDelta(entry)}</p>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <BalancePill label="Sebelum" value={entry.balanceBefore} />
                        <BalancePill label="Sesudah" value={entry.balanceAfter} />
                      </div>
                      {entry.note ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{entry.note}</p> : null}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState title="Belum ada mutasi saldo" description="Mutasi akan muncul setelah top up berhasil atau pembayaran memakai Saldo Member." />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={topupOpen}
        title="Top Up Saldo"
        description={topUpPayment ? "QRIS Demo untuk Top Up Saldo Member." : "Pilih nominal Top Up Saldo Member."}
        onClose={() => {
          if (topUpLoading) return;
          setTopupOpen(false);
          if (topUpPayment?.status && topUpPayment.status !== "waiting") {
            setTopUpPayment(null);
            resetTopUpForm();
          }
        }}
      >
        {topUpPayment ? (
          <div className="space-y-5 p-4 sm:p-5">
            <div className={cn("rounded-2xl border p-4", topUpCopy.panelClass)}>
              <div className="flex items-start gap-3">
                <TopUpStatusIcon className={cn("mt-0.5 size-6", topUpCopy.iconClass)} />
                <div>
                  <p className="font-semibold">{topUpCopy.title}</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Top Up Saldo · {formatCurrency(topUpPayment.amount)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mx-auto max-w-[276px] rounded-[28px] border border-border bg-white p-4 shadow-soft">
              {topUpPayment.qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={topUpPayment.qrDataUrl}
                  alt="QRIS Demo untuk Top Up Saldo Member"
                  className="aspect-square w-full rounded-[18px] object-contain"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-[18px] bg-secondary text-primary">
                  <QrCode className="size-14" />
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-secondary p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <WalletCards className="size-5 text-primary" />
                  Total QRIS Demo
                </span>
                <span className="font-semibold tabular-nums">{formatCurrency(topUpPayment.amount)}</span>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Menunggu pembayaran top up. Saldo Member bertambah setelah QRIS Demo dikonfirmasi.
              </p>
              {topUpPayment.status === "waiting" ? (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-background/70 px-3 py-2 text-xs font-semibold">
                  <span className="text-muted-foreground">Waktu tersisa</span>
                  <span className="font-mono text-base tabular-nums text-foreground">{formatPaymentCountdown(topUpSecondsLeft)}</span>
                </div>
              ) : null}
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Kedaluwarsa: {formatDateTime(topUpPayment.expiresAt)}
              </p>
            </div>

            {topUpError ? (
              <div className="rounded-2xl bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                <div className="flex items-start gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{topUpError}</span>
                </div>
              </div>
            ) : null}

            <div className="grid gap-2 sm:grid-cols-2">
              {topUpPayment.status === "waiting" ? (
                <Button variant="outline" onClick={() => setTopupOpen(false)} disabled={topUpLoading}>
                  Kembali
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setTopUpPayment(null);
                    resetTopUpForm();
                  }}
                  disabled={topUpLoading}
                >
                  Top up lagi
                </Button>
              )}
              <Button onClick={confirmTopUp} disabled={topUpLoading || topUpPayment.status !== "waiting"}>
                <CheckCircle2 className="size-4" />
                {topUpLoading ? "Memproses..." : "Simulasikan Pembayaran Berhasil"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-2">
              {topUpPresets.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  className={cn(
                    "min-h-14 rounded-2xl border px-3 text-sm font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    topUpSelection === amount ? "border-primary bg-primary/10 text-primary" : "border-border bg-background hover:bg-secondary"
                  )}
                  onClick={() => {
                    setTopUpSelection(amount);
                    setTopUpError("");
                  }}
                >
                  {formatCurrency(amount)}
                </button>
              ))}
            </div>

            <label className="block space-y-2" htmlFor="custom-topup-amount">
              <span className="text-sm font-medium">Nominal custom</span>
              <Input
                id="custom-topup-amount"
                value={customTopUpInput}
                onChange={(event) => {
                  setCustomTopUpInput(formatRupiahInput(parseRupiahInput(event.target.value)));
                  setTopUpSelection("custom");
                  if (topUpError) setTopUpError("");
                }}
                placeholder="Rp 0"
                inputMode="numeric"
              />
            </label>

            <div className="rounded-2xl border border-border bg-secondary/70 p-4 text-sm leading-6 text-muted-foreground">
              Saldo hanya berlaku untuk penggunaan internal di outlet ini. Saldo tidak bisa dipindahkan antar member dan tidak bisa dicairkan.
            </div>

            {topUpError ? (
              <div className="rounded-2xl bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                <div className="flex items-start gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{topUpError}</span>
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl bg-secondary p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold">Nominal top up</span>
                <span className="font-semibold tabular-nums">{formatCurrency(selectedTopUpAmount)}</span>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => setTopupOpen(false)} disabled={topUpLoading}>
                Batal
              </Button>
              <Button onClick={createTopUp} disabled={topUpLoading || selectedTopUpAmount <= 0}>
                <QrCode className="size-4" />
                {topUpLoading ? "Menyiapkan QR..." : "Buat QRIS Demo"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </main>
  );
}

function InfoPill({
  icon: Icon,
  label,
  value
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-background/70 p-3">
      <Icon className="size-4 text-muted-foreground" />
      <p className="mt-2 text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold">{value}</p>
    </div>
  );
}

function BalancePill({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-secondary px-3 py-2">
      <span className="block text-muted-foreground">{label}</span>
      <span className="mt-0.5 block font-semibold tabular-nums">{formatCurrency(value)}</span>
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-background/52 p-5 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function formatLedgerDelta(entry: BalanceLedger) {
  const delta = entry.balanceAfter - entry.balanceBefore;
  if (delta === 0) return formatCurrency(entry.amount);

  const prefix = delta > 0 ? "+" : "-";
  return `${prefix}${formatCurrency(Math.abs(delta))}`;
}

function topUpStatusLabel(status: MemberTopUpTransaction["status"]) {
  if (status === "PENDING") return "Menunggu pembayaran top up";
  if (status === "PAID") return "Top up berhasil";
  if (status === "EXPIRED") return "Kedaluwarsa";
  return "Gagal";
}

function getTopUpPaymentCopy(status: TopUpPaymentState["status"], message?: string) {
  if (status === "confirmed") {
    return {
      icon: CheckCircle2,
      title: message || "Top up berhasil",
      panelClass: "border-success/25 bg-success/10",
      iconClass: "text-success"
    };
  }

  if (status === "expired") {
    return {
      icon: Clock3,
      title: message || "Waktu pembayaran top up habis",
      panelClass: "border-warning/25 bg-warning/10",
      iconClass: "text-amber-600"
    };
  }

  if (status === "error") {
    return {
      icon: CircleAlert,
      title: message || "Top up gagal",
      panelClass: "border-destructive/25 bg-destructive/10",
      iconClass: "text-destructive"
    };
  }

  return {
    icon: QrCode,
    title: message || "Menunggu pembayaran top up",
    panelClass: "border-primary/20 bg-primary/10",
    iconClass: "text-primary"
  };
}

function formatPaymentCountdown(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`;
}

function parseRupiahInput(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

function formatRupiahInput(value: number) {
  return value > 0 ? formatCurrency(value) : "";
}

function formatApiError(data: { error?: string; message?: string; data?: { error?: string; message?: string } }, fallback: string) {
  return data.error ?? data.message ?? data.data?.error ?? data.data?.message ?? fallback;
}

type TopUpCreateResponse = {
  error?: string;
  message?: string;
  topUpTransaction?: MemberTopUpTransaction;
  mockPaymentToken?: string;
  mockPaymentUrl?: string;
  mockPaymentQrDataUrl?: string;
  mockPaymentExpiresAt?: string;
  data?: {
    error?: string;
    message?: string;
    topUpTransaction?: MemberTopUpTransaction;
    mockPaymentToken?: string;
    mockPaymentUrl?: string;
    mockPaymentQrDataUrl?: string;
    mockPaymentExpiresAt?: string;
  };
};

type TopUpStatusResponse = {
  error?: string;
  message?: string;
  status?: MemberTopUpTransaction["status"];
  topUpTransaction?: MemberTopUpTransaction;
  memberBalance?: number;
  data?: {
    error?: string;
    message?: string;
    status?: MemberTopUpTransaction["status"];
    topUpTransaction?: MemberTopUpTransaction;
    memberBalance?: number;
  };
};

type TopUpConfirmResponse = {
  error?: string;
  message?: string;
  topUpTransaction?: MemberTopUpTransaction;
  member?: MemberProfile;
  memberBalance?: number;
  data?: {
    error?: string;
    message?: string;
    topUpTransaction?: MemberTopUpTransaction;
    member?: MemberProfile;
    memberBalance?: number;
  };
};
