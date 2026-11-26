"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChefHat, Clock3, Flame, TimerReset } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatusBadge } from "@/components/orders/status-badge";
import { useToast } from "@/components/ui/toast";
import { getNextStatus, orderStatusLabels } from "@/lib/orders";
import { useOrderStore } from "@/stores/order-store";
import type { CartItem, Order } from "@/types/outletmu";

export function KitchenDisplay() {
  const toast = useToast();
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ order: Order; next: Order["status"] } | null>(null);
  const actionLockRef = useRef(false);
  const orders = useOrderStore((state) => state.orders);
  const setOrders = useOrderStore((state) => state.setOrders);
  const kitchenOrders = orders.filter((order) => ["waiting", "processing", "ready"].includes(order.status));

  const refreshOrders = useCallback(() => {
    fetch("/api/orders?status=WAITING,PROCESSING,READY")
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { orders?: Order[] };
        if (data.orders) setOrders(data.orders);
      })
      .catch(() => undefined);
  }, [setOrders]);

  useEffect(() => {
    refreshOrders();
    const interval = window.setInterval(refreshOrders, 7000);
    return () => window.clearInterval(interval);
  }, [refreshOrders]);

  const advanceOrder = async (order: Order, next: Order["status"]) => {
    if (next === order.status || updatingOrderId || actionLockRef.current) return;
    actionLockRef.current = true;
    setUpdatingOrderId(order.id);

    try {
      const response = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next })
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string; details?: unknown; order?: Order };

      if (!response.ok || !data.order) {
        toast.error("Status order gagal", formatApiError(data, "Order belum berubah. Coba lagi."));
        return;
      }

      setOrders(orders.map((current) => (current.id === order.id ? data.order! : current)));
      setConfirmAction(null);
      toast.success(
        next === "processing" ? "Order mulai diproses." : "Order ditandai siap.",
        `${order.code} diperbarui.`
      );
    } catch {
      toast.error("API order tidak tersedia", "Status order belum berubah. Coba lagi.");
    } finally {
      actionLockRef.current = false;
      setUpdatingOrderId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Kitchen display"
        title="Dapur"
        description="Tampilan ringkas untuk mengeksekusi order berdasarkan antrean dan status produksi."
      />

      <section className="grid grid-cols-3 gap-2 md:gap-4">
        <KitchenLane title="Menunggu" icon={TimerReset} count={orders.filter((order) => order.status === "waiting").length} />
        <KitchenLane title="Diproses" icon={Flame} count={orders.filter((order) => order.status === "processing").length} />
        <KitchenLane title="Siap disajikan" icon={ChefHat} count={orders.filter((order) => order.status === "ready").length} />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {!kitchenOrders.length ? (
          <div className="lg:col-span-2 2xl:col-span-3">
            <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/78 p-6 text-center shadow-soft">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ChefHat className="size-7" />
              </span>
              <p className="mt-4 text-base font-semibold">Belum ada order aktif</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
                Order dari POS atau QR akan muncul di sini setelah siap diproses dapur.
              </p>
            </div>
          </div>
        ) : null}
        {kitchenOrders.map((order) => {
          const next = getNextStatus(order.status);
          return (
            <Card key={order.id} className="overflow-hidden shadow-soft">
              <CardHeader className="border-b border-border bg-secondary/55 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl sm:text-2xl">{order.code}</CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground sm:text-base">
                      {order.table?.name ?? order.customerName ?? "Walk-in"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge variant={order.source === "qr" ? "default" : "outline"}>
                        {order.source === "qr" ? "QR Table" : order.channel === "takeaway" ? "Takeaway POS" : "Walk-in POS"}
                      </Badge>
                    </div>
                  </div>
                  <StatusBadge status={order.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 p-4 sm:space-y-4 sm:p-5">
                <div className="space-y-2 sm:space-y-3">
                  {order.items.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-border bg-background/72 p-3 sm:p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-base font-semibold leading-tight sm:text-lg">{item.productName}</p>
                        <span className="rounded-xl bg-primary/10 px-2.5 py-1 text-sm font-semibold text-primary tabular-nums">
                          x{item.quantity}
                        </span>
                      </div>
                      {item.modifiers.length ? (
                        <p className="mt-2 rounded-xl bg-secondary px-3 py-2 text-sm leading-6 text-muted-foreground">{formatModifiers(item)}</p>
                      ) : null}
                      {item.note ? <p className="mt-2 rounded-xl bg-warning/15 px-3 py-2 text-sm font-medium text-amber-800 dark:text-amber-200">Catatan: {item.note}</p> : null}
                    </div>
                  ))}
                </div>
                {order.notes ? (
                  <div className="rounded-2xl bg-warning/15 p-3 text-sm leading-6 text-amber-800 dark:text-amber-200">
                    {order.notes}
                  </div>
                ) : null}
                <div className="flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <Clock3 className="size-4" />
                    Masuk{" "}
                    {new Date(order.createdAt).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit"
                    })}
                  </span>
                </div>
                <Button
                  className="min-h-12 w-full text-sm sm:min-h-14 sm:text-base"
                  disabled={order.status === "ready" || updatingOrderId === order.id}
                  onClick={() => setConfirmAction({ order, next })}
                >
                  {updatingOrderId === order.id
                    ? "Menyimpan..."
                    : order.status === "ready"
                      ? "Menunggu runner"
                      : order.status === "waiting"
                        ? "Proses Order"
                        : `Tandai ${orderStatusLabels[next]}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.next === "processing" ? "Mulai proses order?" : "Tandai order siap?"}
        description={
          confirmAction?.next === "processing"
            ? "Order akan dipindahkan ke status Diproses."
            : "Order akan dipindahkan ke status Siap. Order yang belum dibayar masih perlu difinalisasi kasir."
        }
        confirmLabel={confirmAction?.next === "processing" ? "Proses Order" : "Tandai Siap"}
        cancelLabel="Batal"
        variant={confirmAction?.next === "processing" ? "default" : "success"}
        isLoading={Boolean(confirmAction && updatingOrderId === confirmAction.order.id)}
        onCancel={() => {
          if (!updatingOrderId) setConfirmAction(null);
        }}
        onConfirm={() => {
          if (confirmAction) advanceOrder(confirmAction.order, confirmAction.next);
        }}
      >
        {confirmAction ? <KitchenConfirmDetails order={confirmAction.order} /> : null}
      </ConfirmDialog>
    </>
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

function KitchenConfirmDetails({ order }: { order: Order }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <InfoPill label="Order" value={order.code} />
      <InfoPill label="Source" value={order.source === "qr" ? "QR Table" : order.channel === "takeaway" ? "Takeaway POS" : "Walk-in POS"} />
      <InfoPill label="Meja / Customer" value={order.table?.name ?? order.customerName ?? "Walk-in"} />
      <InfoPill label="Jumlah item" value={`${itemCount} item`} />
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

function KitchenLane({
  title,
  count,
  icon: Icon
}: {
  title: string;
  count: number;
  icon: typeof ChefHat;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card/90 p-3 shadow-soft sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold sm:gap-3 sm:text-base">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary sm:size-10">
            <Icon className="size-4 sm:size-5" />
          </span>
          <span className="leading-tight">{title}</span>
        </span>
        <span className="text-xl font-semibold tabular-nums sm:text-2xl">{count}</span>
      </div>
    </div>
  );
}
