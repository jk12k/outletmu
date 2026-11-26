-- Add internal member balance and append-only balance mutation ledger.
CREATE TYPE "MemberBalanceLedgerType" AS ENUM ('TOPUP', 'PAYMENT', 'REFUND', 'ADJUSTMENT');

ALTER TABLE "CustomerMember"
ADD COLUMN "balance" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "CustomerMemberBalanceLedger" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "type" "MemberBalanceLedgerType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceBefore" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "referenceId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerMemberBalanceLedger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomerMemberBalanceLedger_memberId_createdAt_idx"
ON "CustomerMemberBalanceLedger"("memberId", "createdAt");

CREATE INDEX "CustomerMemberBalanceLedger_outletId_createdAt_idx"
ON "CustomerMemberBalanceLedger"("outletId", "createdAt");

CREATE INDEX "CustomerMemberBalanceLedger_outletId_type_idx"
ON "CustomerMemberBalanceLedger"("outletId", "type");

CREATE INDEX "CustomerMemberBalanceLedger_referenceId_idx"
ON "CustomerMemberBalanceLedger"("referenceId");

ALTER TABLE "CustomerMemberBalanceLedger"
ADD CONSTRAINT "CustomerMemberBalanceLedger_memberId_fkey"
FOREIGN KEY ("memberId") REFERENCES "CustomerMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerMemberBalanceLedger"
ADD CONSTRAINT "CustomerMemberBalanceLedger_outletId_fkey"
FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
