"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Copy, Download, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { formatCurrency } from "@/lib/utils";

export type CustomerReceiptOutlet = {
  slug: string;
  name: string;
  brandName?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  timezone?: string | null;
};

export type CustomerReceiptData = {
  receiptToken: string;
  transactionNumber: string;
  paidAt: string;
  method: string;
  customerName?: string | null;
  tableName?: string | null;
  subtotal: number;
  serviceCharge: number;
  tax: number;
  total: number;
  items: Array<{
    id: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    modifiers: Array<{
      id: string;
      optionName: string;
      valueName: string;
      priceDelta: number;
    }>;
  }>;
};

export function CustomerReceiptDocument({
  outlet,
  receipt
}: {
  outlet: CustomerReceiptOutlet;
  receipt: CustomerReceiptData;
}) {
  const toast = useToast();
  const receiptRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [whatsappError, setWhatsappError] = useState("");
  const customerLabel = receipt.tableName ?? receipt.customerName ?? "Customer";
  const backHref = `/menu/${encodeURIComponent(outlet.slug)}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const saveReceiptImage = async () => {
    const node = receiptRef.current ?? document.querySelector<HTMLElement>(".customer-receipt-print");
    if (!node || savingImage) return;

    setSavingImage(true);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#ffffff"
      });
      const link = document.createElement("a");
      link.download = `struk-${slugifyReceiptFile(receipt.transactionNumber)}.png`;
      link.href = dataUrl;
      link.click();
      toast.success("Struk disimpan sebagai gambar.");
    } catch {
      toast.error("Struk gagal disimpan sebagai gambar. Gunakan tombol Cetak.");
    } finally {
      setSavingImage(false);
    }
  };

  const openWhatsAppLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedPhone = normalizeWhatsAppPhone(whatsappPhone);

    if (!isValidWhatsAppPhone(normalizedPhone)) {
      setWhatsappError("Masukkan nomor WhatsApp Indonesia yang valid.");
      return;
    }

    const receiptUrl = `${window.location.origin}/receipt/${encodeURIComponent(receipt.receiptToken)}`;
    const message = [
      `Halo, ini struk pesanan ${receipt.transactionNumber} dari ${outlet.name}.`,
      `Total: ${formatCurrency(receipt.total)}`,
      `Struk: ${receiptUrl}`,
      "",
      `Terima kasih sudah order di ${outlet.name}. 🙏`
    ].join("\n");

    window.open(`https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    setWhatsappError("");
    setWhatsappOpen(false);
  };

  return (
    <main className="min-h-dvh bg-background px-3 py-4 text-foreground sm:px-5 sm:py-8">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .customer-receipt-print, .customer-receipt-print * { visibility: visible !important; }
          .customer-receipt-print {
            position: fixed;
            inset: 0 auto auto 0;
            width: 80mm;
            margin: 0;
            box-shadow: none !important;
            border: 0 !important;
          }
          .customer-receipt-toolbar { display: none !important; }
        }
      `}</style>

      <div className="mx-auto max-w-md space-y-4">
        <div className="customer-receipt-toolbar flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Link href={backHref}>
            <Button variant="outline" className="w-full sm:w-auto">
              <ArrowLeft className="size-4" />
              Kembali ke menu
            </Button>
          </Link>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <Button variant="outline" onClick={copyLink}>
              <Copy className="size-4" />
              {copied ? "Tersalin" : "Salin link"}
            </Button>
            <Button variant="outline" onClick={saveReceiptImage} disabled={savingImage}>
              <Download className="size-4" />
              {savingImage ? "Menyimpan..." : "Simpan gambar"}
            </Button>
            <Button variant="outline" onClick={() => setWhatsappOpen(true)}>
              <MessageCircle className="size-4" />
              Kirim ke WhatsApp
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              Cetak
            </Button>
          </div>
        </div>

        <section ref={receiptRef} className="customer-receipt-print overflow-hidden rounded-[24px] border border-border bg-white p-5 font-mono text-slate-950 shadow-panel">
          <header className="border-b border-dashed border-slate-300 pb-4 text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="size-6" />
            </div>
            <h1 className="text-base font-bold leading-tight">{outlet.name}</h1>
            <p className="mt-1 text-[11px] leading-4 text-slate-600">{[outlet.address, outlet.city].filter(Boolean).join(", ")}</p>
            <p className="text-[11px] leading-4 text-slate-600">{outlet.whatsapp ?? outlet.phone ?? ""}</p>
          </header>

          <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px]">
            <ReceiptRow label="No" value={receipt.transactionNumber} />
            <ReceiptRow label="Waktu" value={formatReceiptDate(receipt.paidAt, outlet.timezone ?? undefined)} />
            <ReceiptRow label="Customer" value={customerLabel} />
            <ReceiptRow label="Bayar" value={getPaymentMethodLabel(receipt.method)} />
            <ReceiptRow label="Status" value="Lunas" />
          </div>

          <div className="border-b border-dashed border-slate-300 py-2">
            {receipt.items.map((item) => (
              <div key={item.id} className="py-1 text-[11px]">
                <p className="font-semibold leading-4">{item.productName}</p>
                {item.modifiers.length ? (
                  <div className="leading-4 text-slate-500">
                    {item.modifiers.map((modifier) => (
                      <p key={modifier.id}>
                        - {modifier.optionName}: {modifier.valueName}
                        {modifier.priceDelta > 0 ? ` (+${formatCurrency(modifier.priceDelta)})` : ""}
                      </p>
                    ))}
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <span>
                    {item.quantity} x {formatCurrency(item.unitPrice)}
                  </span>
                  <span className="font-semibold">{formatCurrency(item.subtotal)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px]">
            <ReceiptRow label="Subtotal" value={formatCurrency(receipt.subtotal)} />
            <ReceiptRow label="Service" value={formatCurrency(receipt.serviceCharge)} />
            <ReceiptRow label="Pajak" value={formatCurrency(receipt.tax)} />
            <div className="flex justify-between gap-3 pt-1 text-sm font-bold">
              <span>Total</span>
              <span>{formatCurrency(receipt.total)}</span>
            </div>
          </div>

          <footer className="pt-3 text-center text-[11px] leading-4 text-slate-600">
            <p className="font-semibold text-slate-800">Terima kasih sudah berbelanja</p>
            <p>Simpan struk ini sebagai bukti transaksi.</p>
            <p className="mt-2 font-semibold text-slate-800">Powered by Tokomu</p>
          </footer>
        </section>
      </div>

      <Modal
        open={whatsappOpen}
        title="Kirim link struk"
        description="Nomor hanya dipakai di perangkat ini untuk membuka WhatsApp."
        onClose={() => {
          setWhatsappOpen(false);
          setWhatsappError("");
        }}
      >
        <form className="space-y-4 p-4 sm:p-5" onSubmit={openWhatsAppLink}>
          <label className="block space-y-2" htmlFor="receipt-whatsapp-phone">
            <span className="text-sm font-medium">Nomor WhatsApp customer</span>
            <Input
              id="receipt-whatsapp-phone"
              inputMode="tel"
              value={whatsappPhone}
              onChange={(event) => {
                setWhatsappPhone(event.target.value);
                if (whatsappError) setWhatsappError("");
              }}
              placeholder="081234567890"
            />
          </label>
          {whatsappError ? (
            <p className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {whatsappError}
            </p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" onClick={() => setWhatsappOpen(false)}>
              Batal
            </Button>
            <Button type="submit">
              <MessageCircle className="size-4" />
              Buka WhatsApp
            </Button>
          </div>
        </form>
      </Modal>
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

function slugifyReceiptFile(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "digital";
}

function normalizeWhatsAppPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

function isValidWhatsAppPhone(value: string) {
  return /^62\d{6,13}$/.test(value);
}
