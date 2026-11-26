import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { formatCurrency } from "@/lib/utils";
import type { Order, Outlet } from "@/types/outletmu";

type ReceiptWidth = "58mm" | "80mm";

export function printReceipt(order: Order, outlet: Pick<Outlet, "name" | "address" | "phone" | "taxPercent" | "serviceChargePercent">, width: ReceiptWidth = "80mm") {
  return openPrintWindow(buildReceiptHtml(order, outlet, width));
}

export function printKitchenReceipt(
  order: Pick<Order, "id">
) {
  return openReceiptRoute(`/orders/${encodeURIComponent(order.id)}/receipt?print=1`);
}

function buildReceiptHtml(
  order: Order,
  outlet: Pick<Outlet, "name" | "address" | "phone" | "taxPercent" | "serviceChargePercent">,
  width: ReceiptWidth
) {
  const customer = order.table?.name ?? order.customerName ?? getChannelLabel(order);
  const paidBy = order.paymentMethod ? getPaymentMethodLabel(order.paymentMethod) : order.paymentStatus.toUpperCase();
  const createdAt = new Date(order.createdAt).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  });

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Struk ${escapeHtml(order.code)}</title>
  <style>
    @page {
      size: ${width} auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      background: #f8f8f8;
      color: #111;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      font-size: 11px;
      line-height: 1.35;
    }
    .receipt {
      width: ${width};
      min-height: 100vh;
      margin: 0 auto;
      background: #fff;
      padding: 12px 10px;
    }
    .center {
      text-align: center;
    }
    .brand {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .muted {
      color: #444;
    }
    .divider {
      border-top: 1px dashed #111;
      margin: 10px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .item {
      margin: 8px 0;
    }
    .item-title {
      font-weight: 700;
    }
    .total {
      font-size: 13px;
      font-weight: 800;
    }
    @media print {
      body {
        background: #fff;
      }
      .receipt {
        margin: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <main class="receipt">
    <section class="center">
      <div class="brand">${escapeHtml(outlet.name)}</div>
      <div class="muted">${escapeHtml(outlet.address)}</div>
      <div class="muted">${escapeHtml(outlet.phone)}</div>
    </section>

    <div class="divider"></div>

    <section>
      <div class="row"><span>Kode</span><strong>${escapeHtml(order.code)}</strong></div>
      <div class="row"><span>Waktu</span><span>${escapeHtml(createdAt)}</span></div>
      <div class="row"><span>Customer/Meja</span><span>${escapeHtml(customer)}</span></div>
      <div class="row"><span>Channel</span><span>${escapeHtml(getChannelLabel(order))}</span></div>
      <div class="row"><span>Pembayaran</span><span>${escapeHtml(paidBy)}</span></div>
    </section>

    <div class="divider"></div>

    <section>
      ${order.items.map((item) => `
        <div class="item">
          <div class="row item-title">
            <span>${item.quantity}x ${escapeHtml(item.productName)}</span>
            <span>${escapeHtml(formatCurrency(item.totalPrice * item.quantity))}</span>
          </div>
          ${item.modifiers.length ? `<div class="muted">${item.modifiers.map((modifier) => `<div>- ${escapeHtml(modifier.optionName)}: ${escapeHtml(modifier.valueName)}${modifier.priceDelta > 0 ? ` (+${escapeHtml(formatCurrency(modifier.priceDelta))})` : ""}</div>`).join("")}</div>` : ""}
          ${item.note ? `<div class="muted">Catatan: ${escapeHtml(item.note)}</div>` : ""}
        </div>
      `).join("")}
    </section>

    <div class="divider"></div>

    <section>
      <div class="row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(order.subtotal))}</span></div>
      <div class="row"><span>Service ${outlet.serviceChargePercent}%</span><span>${escapeHtml(formatCurrency(order.serviceCharge))}</span></div>
      <div class="row"><span>Pajak ${outlet.taxPercent}%</span><span>${escapeHtml(formatCurrency(order.tax))}</span></div>
      <div class="row total"><span>Total</span><span>${escapeHtml(formatCurrency(order.total))}</span></div>
    </section>

    ${order.notes ? `<div class="divider"></div><section><strong>Catatan</strong><div class="muted">${escapeHtml(order.notes)}</div></section>` : ""}

    <div class="divider"></div>
    <section class="center muted">
      Terima kasih.
      <br />
      Powered by Tokomu
    </section>
  </main>
</body>
</html>`;
}

function getChannelLabel(order: Order) {
  if (order.channel === "qr-table" || order.source === "qr") return "QR Table";
  if (order.channel === "takeaway") return "Takeaway";
  if (order.channel === "walk-in") return "Walk-in";
  return "Manual POS";
}

function openPrintWindow(html: string) {
  if (typeof window === "undefined") return false;

  const receiptWindow = window.open("", "_blank", "width=420,height=720");
  if (!receiptWindow) return false;

  receiptWindow.document.open();
  receiptWindow.document.write(html);
  receiptWindow.document.close();
  receiptWindow.focus();
  // TODO: Direct ESC/POS printing can be added later via local print bridge/WebUSB/QZ Tray.
  receiptWindow.setTimeout(() => {
    receiptWindow.print();
  }, 250);
  return true;
}

function openReceiptRoute(path: string) {
  if (typeof window === "undefined") return false;

  const receiptWindow = window.open(path, "_blank", "width=420,height=720");
  if (!receiptWindow) return false;

  receiptWindow.opener = null;
  return true;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
