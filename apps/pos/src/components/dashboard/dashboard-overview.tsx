"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, ChefHat, PackageCheck, ReceiptText, WalletCards } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/orders/status-badge";
import { mockProducts } from "@/data/mock-products";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { useOrderStore } from "@/stores/order-store";
import type { Order } from "@/types/outletmu";

type DashboardSummary = {
  revenueToday: number;
  orderToday: number;
  pendingOrders: number;
  lowStockCount: number;
  averageTransaction: number;
  topProduct: { productName: string; quantity: number; revenue: number } | null;
  topProducts?: Array<{ productName: string; quantity: number; revenue: number }>;
  recentOrders: Order[];
  recentTransactions: Array<{
    id: string;
    orderCode: string;
    customerName?: string;
    amount: number;
    method: string;
    paidAt: string;
  }>;
  lowStockItems?: Array<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    lowStockThreshold: number;
    status: "habis" | "menipis";
  }>;
};

export function DashboardOverview() {
  const orders = useOrderStore((state) => state.orders);
  const setOrders = useOrderStore((state) => state.setOrders);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const refreshDashboard = useCallback(async () => {
    try {
      const [summaryResponse, ordersResponse] = await Promise.all([
        fetch("/api/dashboard/summary"),
        fetch("/api/orders")
      ]);

      if (summaryResponse.ok) {
        const data = (await summaryResponse.json()) as Partial<DashboardSummary> & { data?: DashboardSummary };
        setSummary(data.data ?? (data as DashboardSummary));
      }

      if (ordersResponse.ok) {
        const data = (await ordersResponse.json()) as { orders?: Order[] };
        if (data.orders) setOrders(data.orders);
      }
    } catch {
      // Keep persisted demo state when the database is unavailable.
    }
  }, [setOrders]);

  useEffect(() => {
    refreshDashboard();
    const interval = window.setInterval(refreshDashboard, 30000);
    return () => window.clearInterval(interval);
  }, [refreshDashboard]);

  const revenue = orders
    .filter((order) => order.paymentStatus === "paid" || order.status === "completed")
    .reduce((sum, order) => sum + order.total, 0);
  const waitingOrders = orders.filter((order) => order.status === "waiting").length;
  const completedOrders = orders.filter((order) => order.status === "completed").length;
  const lowStock = mockProducts.filter((product) => product.stock <= product.lowStockThreshold).length;
  const displayRevenue = summary?.revenueToday ?? revenue;
  const displayWaitingOrders = summary?.pendingOrders ?? waitingOrders;
  const displayCompletedOrders = summary?.recentTransactions.length ?? completedOrders;
  const displayLowStock = summary?.lowStockCount ?? lowStock;
  const recentOrders = summary?.recentOrders.length ? summary.recentOrders : orders.slice(0, 5);
  const liveTopProducts = useMemo(() => {
    const rows =
      summary?.topProducts?.length
        ? summary.topProducts
        : summary?.topProduct
          ? [summary.topProduct]
          : [];

    return rows.map((product) => ({
      name: product.productName,
      qty: product.quantity,
      revenue: product.revenue
    }));
  }, [summary]);
  const topProductMaxQty = Math.max(1, ...liveTopProducts.map((product) => product.qty));

  return (
    <>
      <PageHeader
        eyebrow="POS Basic"
        title="Dashboard Outletmu"
        description="Pantau operasional outlet, order meja QR, kasir manual, dapur, stok, dan laporan dalam satu workspace."
        action={
          <Link
            href="/kasir"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:w-auto"
          >
            Buka POS
            <ArrowUpRight className="size-4" />
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Omzet hari ini"
          value={formatCurrency(displayRevenue)}
          helper="Dari transaksi sukses hari ini"
          icon={WalletCards}
          tone="success"
        />
        <StatCard
          label="Order masuk"
          value={formatNumber(displayWaitingOrders)}
          helper="Menunggu atau sedang diproses"
          icon={ReceiptText}
          tone="warning"
        />
        <StatCard
          label="Transaksi selesai"
          value={formatNumber(displayCompletedOrders)}
          helper="Transaksi sukses terbaru"
          icon={PackageCheck}
        />
        <StatCard
          label="Stok menipis"
          value={formatNumber(displayLowStock)}
          helper="Butuh restock atau adjustment"
          icon={AlertTriangle}
          tone="accent"
        />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Order terbaru</CardTitle>
              <p className="text-sm text-muted-foreground">Sinkron dari QR order dan POS manual.</p>
            </div>
            <ChefHat className="size-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{order.code}</p>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {order.table?.name ?? order.customerName ?? "Walk-in"} · {order.items.length} item
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(order.total)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Produk terlaris</CardTitle>
              <p className="text-sm text-muted-foreground">Ringkasan performa menu hari ini.</p>
            </CardHeader>
            <CardContent>
              {liveTopProducts.length ? (
                <div className="space-y-4">
                  {liveTopProducts.map((product, index) => (
                    <div key={product.name}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-semibold">
                          {index + 1}. {product.name}
                        </span>
                        <span className="text-muted-foreground tabular-nums">{product.qty} terjual</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.max(18, (product.qty / topProductMaxQty) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border p-4 text-center">
                  <p className="text-sm font-semibold">Belum ada produk terlaris</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Produk terlaris akan muncul setelah ada transaksi selesai.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Low stock alert</CardTitle>
              <p className="text-sm text-muted-foreground">Produk habis atau mendekati batas minimum.</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {(summary?.lowStockItems ?? mockProducts
                  .filter((product) => product.stock <= product.lowStockThreshold)
                  .slice(0, 5)
                  .map((product) => ({
                    id: product.id,
                    name: product.name,
                    sku: product.sku,
                    stock: product.stock,
                    lowStockThreshold: product.lowStockThreshold,
                    status: product.stock <= 0 ? "habis" as const : "menipis" as const
                  }))).map((product) => (
                  <div key={product.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{product.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{product.sku}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {product.status === "habis" ? "Habis" : `${product.stock}/${product.lowStockThreshold}`}
                    </span>
                  </div>
                ))}
                {displayLowStock === 0 ? (
                  <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    Semua stok aman.
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </>
  );
}
