import { loadProjectEnv } from "./load-project-env.js";

loadProjectEnv();

import { OrderStatus, PaymentStatus, Prisma, ProductAvailability, TransactionStatus } from "@prisma/client";
import { prisma } from "../../src/lib/prisma";
import { getPaymentMethodLabel } from "../../src/lib/payment-method-labels";

const DEFAULT_TIMEZONE = "Asia/Jakarta";
const DEFAULT_OUTLET_SLUG = "kopi-senja";
const DATA_EMPTY_MESSAGE = "Data outlet/transaksi belum tersedia.";
const DATA_ERROR_MESSAGE = "Data Tokomu belum bisa diambil saat ini. Coba lagi sebentar ya.";
const UNSUPPORTED_COMMAND_MESSAGE = "Command tidak tersedia. Ketik help untuk daftar command.";

export type RangeKey = "today" | "7d" | "30d";
export type RangeReportKind = "report" | "revenue" | "transactions" | "profit" | "top-products";
export type SimpleCommandKind = "help" | "low-stock" | "stock-available";

export type ParsedCommand =
  | { kind: "range"; report: RangeReportKind; rangeKey: RangeKey }
  | { kind: SimpleCommandKind };

type OutletContext = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
};

type Range = {
  key: RangeKey;
  title: string;
  label: string;
  start: Date;
  end: Date;
  timezone: string;
};

type TransactionWithItems = Prisma.TransactionGetPayload<{
  include: { order: { include: { items: true } } };
}>;

type TopProduct = {
  productName: string;
  quantity: number;
  revenue: number;
};

export const TOKOMU_REPORT_MESSAGES = {
  unsupported: UNSUPPORTED_COMMAND_MESSAGE,
  dataError: DATA_ERROR_MESSAGE,
  dataEmpty: DATA_EMPTY_MESSAGE
} as const;

export function parseCommand(args: string[]): ParsedCommand | null {
  const normalizedText = args.join(" ").trim().toLowerCase().replace(/\s+/g, " ");
  const mappedIndonesianCommand = parseIndonesianCommand(normalizedText);
  if (mappedIndonesianCommand) return mappedIndonesianCommand;

  const normalizedArgs = args
    .join(" ")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (normalizedArgs.length === 1) {
    const [kind] = normalizedArgs;
    if (kind === "help" || kind === "low-stock" || kind === "stock-available") {
      return { kind };
    }
    return null;
  }

  if (normalizedArgs.length !== 2) return null;

  const [report, rangeKey] = normalizedArgs;
  if (!isRangeReportKind(report) || !isRangeKey(rangeKey)) return null;
  return { kind: "range", report, rangeKey };
}

function parseIndonesianCommand(value: string): ParsedCommand | null {
  const simpleCommands: Record<string, SimpleCommandKind> = {
    bantuan: "help",
    "stok menipis": "low-stock",
    "stok tersedia": "stock-available"
  };
  const simpleCommand = simpleCommands[value];
  if (simpleCommand) return { kind: simpleCommand };

  const match = value.match(/^(laporan|omzet|transaksi|laba|produk terlaris) (hari ini|7 hari|30 hari)$/);
  if (!match) return null;

  const reportMap: Record<string, RangeReportKind> = {
    laporan: "report",
    omzet: "revenue",
    transaksi: "transactions",
    laba: "profit",
    "produk terlaris": "top-products"
  };
  const rangeMap: Record<string, RangeKey> = {
    "hari ini": "today",
    "7 hari": "7d",
    "30 hari": "30d"
  };

  return { kind: "range", report: reportMap[match[1]], rangeKey: rangeMap[match[2]] };
}

function isRangeReportKind(value: string): value is RangeReportKind {
  return value === "report" || value === "revenue" || value === "transactions" || value === "profit" || value === "top-products";
}

function isRangeKey(value: string): value is RangeKey {
  return value === "today" || value === "7d" || value === "30d";
}

export function buildHelpMessage(): string {
  return [
    "Command Tokomu yang tersedia:",
    "1. laporan hari ini",
    "2. laporan 7 hari",
    "3. laporan 30 hari",
    "4. omzet hari ini",
    "5. omzet 7 hari",
    "6. omzet 30 hari",
    "7. transaksi hari ini",
    "8. transaksi 7 hari",
    "9. transaksi 30 hari",
    "10. laba hari ini",
    "11. laba 7 hari",
    "12. laba 30 hari",
    "13. stok tersedia",
    "14. stok menipis",
    "15. produk terlaris hari ini",
    "16. produk terlaris 7 hari",
    "17. produk terlaris 30 hari"
  ].join("\n");
}

export async function runTokomuReport(command: ParsedCommand): Promise<string> {
  if (command.kind === "help") return buildHelpMessage();

  const outlet = await getDefaultOutlet();
  if (!outlet) return DATA_EMPTY_MESSAGE;

  if (command.kind === "low-stock") return buildLowStockReport(outlet);
  if (command.kind === "stock-available") return buildStockAvailableReport(outlet);

  if (command.kind !== "range") return UNSUPPORTED_COMMAND_MESSAGE;

  const range = getRange(command.rangeKey, outlet.timezone);
  switch (command.report) {
    case "report":
      return buildSummaryReport(outlet, range);
    case "revenue":
      return buildRevenueReport(outlet, range);
    case "transactions":
      return buildTransactionsReport(outlet, range);
    case "profit":
      return buildProfitReport(outlet, range);
    case "top-products":
      return buildTopProductsReport(outlet, range);
  }
}

export async function disconnectTokomuPrisma(): Promise<void> {
  try {
    await prisma.$disconnect();
  } catch {
    // swallow
  }
}

async function getDefaultOutlet(): Promise<OutletContext | null> {
  const preferred = await prisma.outlet.findUnique({
    where: { slug: DEFAULT_OUTLET_SLUG },
    select: { id: true, slug: true, name: true, timezone: true }
  });

  const outlet =
    preferred ??
    (await prisma.outlet.findFirst({
      where: { isOpen: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, slug: true, name: true, timezone: true }
    })) ??
    (await prisma.outlet.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, slug: true, name: true, timezone: true }
    }));

  if (!outlet) return null;
  return { ...outlet, timezone: normalizeTimezone(outlet.timezone) };
}

async function buildSummaryReport(outlet: OutletContext, range: Range) {
  const transactions = await getPaidSuccessTransactions(outlet.id, range);
  const revenue = sumRevenue(transactions);
  const average = transactions.length ? Math.round(revenue / transactions.length) : 0;
  const paymentBreakdown = summarizePaymentMethods(transactions);
  const topProducts = summarizeTopProducts(transactions).slice(0, 3);

  const lines = [
    `Laporan Tokomu — ${range.title}`,
    `Periode: ${range.label}`,
    "",
    `Omzet paid/success: ${formatIdr(revenue)}`,
    `Transaksi sukses: ${transactions.length}`,
    `Rata-rata transaksi: ${formatIdr(average)}`
  ];

  appendPaymentBreakdown(lines, paymentBreakdown);

  lines.push("", "Top 3 produk:");
  if (topProducts.length) {
    topProducts.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.productName} — ${item.quantity} terjual`);
    });
  } else {
    lines.push("Belum ada produk terjual pada periode ini.");
  }

  return lines.join("\n");
}

async function buildRevenueReport(outlet: OutletContext, range: Range) {
  const transactions = await getPaidSuccessTransactions(outlet.id, range);
  const revenue = sumRevenue(transactions);
  const average = transactions.length ? Math.round(revenue / transactions.length) : 0;
  const paymentBreakdown = summarizePaymentMethods(transactions);

  const lines = [
    `Omzet Tokomu — ${range.title}`,
    `Periode: ${range.label}`,
    "",
    `Omzet: ${formatIdr(revenue)}`,
    `Transaksi sukses: ${transactions.length}`,
    `Rata-rata transaksi: ${formatIdr(average)}`
  ];

  appendPaymentBreakdown(lines, paymentBreakdown);
  return lines.join("\n");
}

async function buildTransactionsReport(outlet: OutletContext, range: Range) {
  const transactions = await getPaidSuccessTransactions(outlet.id, range);
  const revenue = sumRevenue(transactions);
  const latestTransactions = transactions.slice(0, 10);

  const lines = [
    `Transaksi Tokomu — ${range.title}`,
    `Periode: ${range.label}`,
    "",
    `Total transaksi sukses: ${transactions.length}`,
    `Total omzet: ${formatIdr(revenue)}`
  ];

  if (!latestTransactions.length) {
    lines.push("", "Belum ada transaksi sukses pada periode ini.");
    return lines.join("\n");
  }

  lines.push("", "10 transaksi terbaru:");
  latestTransactions.forEach((transaction, index) => {
    lines.push(
      `${index + 1}. ${formatLocalDateTime(getTransactionReportDate(transaction), outlet.timezone)} — ${transaction.order.code} — ${getPaymentMethodLabel(
        transaction.method
      )} — ${formatIdr(transaction.amount)}`
    );
  });

  return lines.join("\n");
}

async function buildProfitReport(outlet: OutletContext, range: Range) {
  const transactions = await getPaidSuccessTransactions(outlet.id, range);
  const revenue = sumRevenue(transactions);
  const items = transactions.flatMap((transaction) => transaction.order.items);
  const hasIncompleteCost = items.some((item) => Math.max(0, item.totalCost ?? 0) <= 0 && Math.max(0, item.unitCost ?? 0) <= 0);
  const totalCost = sumOrderItemCost(items);
  const grossProfit = revenue - totalCost;
  const operationalExpenses = await getOperationalExpenses(outlet.id, range);
  const netProfit = grossProfit - operationalExpenses;
  const grossMargin = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;

  const lines = [
    `Laba Bersih Tokomu — ${range.title}`,
    `Periode: ${range.label}`,
    "",
    `Omzet: ${formatIdr(revenue)}`,
    `Transaksi sukses: ${transactions.length}`
  ];

  if (!transactions.length) {
    lines.push(
      "HPP/modal terhitung: Rp0",
      "Estimasi laba kotor: Rp0",
      `Biaya operasional: ${formatIdr(operationalExpenses)}`,
      `Estimasi laba bersih: ${formatIdr(-operationalExpenses)}`,
      "Margin kotor: 0%"
    );
    return lines.join("\n");
  }

  if (!items.length || hasIncompleteCost) {
    lines.push(
      "",
      `Biaya operasional: ${formatIdr(operationalExpenses)}`,
      "Laba bersih belum bisa dihitung akurat karena data HPP/modal produk belum lengkap."
    );
    return lines.join("\n");
  }

  lines.push(
    `HPP/modal terhitung: ${formatIdr(totalCost)}`,
    `Estimasi laba kotor: ${formatIdr(grossProfit)}`,
    `Biaya operasional: ${formatIdr(operationalExpenses)}`,
    `Estimasi laba bersih: ${formatIdr(netProfit)}`,
    `Margin kotor: ${formatPercent(grossMargin)}`,
    `Margin bersih: ${formatPercent(netMargin)}`
  );

  return lines.join("\n");
}

async function getOperationalExpenses(outletId: string, range: Pick<Range, "start" | "end">): Promise<number> {
  try {
    const aggregate = await prisma.expense.aggregate({
      where: {
        outletId,
        deletedAt: null,
        date: { gte: range.start, lt: range.end }
      },
      _sum: { amount: true }
    });
    return aggregate._sum.amount ?? 0;
  } catch {
    return 0;
  }
}

async function buildTopProductsReport(outlet: OutletContext, range: Range) {
  const transactions = await getPaidSuccessTransactions(outlet.id, range);
  const topProducts = summarizeTopProducts(transactions).slice(0, 10);

  const lines = [`Produk Terlaris Tokomu — ${range.title}`, `Periode: ${range.label}`, ""];

  if (!topProducts.length) {
    lines.push("Belum ada produk terjual pada periode ini.");
    return lines.join("\n");
  }

  topProducts.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.productName} — ${item.quantity} terjual — ${formatIdr(item.revenue)}`);
  });

  return lines.join("\n");
}

async function buildLowStockReport(outlet: OutletContext) {
  const products = await prisma.product.findMany({
    where: {
      outletId: outlet.id,
      isActive: true,
      availability: { not: ProductAvailability.HIDDEN }
    },
    select: {
      name: true,
      stock: true,
      lowStockThreshold: true,
      availability: true
    },
    orderBy: [{ stock: "asc" }, { name: "asc" }]
  });
  const lowStock = products.filter((product) => product.stock <= 0 || product.stock <= product.lowStockThreshold).slice(0, 15);

  if (!lowStock.length) return "Tidak ada stok menipis saat ini.";

  const lines = ["Stok Menipis Tokomu", ""];
  lowStock.forEach((product, index) => {
    const status = product.availability === ProductAvailability.SOLD_OUT || product.stock <= 0 ? "habis" : `batas ${product.lowStockThreshold}`;
    lines.push(`${index + 1}. ${product.name} — stok ${product.stock} (${status})`);
  });

  return lines.join("\n");
}

async function buildStockAvailableReport(outlet: OutletContext) {
  const products = await prisma.product.findMany({
    where: {
      outletId: outlet.id,
      isActive: true,
      availability: { not: ProductAvailability.HIDDEN },
      stock: { gt: 0 }
    },
    select: { name: true, stock: true },
    orderBy: [{ stock: "desc" }, { name: "asc" }],
    take: 20
  });

  if (!products.length) return "Data stok belum tersedia atau belum dikelola.";

  const lines = ["Stok Tersedia Tokomu", ""];
  products.forEach((product, index) => {
    lines.push(`${index + 1}. ${product.name} — stok ${product.stock}`);
  });

  return lines.join("\n");
}

async function getPaidSuccessTransactions(outletId: string, range: Range) {
  return prisma.transaction.findMany({
    where: paidSuccessTransactionWhere(outletId, range),
    include: { order: { include: { items: true } } },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }]
  });
}

function paidSuccessTransactionWhere(outletId: string, range: Pick<Range, "start" | "end">): Prisma.TransactionWhereInput {
  return {
    outletId,
    status: TransactionStatus.SUCCESS,
    voidedAt: null,
    order: {
      paymentStatus: PaymentStatus.PAID,
      status: { not: OrderStatus.CANCELLED }
    },
    OR: [
      { paidAt: { gte: range.start, lt: range.end } },
      { paidAt: null, createdAt: { gte: range.start, lt: range.end } }
    ]
  };
}

function appendPaymentBreakdown(lines: string[], paymentBreakdown: Array<{ method: string; amount: number; count: number }>) {
  if (!paymentBreakdown.length) return;
  lines.push("", "Metode pembayaran:");
  paymentBreakdown.forEach((item) => {
    lines.push(`- ${getPaymentMethodLabel(item.method)}: ${formatIdr(item.amount)} (${item.count})`);
  });
}

function sumRevenue(transactions: Array<{ amount: number }>) {
  return transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
}

function sumOrderItemCost(items: Array<{ unitCost?: number | null; totalCost?: number | null; quantity: number }>) {
  return items.reduce((sum, item) => {
    const totalCost = Math.max(0, item.totalCost ?? 0);
    const fallbackCost = Math.max(0, item.unitCost ?? 0) * item.quantity;
    return sum + (totalCost > 0 ? totalCost : fallbackCost);
  }, 0);
}

function summarizePaymentMethods(transactions: Array<{ method: string; amount: number }>) {
  const rows = new Map<string, { method: string; amount: number; count: number }>();
  transactions.forEach((transaction) => {
    const current = rows.get(transaction.method) ?? { method: transaction.method, amount: 0, count: 0 };
    current.amount += transaction.amount;
    current.count += 1;
    rows.set(transaction.method, current);
  });
  return [...rows.values()].sort((first, second) => second.amount - first.amount);
}

function getTransactionReportDate(transaction: { paidAt: Date | null; createdAt: Date }) {
  return transaction.paidAt ?? transaction.createdAt;
}

function summarizeTopProducts(transactions: TransactionWithItems[]): TopProduct[] {
  const rows = new Map<string, TopProduct>();
  transactions.forEach((transaction) => {
    transaction.order.items.forEach((item) => {
      const current = rows.get(item.productName) ?? { productName: item.productName, quantity: 0, revenue: 0 };
      current.quantity += item.quantity;
      current.revenue += item.totalPrice * item.quantity;
      rows.set(item.productName, current);
    });
  });
  return [...rows.values()].sort((first, second) => second.quantity - first.quantity || second.revenue - first.revenue);
}

function getRange(rangeKey: RangeKey, timezone: string): Range {
  const outletTimezone = normalizeTimezone(timezone);
  const now = new Date();
  const todayKey = getLocalDateKey(now, outletTimezone);
  const dayOffset = rangeKey === "today" ? 0 : rangeKey === "7d" ? 6 : 29;
  const startKey = addDaysToDateKey(todayKey, -dayOffset);
  const start = localDateKeyToUtcStart(startKey, outletTimezone);

  return {
    key: rangeKey,
    title: getRangeTitle(rangeKey),
    label: `${formatLocalDateTime(start, outletTimezone)} - ${formatLocalDateTime(now, outletTimezone)}`,
    start,
    end: now,
    timezone: outletTimezone
  };
}

function getRangeTitle(rangeKey: RangeKey) {
  if (rangeKey === "today") return "Hari ini";
  if (rangeKey === "7d") return "7 Hari Terakhir";
  return "30 Hari Terakhir";
}

function getLocalDateKey(date: Date, timezone: string) {
  const parts = getLocalDateTimeParts(date, timezone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function localDateKeyToUtcStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc(year, month, day, 0, 0, 0, timezone);
}

function zonedDateTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, timezone: string) {
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let result = new Date(targetUtcMs);

  for (let index = 0; index < 3; index += 1) {
    const parts = getLocalDateTimeParts(result, timezone);
    const asUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const diff = asUtcMs - targetUtcMs;
    if (diff === 0) break;
    result = new Date(result.getTime() - diff);
  }

  return result;
}

function getLocalDateTimeParts(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

function addDaysToDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function formatLocalDateTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: normalizeTimezone(timezone),
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
    .format(date)
    .replace(",", "");
}

function formatIdr(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  })
    .format(value)
    .replace(/\s/g, "");
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 1
  }).format(value)}%`;
}

function normalizeTimezone(timezone?: string | null) {
  const value = timezone || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return value;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}
