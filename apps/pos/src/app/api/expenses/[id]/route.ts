import { Role, type Expense, type Prisma, type User } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { expensePatchSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { getExpenseCategoryLabel } from "@/lib/expense-categories";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type ExpenseWithCreator = Expense & {
  createdBy: Pick<User, "name" | "email">;
};

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsed = await validateJsonBody(request, expensePatchSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;

  try {
    const existing = await prisma.expense.findFirst({
      where: { id, outletId: auth.user.outletId, deletedAt: null }
    });

    if (!existing) return jsonError("Pengeluaran operasional tidak ditemukan.", 404);

    const data: Prisma.ExpenseUpdateInput = {
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.amount !== undefined ? { amount: body.amount } : {}),
      ...(body.date !== undefined ? { date: body.date } : {}),
      ...(body.note !== undefined ? { note: body.note } : {}),
      ...(body.attachmentUrl !== undefined ? { attachmentUrl: body.attachmentUrl ?? null } : {})
    };

    const expense = await prisma.expense.update({
      where: { id: existing.id },
      data,
      include: { createdBy: { select: { name: true, email: true } } }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "EXPENSE_UPDATE",
      entityType: "Expense",
      entityId: expense.id,
      metadata: {
        category: expense.category,
        amount: expense.amount,
        date: expense.date.toISOString()
      }
    });

    return apiSuccess({ expense: serializeExpense(expense) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menyimpan pengeluaran operasional.", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const existing = await prisma.expense.findFirst({
      where: { id, outletId: auth.user.outletId, deletedAt: null }
    });

    if (!existing) return jsonError("Pengeluaran operasional tidak ditemukan.", 404);

    const expense = await prisma.expense.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
      include: { createdBy: { select: { name: true, email: true } } }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "EXPENSE_DELETE",
      entityType: "Expense",
      entityId: expense.id,
      metadata: {
        category: expense.category,
        amount: expense.amount,
        date: expense.date.toISOString()
      }
    });

    return apiSuccess({ expense: serializeExpense(expense) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menghapus pengeluaran operasional.", 500);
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
