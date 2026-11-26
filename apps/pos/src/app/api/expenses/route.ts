import { ExpenseCategory, Role, type Expense, type Prisma, type User } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  parsePagination,
  validateJsonBody
} from "@/lib/api-utils";
import { expenseCreateSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import {
  expenseCategories,
  getExpenseCategoryLabel,
  type ExpenseCategoryValue
} from "@/lib/expense-categories";
import { prisma } from "@/lib/prisma";
import { getReportRange } from "@/lib/report-date";
import { DEFAULT_TIMEZONE } from "@/lib/timezones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ExpenseWithCreator = Expense & {
  createdBy: Pick<User, "name" | "email">;
};

export async function GET(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const normalizedParams = new URLSearchParams(searchParams);
  if (searchParams.get("limit") && !searchParams.get("pageSize")) {
    normalizedParams.set("pageSize", searchParams.get("limit") ?? "");
  }

  const category = parseExpenseCategory(searchParams.get("category"));
  if (searchParams.get("category") && !category) {
    return jsonError("Kategori pengeluaran tidak valid.", 400);
  }

  const { page, pageSize, skip } = parsePagination(normalizedParams, {
    defaultPageSize: 30,
    minPageSize: 10,
    maxPageSize: 100
  });

  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: auth.user.outletId },
      select: { timezone: true }
    });
    const timezone = outlet?.timezone ?? DEFAULT_TIMEZONE;
    const range = getExpenseRange(request, timezone);
    if (!range.ok) return range.response;

    const search = (searchParams.get("search") ?? searchParams.get("q") ?? "").trim();
    const categoryMatches = search ? matchingExpenseCategories(search) : [];
    const where: Prisma.ExpenseWhereInput = {
      outletId: auth.user.outletId,
      deletedAt: null,
      date: { gte: range.start, lt: range.end },
      ...(category ? { category } : {}),
      ...(search
        ? {
            OR: [
              { note: { contains: search, mode: "insensitive" } },
              ...(categoryMatches.length ? [{ category: { in: categoryMatches } }] : [])
            ]
          }
        : {})
    };

    const [expenses, totalCount, amountAggregate, categoryRows] = await Promise.all([
      prisma.expense.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip,
        take: pageSize,
        include: { createdBy: { select: { name: true, email: true } } }
      }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({ where, _sum: { amount: true } }),
      prisma.expense.groupBy({
        by: ["category"],
        where,
        _sum: { amount: true },
        _count: { _all: true }
      })
    ]);

    const topCategory = categoryRows.reduce<(typeof categoryRows)[number] | null>((current, row) => {
      if (!current) return row;
      return (row._sum.amount ?? 0) > (current._sum.amount ?? 0) ? row : current;
    }, null);

    return apiSuccess({
      expenses: expenses.map(serializeExpense),
      summary: {
        totalAmount: amountAggregate._sum.amount ?? 0,
        totalCount,
        topCategory: topCategory
          ? {
              category: topCategory.category,
              label: getExpenseCategoryLabel(topCategory.category),
              amount: topCategory._sum.amount ?? 0,
              count: topCategory._count._all
            }
          : null
      },
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize))
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Expense list failed:", error);
    }
    return jsonError("Gagal memuat pengeluaran operasional.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(request, expenseCreateSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;

  try {
    const expense = await prisma.expense.create({
      data: {
        outletId: auth.user.outletId,
        createdById: auth.user.id,
        category: body.category,
        amount: body.amount,
        date: body.date,
        note: body.note ?? null,
        attachmentUrl: body.attachmentUrl ?? null
      },
      include: { createdBy: { select: { name: true, email: true } } }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "EXPENSE_CREATE",
      entityType: "Expense",
      entityId: expense.id,
      metadata: {
        category: expense.category,
        amount: expense.amount,
        date: expense.date.toISOString()
      }
    });

    return apiSuccess({ expense: serializeExpense(expense) }, 201);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menambahkan pengeluaran operasional.", 500);
  }
}

function serializeExpense(expense: ExpenseWithCreator) {
  return {
    id: expense.id,
    outletId: expense.outletId,
    category: expense.category,
    categoryLabel: getExpenseCategoryLabel(expense.category),
    amount: expense.amount,
    date: expense.date.toISOString(),
    note: expense.note ?? "",
    attachmentUrl: expense.attachmentUrl ?? undefined,
    createdById: expense.createdById,
    createdByName: expense.createdBy.name,
    createdByEmail: expense.createdBy.email,
    createdAt: expense.createdAt.toISOString(),
    updatedAt: expense.updatedAt.toISOString()
  };
}

function parseExpenseCategory(value: string | null) {
  if (!value || value === "all") return undefined;
  const normalized = value.trim().replaceAll("-", "_").replaceAll(" ", "_").toUpperCase();
  return Object.values(ExpenseCategory).includes(normalized as ExpenseCategory)
    ? (normalized as ExpenseCategory)
    : undefined;
}

function matchingExpenseCategories(search: string) {
  const normalizedSearch = search.trim().toLowerCase();
  return expenseCategories.filter((category) => {
    return (
      category.toLowerCase().includes(normalizedSearch) ||
      getExpenseCategoryLabel(category).toLowerCase().includes(normalizedSearch)
    );
  }) as ExpenseCategoryValue[];
}

function getExpenseRange(request: Request, timezone: string) {
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? url.searchParams.get("start");
  const to = url.searchParams.get("to") ?? url.searchParams.get("end");

  if ((from || to) && (!from || !to || !isDateKey(from) || !isDateKey(to))) {
    return {
      ok: false as const,
      response: jsonError("Tanggal filter pengeluaran tidak valid.", 400)
    };
  }

  if (from && to) {
    const rangeUrl = new URL(request.url);
    rangeUrl.searchParams.set("range", "custom");
    rangeUrl.searchParams.set("start", from);
    rangeUrl.searchParams.set("end", to);
    return {
      ok: true as const,
      ...getReportRange(new Request(rangeUrl.toString()), timezone)
    };
  }

  return {
    ok: true as const,
    ...getReportRange(request, timezone)
  };
}

function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}
