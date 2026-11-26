"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Clock3, CreditCard, FileDown, ReceiptText, ShoppingBag, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SegmentedChoice } from "@/components/ui/form";
import { dailyRevenue, hourlyOrders } from "@/data/mock-reports";
import { getPaymentMethodLabel } from "@/lib/payment-method-labels";
import { cn, formatCurrency } from "@/lib/utils";

const rangeOptions = [
  { value: "today", label: "Hari ini" },
  { value: "7d", label: "7 hari" },
  { value: "30d", label: "30 hari" },
  { value: "custom", label: "Custom" }
];

const fallbackPaymentMix = [
  { name: "QR Table", value: 58, color: "hsl(var(--primary))" },
  { name: "POS", value: 32, color: "#A65E12" },
  { name: "Takeaway", value: 10, color: "#64748B" }
];

const statusSummary = [
  { name: "Menunggu", orders: 18, fill: "#A65E12" },
  { name: "Diproses", orders: 24, fill: "hsl(var(--primary))" },
  { name: "Siap", orders: 11, fill: "#2563EB" },
  { name: "Selesai", orders: 86, fill: "#16A34A" }
];

type ReportSummary = {
  canViewProfit?: boolean;
  revenueToday?: number;
  revenueRange?: number;
  totalCost?: number;
  totalCostRange?: number;
  hpp?: number;
  grossProfit?: number;
  operationalExpenses?: number;
  netProfit?: number;
  grossMargin?: number;
  totalOrders?: number;
  orderCount?: number;
  averageTransaction?: number;
  peakHour?: string;
  peakOrders?: number;
  revenueDelta?: number;
  topProducts?: Array<{ productName: string; quantity: number; revenue: number }>;
  paymentMethods?: Array<{ method: string; amount: number; count: number }>;
  sourceMix?: Array<{ source: string; count: number; revenue: number }>;
  statusCounts?: Record<string, number>;
};

type DailyRow = { date: string; omzet: number; transaksi: number };
type TopProductRow = { name: string; qty: number; revenue: number };
type HourlyRow = { hour: string; orders: number; revenue?: number };

export function ReportCharts() {
  const [range, setRange] = useState("7d");
  const [summary, setSummary] = useState(() => buildReportSummary(dailyRevenue, hourlyOrders));
  const [dailyRows, setDailyRows] = useState<DailyRow[]>(dailyRevenue);
  const [topProductRows, setTopProductRows] = useState<TopProductRow[]>([]);
  const [hourlyRows, setHourlyRows] = useState<HourlyRow[]>(hourlyOrders);
  const [paymentRows, setPaymentRows] = useState<Array<{ method: string; amount: number; count: number }>>([]);
  const [statusRows, setStatusRows] = useState(statusSummary);

  useEffect(() => {
    let ignore = false;

    async function refreshReports() {
      try {
        const query = `?range=${encodeURIComponent(range)}`;
        const [summaryRes, dailyRes, topRes, hourlyRes, paymentRes] = await Promise.all([
          fetch(`/api/reports/summary${query}`),
          fetch(`/api/reports/daily-sales${query}`),
          fetch(`/api/reports/top-products${query}`),
          fetch(`/api/reports/hourly-orders${query}`),
          fetch(`/api/reports/payment-methods${query}`)
        ]);

        if (ignore || !summaryRes.ok || !dailyRes.ok || !topRes.ok || !hourlyRes.ok || !paymentRes.ok) return;

        const [summaryData, dailyData, topData, hourlyData, paymentData] = await Promise.all([
          summaryRes.json() as Promise<ReportSummary & { data?: ReportSummary }>,
          dailyRes.json() as Promise<{ rows?: Array<{ date: string; label?: string; revenue: number; orderCount?: number; orders?: number }> }>,
          topRes.json() as Promise<{ rows?: Array<{ name: string; quantity: number; revenue: number }> }>,
          hourlyRes.json() as Promise<{ rows?: HourlyRow[] }>,
          paymentRes.json() as Promise<{ rows?: Array<{ method: string; amount: number; count: number }> }>
        ]);

        const liveSummary = summaryData.data ?? summaryData;
        const nextDailyRows = (dailyData.rows ?? []).map((row) => ({
          date: row.label ?? row.date,
          omzet: row.revenue,
          transaksi: row.orderCount ?? row.orders ?? 0
        }));
        const nextTopRows = (topData.rows ?? []).map((row) => ({
          name: row.name,
          qty: row.quantity,
          revenue: row.revenue
        }));
        const nextHourlyRows = hourlyData.rows ?? [];
        const nextPayments = paymentData.rows ?? liveSummary.paymentMethods ?? [];

        setDailyRows(nextDailyRows.length ? nextDailyRows : dailyRevenue);
        setTopProductRows(nextTopRows);
        setHourlyRows(nextHourlyRows.length ? nextHourlyRows : hourlyOrders);
        setPaymentRows(nextPayments);
        setStatusRows(buildStatusRows(liveSummary.statusCounts));
        setSummary(buildLiveReportSummary(liveSummary, nextDailyRows, nextHourlyRows));
      } catch {
        // Fallback mock data stays visible when API/database is unavailable.
      }
    }

    refreshReports();
    return () => {
      ignore = true;
    };
  }, [range]);

  const liveChannelMix = useMemo(() => buildPaymentMix(paymentRows, summary.sourceMix), [paymentRows, summary.sourceMix]);

  return (
    <section className="min-w-0 space-y-4">
      <Card className="overflow-hidden">
        <CardContent className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-primary">POS Basic insights</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ringkasan performa outlet, order, dan beban operasional kasir.
            </p>
          </div>
          <div className="w-full min-w-0 space-y-2 xl:max-w-[520px]">
            <SegmentedChoice value={range} options={rangeOptions} onChange={setRange} className="w-full justify-start xl:justify-end" />
            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
              <a href={`/api/export/transactions?range=${encodeURIComponent(range)}`} className="min-w-0">
                <Button variant="outline" size="sm" className="w-full">
                  <FileDown className="size-4" />
                  Transaksi CSV
                </Button>
              </a>
              <a href={`/api/export/stock-logs?range=${encodeURIComponent(range)}`} className="min-w-0">
                <Button variant="outline" size="sm" className="w-full">
                  <FileDown className="size-4" />
                  Stock CSV
                </Button>
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {summary.canViewProfit ? (
          <>
            <KpiCard
              icon={<TrendingUp className="size-5" />}
              label="Omzet"
              value={formatCurrency(summary.totalRevenue)}
              delta={`${summary.totalOrders} order`}
              positive
              sparkline={dailyRows.map((item) => item.omzet)}
            />
            <KpiCard
              icon={<ReceiptText className="size-5" />}
              label="HPP"
              value={formatCurrency(summary.totalCost)}
              delta="Modal terjual"
              positive
              sparkline={dailyRows.map((item) => item.omzet)}
            />
            <KpiCard
              icon={<ShoppingBag className="size-5" />}
              label="Laba Kotor"
              value={formatCurrency(summary.grossProfit)}
              delta={`${summary.grossProfit >= 0 ? "Positif" : "Negatif"}`}
              positive={summary.grossProfit >= 0}
              sparkline={dailyRows.map((item) => item.omzet)}
            />
            <KpiCard
              icon={<CreditCard className="size-5" />}
              label="Pengeluaran Operasional"
              value={formatCurrency(summary.operationalExpenses)}
              delta="Expense real"
              positive
              helper="Diambil dari Expense Tracking pada periode laporan."
              sparkline={dailyRows.map(() => summary.operationalExpenses)}
            />
            <KpiCard
              icon={<ReceiptText className="size-5" />}
              label="Laba Bersih"
              value={formatCurrency(summary.netProfit)}
              delta={`${summary.netProfit >= 0 ? "Positif" : "Negatif"}`}
              positive={summary.netProfit >= 0}
              helper="Laba kotor dikurangi pengeluaran operasional."
              sparkline={dailyRows.map((item) => item.omzet)}
            />
            <KpiCard
              icon={<CreditCard className="size-5" />}
              label="Margin Kotor %"
              value={`${summary.grossMargin.toFixed(1)}%`}
              delta="Gross margin"
              positive={summary.grossMargin >= 0}
              sparkline={dailyRows.map((item) => item.transaksi)}
            />
          </>
        ) : (
          <>
            <KpiCard
              icon={<TrendingUp className="size-5" />}
              label="Omzet hari ini"
              value={formatCurrency(summary.todayRevenue)}
              delta={`${summary.revenueDelta >= 0 ? "+" : ""}${summary.revenueDelta.toFixed(1)}%`}
              positive={summary.revenueDelta >= 0}
              sparkline={dailyRows.map((item) => item.omzet)}
            />
            <KpiCard
              icon={<ShoppingBag className="size-5" />}
              label="Total order"
              value={`${summary.totalOrders}`}
              delta="Order paid"
              positive
              sparkline={dailyRows.map((item) => item.transaksi)}
            />
            <KpiCard
              icon={<ReceiptText className="size-5" />}
              label="Rata-rata transaksi"
              value={formatCurrency(summary.averageTransaction)}
              delta="Operasional"
              positive
              sparkline={dailyRows.map((item) => Math.round(item.omzet / Math.max(1, item.transaksi)))}
            />
            <KpiCard
              icon={<Clock3 className="size-5" />}
              label="Peak hour"
              value={`${summary.peakHour}.00`}
              delta={`${summary.peakOrders} order`}
              positive
              sparkline={hourlyRows.map((item) => item.orders)}
            />
          </>
        )}
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]">
        <ChartCard
          title="Revenue trend"
          subtitle="Omzet dan transaksi tujuh hari terakhir."
          action={<span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Live sample</span>}
        >
          <div className="h-[235px] sm:h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyRows} margin={{ left: 0, right: 10, top: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => formatCurrency(Number(value))}
                  width={92}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip content={<ReportTooltip labelMap={{ omzet: "Omzet", transaksi: "Transaksi" }} />} />
                <Area type="monotone" dataKey="omzet" stroke="hsl(var(--primary))" strokeWidth={3} fill="url(#revenueGradient)" />
                <Area type="monotone" dataKey="transaksi" stroke="#A65E12" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Produk terlaris" subtitle="Menu yang paling sering dipesan.">
          {topProductRows.length ? (
            <div className="h-[260px] sm:h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductRows} layout="vertical" margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="4 4" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis type="number" stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={88}
                    stroke="hsl(var(--muted-foreground))"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip content={<ReportTooltip labelMap={{ qty: "Terjual", revenue: "Omzet" }} />} />
                  <Bar dataKey="qty" radius={[0, 12, 12, 0]} fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-dashed border-border p-6 text-center sm:min-h-[280px]">
              <div>
                <p className="text-sm font-semibold">Belum ada produk terlaris</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Data akan muncul setelah ada transaksi selesai.
                </p>
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-3">
        <ChartCard title="Order per jam" subtitle="Jam ramai untuk kasir dan dapur." className="xl:col-span-2">
          <div className="h-[220px] sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyRows} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} width={28} tick={{ fontSize: 11 }} />
                <Tooltip content={<ReportTooltip labelMap={{ orders: "Order" }} />} />
                <Bar dataKey="orders" radius={[12, 12, 0, 0]} fill="#A65E12" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Payment mix" subtitle="Proporsi transaksi berdasarkan metode bayar.">
          <div className="grid gap-4 sm:grid-cols-[150px_1fr] xl:grid-cols-1">
            <div className="h-[170px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={liveChannelMix} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={4}>
                    {liveChannelMix.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ReportTooltip suffix="%" />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2">
              {liveChannelMix.map((item) => (
                <div key={item.name} className="flex items-center justify-between rounded-2xl border border-border bg-background/62 px-3 py-2">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{item.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title="Status order"
        subtitle="Snapshot operasional untuk melihat bottleneck order."
        action={<CreditCard className="size-5 text-muted-foreground" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {statusRows.map((item) => (
            <div key={item.name} className="min-w-0 rounded-2xl border border-border bg-background/62 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">{item.name}</p>
                <span className="size-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{item.orders}</p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, item.orders)}%`, backgroundColor: item.fill }} />
              </div>
            </div>
          ))}
        </div>
      </ChartCard>
    </section>
  );
}

function KpiCard({
  icon,
  label,
  value,
  delta,
  positive,
  helper,
  sparkline
}: {
  icon: ReactNode;
  label: string;
  value: string;
  delta: string;
  positive: boolean;
  helper?: string;
  sparkline: number[];
}) {
  const maxValue = Math.max(1, ...sparkline);

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardContent className="p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">{icon}</span>
          <span
            className={cn(
              "max-w-[68%] break-words rounded-full px-2.5 py-1 text-right text-[11px] font-semibold leading-4",
              positive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
            )}
          >
            {delta}
          </span>
        </div>
        <p className="mt-3 text-sm font-semibold leading-5 text-muted-foreground">{label}</p>
        <p className="mt-1 break-words text-lg font-semibold tracking-normal text-foreground sm:text-xl">{value}</p>
        {helper ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{helper}</p> : null}
        <div className="mt-3 flex h-9 items-end gap-1">
          {sparkline.map((point, index) => (
            <span
              key={`${label}-${index}`}
              className="w-full rounded-t-full bg-primary/25"
              style={{ height: `${Math.max(18, Math.round((point / maxValue) * 100))}%` }}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  subtitle,
  action,
  className,
  children
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("min-w-0 overflow-hidden", className)}>
      <CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {action ? <div className="max-w-full shrink-0">{action}</div> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function ReportTooltip({
  active,
  payload,
  label,
  labelMap,
  suffix = ""
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload?: { name?: string } }>;
  label?: string;
  labelMap?: Record<string, string>;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-2xl border border-border bg-popover px-3 py-2 text-sm shadow-panel">
      {label ? <p className="mb-1 font-semibold">{label}</p> : null}
      {payload.map((entry) => {
        const name = entry.payload?.name ?? labelMap?.[entry.name] ?? entry.name;
        const value = suffix ? `${entry.value}${suffix}` : entry.name === "omzet" || entry.name === "revenue" ? formatCurrency(entry.value) : entry.value;
        return (
          <p key={`${name}-${entry.name}`} className="flex items-center justify-between gap-6 text-muted-foreground">
            <span>{name}</span>
            <span className="font-semibold text-foreground tabular-nums">{value}</span>
          </p>
        );
      })}
    </div>
  );
}

function buildReportSummary(rows: DailyRow[], hours: HourlyRow[]) {
  const totalRevenue = rows.reduce((sum, item) => sum + item.omzet, 0);
  const totalOrders = rows.reduce((sum, item) => sum + item.transaksi, 0);
  const today = rows[rows.length - 1] ?? { omzet: 0, transaksi: 0 };
  const previous = rows[rows.length - 2] ?? today;
  const peak = hours.reduce((current, item) => (item.orders > current.orders ? item : current), hours[0] ?? { hour: "00", orders: 0 });

  return {
    todayRevenue: today.omzet,
    totalRevenue,
    totalOrders,
    averageTransaction: totalOrders ? Math.round(totalRevenue / totalOrders) : 0,
    peakHour: peak.hour,
    peakOrders: peak.orders,
    revenueDelta: previous.omzet ? ((today.omzet - previous.omzet) / previous.omzet) * 100 : 0,
    canViewProfit: false,
    totalCost: 0,
    grossProfit: totalRevenue,
    operationalExpenses: 0,
    netProfit: totalRevenue,
    grossMargin: totalRevenue > 0 ? 100 : 0,
    sourceMix: undefined as ReportSummary["sourceMix"]
  };
}

function buildLiveReportSummary(summary: ReportSummary, rows: DailyRow[], hours: HourlyRow[]) {
  const fallback = buildReportSummary(rows.length ? rows : dailyRevenue, hours.length ? hours : hourlyOrders);

  return {
    ...fallback,
    todayRevenue: summary.revenueToday ?? fallback.todayRevenue,
    totalRevenue: summary.revenueRange ?? fallback.totalRevenue,
    totalOrders: summary.totalOrders ?? summary.orderCount ?? fallback.totalOrders,
    averageTransaction: summary.averageTransaction ?? fallback.averageTransaction,
    peakHour: summary.peakHour ?? fallback.peakHour,
    peakOrders: summary.peakOrders ?? fallback.peakOrders,
    revenueDelta: summary.revenueDelta ?? fallback.revenueDelta,
    canViewProfit: summary.canViewProfit ?? false,
    totalCost: summary.totalCostRange ?? summary.totalCost ?? summary.hpp ?? fallback.totalCost,
    grossProfit: summary.grossProfit ?? fallback.grossProfit,
    operationalExpenses: summary.operationalExpenses ?? fallback.operationalExpenses,
    netProfit: summary.netProfit ?? fallback.netProfit,
    grossMargin: summary.grossMargin ?? fallback.grossMargin,
    sourceMix: summary.sourceMix
  };
}

function buildStatusRows(counts?: Record<string, number>) {
  if (!counts) return statusSummary;

  return [
    { name: "Menunggu", orders: counts.waiting ?? 0, fill: "#A65E12" },
    { name: "Diproses", orders: counts.processing ?? 0, fill: "hsl(var(--primary))" },
    { name: "Siap", orders: counts.ready ?? 0, fill: "#2563EB" },
    { name: "Selesai", orders: counts.completed ?? 0, fill: "#16A34A" }
  ];
}

function buildPaymentMix(
  payments: Array<{ method: string; amount: number; count: number }>,
  sourceMix?: ReportSummary["sourceMix"]
) {
  const colors = ["hsl(var(--primary))", "#A65E12", "#64748B", "#2563EB", "#D97706"];
  const sourceTotal = sourceMix?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  if (!payments.length && sourceMix?.length && sourceTotal > 0) {
    return sourceMix.map((item, index) => ({
      name: item.source,
      value: Math.round((item.count / sourceTotal) * 100),
      color: colors[index % colors.length]
    }));
  }

  const total = payments.reduce((sum, item) => sum + item.amount, 0);
  if (!payments.length || total <= 0) return fallbackPaymentMix;

  return payments.map((item, index) => ({
    name: getPaymentMethodLabel(item.method),
    value: Math.round((item.amount / total) * 100),
    color: colors[index % colors.length]
  }));
}
