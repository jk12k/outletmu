CREATE TYPE "ExpenseCategory" AS ENUM (
  'RAW_MATERIAL',
  'SALARY',
  'RENT',
  'UTILITIES',
  'MARKETING',
  'MAINTENANCE',
  'OTHER'
);

ALTER TABLE "Transaction"
ADD COLUMN "receiptToken" TEXT;

CREATE UNIQUE INDEX "Transaction_receiptToken_key"
ON "Transaction"("receiptToken");

CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "attachmentUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Expense_outletId_date_idx"
ON "Expense"("outletId", "date");

CREATE INDEX "Expense_outletId_category_idx"
ON "Expense"("outletId", "category");

CREATE INDEX "Expense_outletId_deletedAt_idx"
ON "Expense"("outletId", "deletedAt");

CREATE INDEX "Expense_createdById_idx"
ON "Expense"("createdById");

ALTER TABLE "Expense"
ADD CONSTRAINT "Expense_outletId_fkey"
FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Expense"
ADD CONSTRAINT "Expense_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
