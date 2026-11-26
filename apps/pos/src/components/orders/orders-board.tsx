"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Clock3, Printer, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollapsibleMotion } from "@/components/ui/collapsible-motion";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatusBadge } from "@/components/orders/status-badge";
import { useToast } from "@/components/ui/toast";
import { mockOutlet } from "@/data/mock-outlet";
import { activeOrderStatuses, getNextStatus, orderStatusLabels } from "@/lib/orders";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { printKitchenReceipt, printReceipt } from "@/lib/receipt";
import { canManageDestructiveActions, destructiveActionAccessMessage } from "@/lib/role-permissions";
import { cn, formatCurrency } from "@/lib/utils";
import { useOrderStore } from "@/stores/order-store";
import type { CartItem, Order, OrderStatus } from "@/types/outletmu";

type OrdersConfirmAction =
  | { type: "advance"; order: Order; next: OrderStatus }
  | { type: "finalize"; order: Order }
  | { type: "cancel"; order: Order };

type ManualPaymentMethod = "cash" | "qris" | "card" | "transfer";
type SessionResponse = {
  user?: { role?: string };
};

export function OrdersBoard() {
  const toast = useToast();
  const [activeStatus, setActiveStatus] = useState<OrderStatus>("waiting");
  const [loading, setLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState<OrdersConfirmAction | null>(null);
  const [finalizePaymentMethod, setFinalizePaymentMethod] = useState<ManualPaymentMethod>("cash");
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const actionLockRef = useRef(false);
  const orders = useOrderStore((state) => state.orders);
  const setOrders = useOrderStore((state) => state.setOrders);
  const resetOrders = useOrderStore((state) => state.resetOrders);

  const refreshOrders = useCallback(async () => {
    try {
      const response = await fetch("/api/orders");
      if (!response.ok) return;
      const data = (await response.json()) as { orders?: Order[] };
      if (data.orders) setOrders(data.orders);
    } catch {
      // Keep local fallback orders if API is temporarily unavailable.
    } finally {
      setLoading(false);
    }
  }, [setOrders]);

  useEffect(() => {
    refreshOrders();
    const interval = window.setInterval(refreshOrders, 7000);
    return () => window.clearInterval(interval);
  }, [refreshOrders]);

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

  const canCancelOrders = canManageDestructiveActions(role);

  const updateOrder = useCallback(
    (updatedOrder: Order) => {
      setOrders(orders.map((current) => (current.id === updatedOrder.id ? updatedOrder : current)));
    },
    [orders, setOrders]
  );

  const advanceOrder = async (order: Order, next: OrderStatus) => {
    if (next === order.status) return;
    const key = `advance:${order.id}`;
    if (pendingActionKey || actionLockRef.current) return;
    actionLockRef.current = true;
    setPendingActionKey(key);

    try {
      const response = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next })
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        details?: unknown;
        order?: Order;
        transactionId?: string;
        receipt?: { autoPrint?: boolean };
      };

      if (!response.ok || !data.order) {
        toast.error("Status order gagal", formatApiError(data, "Order belum berubah. Coba lagi."));
        return;
      }

      updateOrder(data.order);
      setConfirmAction(null);
      toast.success("Status order diperbarui.", `${order.code} menjadi ${orderStatusLabels[next]}.`);
    } catch {
      toast.error("API order tidak tersedia", "Status order belum berubah. Coba lagi.");
    } finally {
      actionLockRef.current = false;
      setPendingActionKey(null);
    }
  };

  const finalizeOrder = async (order: Order, paymentMethod: ManualPaymentMethod) => {
    const key = `finalize:${order.id}`;
    if (pendingActionKey || actionLockRef.current) return;
    actionLockRef.current = true;
    setPendingActionKey(key);

    try {
      const response = await fetch("/api/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "FINALIZE_ORDER",
          orderId: order.id,
          paymentMethod,
          paymentStatus: "paid"
        })
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        details?: unknown;
        order?: Order;
        transactionId?: string;
        receipt?: { autoPrint?: boolean };
      };

      if (!response.ok || !data.order) {
        toast.error("Finalize order gagal", formatApiError(data, "Pembayaran belum dicatat."));
        return;
      }

      updateOrder(data.order);
      setConfirmAction(null);
      toast.success("Pembayaran dicatat.", `${order.code} selesai dan masuk omzet.`);
      if (data.transactionId && data.receipt?.autoPrint) {
        window.open(`/transactions/${data.transactionId}/receipt?print=1`, "_blank", "noopener,noreferrer");
      }
    } catch {
      toast.error("API pembayaran tidak tersedia", "Order belum diselesaikan. Coba lagi.");
    } finally {
      actionLockRef.current = false;
      setPendingActionKey(null);
    }
  };

  const cancelOrder = async (order: Order) => {
    if (!canCancelOrders) {
      toast.error("Order belum dibatalkan", destructiveActionAccessMessage);
      return;
    }

    const key = `cancel:${order.id}`;
    if (pendingActionKey || actionLockRef.current) return;
    actionLockRef.current = true;
    setPendingActionKey(key);

    try {
      const response = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" })
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string; details?: unknown; order?: Order };

      if (!response.ok || !data.order) {
        toast.error("Cancel order gagal", formatApiError(data, "Order belum dibatalkan."));
        return;
      }

      updateOrder(data.order);
      setConfirmAction(null);
      toast.success("Order dibatalkan.", `${order.code} tidak masuk omzet.`);
    } catch {
      toast.error("API order tidak tersedia", "Order belum dibatalkan. Coba lagi.");
    } finally {
      actionLockRef.current = false;
      setPendingActionKey(null);
    }
  };

  const statusCounts = useMemo(
    () =>
      activeOrderStatuses.reduce<Record<OrderStatus, number>>((counts, status) => {
        counts[status] = orders.filter((order) => order.status === status).length;
        return counts;
      }, {} as Record<OrderStatus, number>),
    [orders]
  );

  const activeOrders = useMemo(
    () => orders.filter((order) => order.status === activeStatus),
    [activeStatus, orders]
  );

  const openOrderAction = (action: OrdersConfirmAction) => {
    if (action.type === "cancel" && !canCancelOrders) {
      toast.error("Akses dibatasi", destructiveActionAccessMessage);
      return;
    }

    if (action.type === "finalize") {
      setFinalizePaymentMethod((action.order.paymentMethod as ManualPaymentMethod | undefined) ?? (action.order.source === "qr" ? "qris" : "cash"));
    }
    setConfirmAction(action);
  };

  return (
    <>
      <PageHeader
        eyebrow="Order center"
        title="Orders"
        description="Kelola order QR pelanggan dan transaksi POS manual. Order QR masuk Menunggu setelah QRIS Demo discan."
        action={
          <Button className="h-10 rounded-xl px-3 text-xs sm:h-11 sm:rounded-2xl sm:text-sm" variant="outline" onClick={resetOrders}>
            <RotateCcw className="size-4" />
            Reset demo
          </Button>
        }
      />

      <section className="sticky top-14 z-20 -mx-3 min-w-0 border-y border-border bg-background/88 px-3 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6 sm:py-3 lg:-mx-8 lg:px-8 xl:top-0">
        <div className="no-scrollbar flex min-w-0 max-w-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain scroll-smooth px-0.5 pb-1 pr-3 touch-pan-x sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 sm:pr-0">
          {activeOrderStatuses.map((status) => (
            <button
              key={status}
              className={cn(
                "premium-press flex min-h-11 min-w-fit shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 text-sm font-semibold sm:rounded-2xl sm:px-4",
                activeStatus === status
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card/72 text-muted-foreground hover:-translate-y-0.5 hover:bg-secondary hover:text-foreground"
              )}
              onClick={() => setActiveStatus(status)}
            >
              {orderStatusLabels[status]}
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-xs tabular-nums",
                  activeStatus === status ? "bg-primary-foreground/18 text-primary-foreground" : "bg-secondary text-muted-foreground"
                )}
              >
                {statusCounts[status] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </section>

      {loading && !orders.length ? (
        <section className="mt-3 grid min-w-0 gap-3 sm:mt-4 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center justify-between">
                <div className="skeleton h-5 w-28 rounded-full" />
                <div className="skeleton h-7 w-20 rounded-full" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="skeleton h-14 rounded-2xl" />
                <div className="skeleton h-14 rounded-2xl" />
              </div>
              <div className="mt-4 skeleton h-11 rounded-2xl" />
            </div>
          ))}
        </section>
      ) : activeOrders.length ? (
        <section className="mt-3 grid min-w-0 gap-3 sm:mt-4 md:grid-cols-2 2xl:grid-cols-3">
          {activeOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              pendingActionKey={pendingActionKey}
              canCancelOrders={canCancelOrders}
              onAction={openOrderAction}
              onPrintKitchen={(nextOrder) => {
                if (!printKitchenReceipt(nextOrder)) {
                  toast.error("Print kitchen belum terbuka", "Izinkan pop-up lalu klik Print Kitchen lagi.");
                }
              }}
            />
          ))}
        </section>
      ) : (
        <section className="mt-3 rounded-2xl border border-dashed border-border bg-card/72 p-5 text-center shadow-soft sm:mt-4 sm:rounded-3xl sm:p-8">
          <p className="font-semibold">Tidak ada order {orderStatusLabels[activeStatus].toLowerCase()}</p>
          <p className="mt-1 text-sm text-muted-foreground">Order baru akan muncul otomatis lewat polling ringan.</p>
        </section>
      )}

      <OrdersActionDialog
        action={confirmAction}
        pendingActionKey={pendingActionKey}
        onCancel={() => {
          if (!pendingActionKey) setConfirmAction(null);
        }}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === "advance") {
            advanceOrder(confirmAction.order, confirmAction.next);
            return;
          }
          if (confirmAction.type === "finalize") {
            finalizeOrder(confirmAction.order, finalizePaymentMethod);
            return;
          }
          cancelOrder(confirmAction.order);
        }}
        finalizePaymentMethod={finalizePaymentMethod}
        onFinalizePaymentMethodChange={setFinalizePaymentMethod}
      />
    </>
  );
}

function OrderCard({
  order,
  pendingActionKey,
  canCancelOrders,
  onAction,
  onPrintKitchen
}: {
  order: Order;
  pendingActionKey: string | null;
  canCancelOrders: boolean;
  onAction: (action: OrdersConfirmAction) => void;
  onPrintKitchen: (order: Order) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const nextStatus = getNextStatus(order.status);
  const canAdvance = order.status === "waiting" || order.status === "processing" || (order.status === "ready" && order.paymentStatus === "paid");
  const canFinalize = order.status === "ready" && order.paymentStatus !== "paid";
  const canCancel = canCancelOrders && order.paymentStatus !== "paid" && !["completed", "cancelled"].includes(order.status);
  const canPrint = order.paymentStatus === "paid" || order.status === "completed";
  const firstItems = order.items.slice(0, 2);
  const extraItemCount = Math.max(0, order.items.length - firstItems.length);
  const isPending = pendingActionKey?.endsWith(`:${order.id}`) ?? false;

  return (
    <article className="w-full min-w-0 rounded-2xl border border-border bg-card/82 p-3 shadow-soft sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{order.code}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{order.table?.name ?? order.customerName ?? "Walk-in"}</p>
        </div>
        <span className="shrink-0">
          <StatusBadge status={order.status} />
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge variant={order.source === "qr" ? "default" : "outline"}>
          {order.source === "qr" ? "QR" : "POS"}
        </Badge>
        <Badge variant="secondary">{getChannelLabel(order)}</Badge>
        {order.paymentStatus === "paid" ? <Badge variant="success">Paid</Badge> : <Badge variant="warning">Unpaid</Badge>}
      </div>
      <div className="mt-4 space-y-2">
        {firstItems.map((item) => (
          <div key={item.id} className="rounded-2xl border border-border/70 bg-secondary/58 p-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="min-w-0 flex-1 truncate font-semibold">
                {item.quantity}x {item.productName}
              </span>
              <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
            </div>
          </div>
        ))}
        {extraItemCount ? (
          <p className="rounded-2xl bg-secondary/46 px-3 py-2 text-xs font-semibold text-muted-foreground">
            +{extraItemCount} item lain
          </p>
        ) : null}
      </div>
      {order.notes ? (
        <p className="mt-3 line-clamp-2 rounded-xl bg-secondary/70 p-3 text-xs leading-5 text-muted-foreground">{order.notes}</p>
      ) : null}
      <button
        className="mt-3 flex min-h-10 w-full items-center justify-between rounded-xl border border-border bg-background/58 px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:min-h-11"
        onClick={() => setDetailsOpen((current) => !current)}
      >
        Detail item
        <ChevronDown className={cn("size-4 transition", detailsOpen ? "rotate-180" : "")} />
      </button>
      <CollapsibleMotion open={detailsOpen} duration={0.2} className="mt-2">
        <div className="mt-2 space-y-2 rounded-2xl border border-border bg-background/48 p-2">
          {order.items.map((item) => (
            <div key={item.id} className="rounded-xl bg-card/72 p-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="font-semibold">
                  {item.quantity}x {item.productName}
                </span>
                <span className="tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
              </div>
              {item.modifiers.length ? (
                <p className="mt-1 leading-5 text-muted-foreground">{formatModifiers(item)}</p>
              ) : null}
              {item.note ? <p className="mt-1 leading-5 text-muted-foreground">Catatan: {item.note}</p> : null}
            </div>
          ))}
        </div>
      </CollapsibleMotion>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Clock3 className="size-4" />
          {new Date(order.createdAt).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit"
          })}
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(order.total)}</span>
      </div>
      <div className="mt-4 grid gap-2">
        {canAdvance ? (
          <Button
            className="min-h-11 w-full"
            disabled={isPending}
            onClick={() => onAction({ type: "advance", order, next: nextStatus })}
          >
            {isPending ? "Menyimpan..." : `Ubah ke ${orderStatusLabels[nextStatus]}`}
          </Button>
        ) : null}
        {canFinalize ? (
          <Button
            className="min-h-11 w-full"
            disabled={isPending}
            onClick={() => onAction({ type: "finalize", order })}
          >
            {isPending ? "Menyimpan..." : "Bayar / Selesaikan"}
          </Button>
        ) : null}
        {canCancel ? (
          <Button
            className="min-h-11 w-full"
            variant="outline"
            disabled={isPending}
            onClick={() => onAction({ type: "cancel", order })}
          >
            Batalkan Order
          </Button>
        ) : null}
        {!canAdvance && !canFinalize && !canCancel ? (
          <Button className="min-h-11 w-full" variant="secondary" disabled>
            Sudah selesai
          </Button>
        ) : null}
      </div>
      {canPrint ? (
        order.transactionId ? (
          <Link href={`/transactions/${order.transactionId}/receipt`} className="mt-2 block">
            <Button className="min-h-11 w-full" variant="outline">
              <Printer className="size-4" />
              Cetak Struk
            </Button>
          </Link>
        ) : (
          <Button className="mt-2 min-h-11 w-full" variant="outline" onClick={() => printReceipt(order, mockOutlet)}>
            <Printer className="size-4" />
            Cetak Struk
          </Button>
        )
      ) : null}
      {!canPrint && !["completed", "cancelled"].includes(order.status) ? (
        <Button className="mt-2 min-h-11 w-full" variant="outline" onClick={() => onPrintKitchen(order)}>
          <Printer className="size-4" />
          Print Kitchen
        </Button>
      ) : null}
    </article>
  );
}

function OrdersActionDialog({
  action,
  pendingActionKey,
  onCancel,
  onConfirm,
  finalizePaymentMethod,
  onFinalizePaymentMethodChange
}: {
  action: OrdersConfirmAction | null;
  pendingActionKey: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  finalizePaymentMethod: ManualPaymentMethod;
  onFinalizePaymentMethodChange: (method: ManualPaymentMethod) => void;
}) {
  const order = action?.order;
  const actionKey = action ? `${action.type}:${action.order.id}` : null;
  const isLoading = Boolean(actionKey && pendingActionKey === actionKey);

  if (!action || !order) {
    return null;
  }

  if (action.type === "finalize") {
    return (
      <ConfirmDialog
        open
        title="Selesaikan dan catat pembayaran?"
        description="Order akan berubah menjadi COMPLETED, transaksi dibuat, omzet bertambah, dan stok produk akan berkurang."
        confirmLabel="Ya, Selesaikan & Catat Pembayaran"
        cancelLabel="Batal"
        variant="warning"
        isLoading={isLoading}
        requireCheckbox
        checkboxLabel="Saya sudah cek item, total, dan metode pembayaran."
        onCancel={onCancel}
        onConfirm={onConfirm}
      >
        <OrderActionDetails order={order} showPaymentMethod paymentMethod={finalizePaymentMethod} onPaymentMethodChange={onFinalizePaymentMethodChange} />
      </ConfirmDialog>
    );
  }

  if (action.type === "cancel") {
    return (
      <ConfirmDialog
        open
        title="Batalkan order ini?"
        description="Order akan ditandai CANCELED dan tidak masuk omzet. Tindakan ini sebaiknya hanya dilakukan jika pesanan memang dibatalkan."
        confirmLabel="Batalkan Order"
        cancelLabel="Batal"
        variant="danger"
        isLoading={isLoading}
        requireCheckbox
        checkboxLabel="Saya paham order ini akan dibatalkan."
        requireTypedText
        typedTextExpected="BATAL"
        onCancel={onCancel}
        onConfirm={onConfirm}
      >
        <OrderActionDetails order={order} compact />
      </ConfirmDialog>
    );
  }

  const isCompletingPaidOrder = action.next === "completed";

  return (
    <ConfirmDialog
      open
      title={
        action.next === "processing"
          ? "Mulai proses order?"
          : isCompletingPaidOrder
            ? "Tandai order selesai?"
            : "Tandai order siap?"
      }
      description={
        action.next === "processing"
          ? "Order akan dipindahkan ke status Diproses."
          : isCompletingPaidOrder
            ? "Order sudah dibayar dan akan ditandai selesai secara operasional."
            : "Order akan dipindahkan ke status Siap. Order yang belum dibayar masih perlu difinalisasi kasir."
      }
      confirmLabel={
        action.next === "processing"
          ? "Proses Order"
          : isCompletingPaidOrder
            ? "Tandai Selesai"
            : "Tandai Siap"
      }
      cancelLabel="Batal"
      variant={action.next === "ready" || isCompletingPaidOrder ? "success" : "default"}
      isLoading={isLoading}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <OrderActionDetails order={order} compact />
    </ConfirmDialog>
  );
}

function OrderActionDetails({
  order,
  showPaymentMethod = false,
  compact = false,
  paymentMethod,
  onPaymentMethodChange
}: {
  order: Order;
  showPaymentMethod?: boolean;
  compact?: boolean;
  paymentMethod?: ManualPaymentMethod;
  onPaymentMethodChange?: (method: ManualPaymentMethod) => void;
}) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const selectedPaymentMethod = paymentMethod ?? (order.paymentMethod as ManualPaymentMethod | undefined) ?? (order.source === "qr" ? "qris" : "cash");

  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <InfoPill label="Order" value={order.code} />
        <InfoPill label="Source" value={order.source === "qr" ? "QR Table" : "POS"} />
        <InfoPill label="Customer / Meja" value={order.table?.name ?? order.customerName ?? "Walk-in"} />
        <InfoPill label="Jumlah item" value={`${itemCount} item`} />
        {showPaymentMethod ? <InfoPill label="Metode bayar" value={getPaymentMethodLabel(selectedPaymentMethod)} /> : null}
        <InfoPill label={compact ? "Total estimasi" : "Total"} value={formatCurrency(order.total)} />
      </div>
      {!compact ? (
        <>
          {showPaymentMethod && onPaymentMethodChange ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Pilih metode pembayaran</p>
              <div className="grid grid-cols-4 gap-2">
                {(["cash", "qris", "card", "transfer"] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    className={cn(
                      "min-h-10 rounded-xl border text-xs font-semibold uppercase transition",
                      selectedPaymentMethod === method
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-secondary"
                    )}
                    onClick={() => onPaymentMethodChange(method)}
                  >
                    {method}
                  </button>
                ))}
              </div>
              {selectedPaymentMethod === "qris" ? (
                <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs leading-5 text-muted-foreground">
                  Pastikan pembayaran QRIS manual sudah masuk sebelum mencatat transaksi.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="max-h-44 space-y-2 overflow-y-auto rounded-2xl border border-border bg-card/70 p-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{item.quantity}x {item.productName}</span>
                  {item.modifiers.length ? (
                    <span className="block truncate text-xs text-muted-foreground">{formatModifiers(item)}</span>
                  ) : null}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-background/70 p-3">
            <Row label="Subtotal" value={order.subtotal} />
            <Row label="Service" value={order.serviceCharge} />
            <Row label="Pajak" value={order.tax} />
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(order.total)}</span>
            </div>
          </div>
        </>
      ) : null}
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

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between py-1 text-muted-foreground">
      <span>{label}</span>
      <span className="text-foreground tabular-nums">{formatCurrency(value)}</span>
    </div>
  );
}

function formatModifiers(item: CartItem) {
  return item.modifiers.map((modifier) => modifier.valueName).join(" · ");
}

function formatApiError(data: { message?: string; error?: string; details?: unknown }, fallback: string) {
  const detail = Array.isArray(data.details) && data.details[0] && typeof data.details[0] === "object"
    ? "message" in data.details[0]
      ? String((data.details[0] as { message?: unknown }).message)
      : ""
    : "";

  return detail ? `${data.message ?? data.error ?? fallback}: ${detail}` : data.message ?? data.error ?? fallback;
}

function getChannelLabel(order: Order) {
  if (order.channel === "qr-table" || order.source === "qr") return "QR Table";
  if (order.channel === "takeaway") return "Takeaway";
  if (order.channel === "walk-in") return "Walk-in";
  return "Manual POS";
}
