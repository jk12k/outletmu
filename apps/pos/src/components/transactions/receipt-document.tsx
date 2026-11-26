"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { formatCurrency, cn } from "@/lib/utils";
import type { Order, Transaction } from "@/types/outletmu";

type ReceiptOutlet = {
  name: string;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  timezone?: string | null;
  receiptPaperSize?: string | null;
  receiptAutoPrint?: boolean;
};

export function ReceiptDocument({
  transaction,
  order: kitchenOrder,
  outlet,
  initialPaper = "58",
  autoPrint = false,
  backHref = "/transactions",
  cashierName
}: {
  transaction?: Transaction;
  order?: Order;
  outlet: ReceiptOutlet;
  initialPaper?: "58" | "80";
  autoPrint?: boolean;
  backHref?: string;
  cashierName?: string;
}) {
  const [paper, setPaper] = useState<"58" | "80">(initialPaper);
  const didAutoPrint = useRef(false);
  const order = transaction?.order ?? kitchenOrder;
  const items = order?.items ?? [];
  const customerLabel = order?.table?.name ?? transaction?.customerName ?? order?.customerName ?? "Walk-in / POS";
  const paidAmount = transaction?.paidAmount ?? transaction?.amount ?? 0;
  const changeAmount = transaction?.changeAmount ?? 0;
  const paymentMethod = transaction?.method ?? order?.paymentMethod;
  const receiptNumber = transaction?.transactionNumber ?? transaction?.orderCode ?? order?.code ?? transaction?.id.slice(0, 8) ?? "-";
  const receiptTime = transaction?.paidAt ?? order?.createdAt ?? new Date().toISOString();
  const receiptCashier = transaction?.cashierName ?? cashierName ?? "System";
  const receiptStatus = transaction ? "PAID / SUCCESS" : "ORDER / KITCHEN";
  const subtotal = transaction?.subtotal ?? order?.subtotal ?? 0;
  const serviceCharge = transaction?.serviceCharge ?? order?.serviceCharge ?? 0;
  const tax = transaction?.tax ?? order?.tax ?? 0;
  const total = transaction?.total ?? order?.total ?? transaction?.amount ?? 0;

  useEffect(() => {
    if (!autoPrint || didAutoPrint.current) return;
    didAutoPrint.current = true;
    // TODO: Direct ESC/POS printing can be added later via local print bridge/WebUSB/QZ Tray.
    const timer = window.setTimeout(() => window.print(), 350);
    return () => window.clearTimeout(timer);
  }, [autoPrint]);

  return (
    <main className="space-y-5">
      <style>{`
        @page { size: ${paper}mm auto; margin: 0; }
        @media print {
          body * { visibility: hidden !important; }
          .receipt-print-root, .receipt-print-root * { visibility: visible !important; }
          .receipt-print-root {
            position: fixed;
            inset: 0 auto auto 0;
            margin: 0;
            box-shadow: none !important;
            border: 0 !important;
          }
          .receipt-toolbar { display: none !important; }
          .dashboard-shell, aside, nav { display: none !important; }
        }
      `}</style>

      <div className="receipt-toolbar flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href={backHref}>
          <Button variant="outline">
            <ArrowLeft className="size-4" />
            Kembali
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-xs leading-5 text-muted-foreground sm:w-auto">
            Untuk printer thermal, pilih printer struk dari dialog print browser.
          </p>
          <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-card p-1">
            {(["58", "80"] as const).map((value) => (
              <button
                key={value}
                className={cn(
                  "min-h-9 rounded-xl px-3 text-sm font-semibold transition",
                  paper === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
                onClick={() => setPaper(value)}
              >
                {value}mm
              </button>
            ))}
          </div>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" />
            Cetak struk
          </Button>
        </div>
      </div>

      <section className="mx-auto rounded-[24px] border border-border bg-white p-4 font-mono text-slate-950 shadow-panel receipt-print-root" style={{ width: `${paper}mm` }}>
        <header className="border-b border-dashed border-slate-300 pb-3 text-center">
          <h1 className="text-base font-bold leading-tight">{outlet.name}</h1>
          <p className="mt-1 text-[11px] leading-4 text-slate-600">{[outlet.address, outlet.city].filter(Boolean).join(", ")}</p>
          <p className="text-[11px] leading-4 text-slate-600">{outlet.whatsapp ?? outlet.phone ?? ""}</p>
        </header>

        <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px]">
          <ReceiptRow label="No" value={receiptNumber} />
          <ReceiptRow label="Waktu" value={formatReceiptDate(receiptTime, outlet.timezone ?? undefined)} />
          <ReceiptRow label="Kasir" value={receiptCashier} />
          <ReceiptRow label="Customer" value={customerLabel} />
          <ReceiptRow label="Bayar" value={paymentMethod ? getPaymentMethodLabel(paymentMethod) : "Belum dibayar"} />
          <ReceiptRow label="Status" value={receiptStatus} />
        </div>

        <div className="border-b border-dashed border-slate-300 py-2">
          {items.map((item) => (
            <div key={item.id} className="py-1 text-[11px]">
              <p className="font-semibold leading-4">{item.productName}</p>
              {item.modifiers.length ? (
                <div className="leading-4 text-slate-500">
                  {item.modifiers.map((modifier) => (
                    <p key={`${item.id}-${modifier.optionId}-${modifier.valueId}`}>
                      - {modifier.optionName}: {modifier.valueName}
                      {modifier.priceDelta > 0 ? ` (+${formatCurrency(modifier.priceDelta)})` : ""}
                    </p>
                  ))}
                </div>
              ) : null}
              {item.note ? <p className="leading-4 text-slate-500">Catatan: {item.note}</p> : null}
              <div className="flex justify-between gap-3">
                <span>{item.quantity} x {formatCurrency(item.totalPrice)}</span>
                <span className="font-semibold">{formatCurrency(item.quantity * item.totalPrice)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px]">
          <ReceiptRow label="Subtotal" value={formatCurrency(subtotal)} />
          <ReceiptRow label="Service" value={formatCurrency(serviceCharge)} />
          <ReceiptRow label="Pajak" value={formatCurrency(tax)} />
          <ReceiptRow label="Diskon" value={formatCurrency(0)} />
          <div className="flex justify-between gap-3 pt-1 text-sm font-bold">
            <span>Total</span>
            <span>{formatCurrency(total)}</span>
          </div>
          {transaction?.method === "cash" ? (
            <>
              <ReceiptRow label="Uang dibayar" value={formatCurrency(paidAmount)} />
              <ReceiptRow label="Kembalian" value={formatCurrency(changeAmount)} />
            </>
          ) : null}
        </div>

        <footer className="pt-3 text-center text-[11px] leading-4 text-slate-600">
          <p className="font-semibold text-slate-800">Terima kasih</p>
          <p>Simpan struk ini sebagai bukti transaksi.</p>
          <p className="mt-2 font-semibold text-slate-800">Powered by Tokomu</p>
        </footer>
      </section>
    </main>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function formatReceiptDate(value: string, timezone?: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(new Date(value));
}
