-- CreateEnum
CREATE TYPE "TopUpTransactionStatus" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'FAILED');

-- CreateTable
CREATE TABLE "TopUpTransaction" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "TopUpTransactionStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethod" TEXT,
    "providerReference" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TopUpTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TopUpTransaction_providerReference_key" ON "TopUpTransaction"("providerReference");

-- CreateIndex
CREATE INDEX "TopUpTransaction_outletId_memberId_createdAt_idx" ON "TopUpTransaction"("outletId", "memberId", "createdAt");

-- CreateIndex
CREATE INDEX "TopUpTransaction_outletId_status_createdAt_idx" ON "TopUpTransaction"("outletId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TopUpTransaction_memberId_status_idx" ON "TopUpTransaction"("memberId", "status");

-- CreateIndex
CREATE INDEX "TopUpTransaction_expiresAt_idx" ON "TopUpTransaction"("expiresAt");

-- AddForeignKey
ALTER TABLE "TopUpTransaction" ADD CONSTRAINT "TopUpTransaction_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpTransaction" ADD CONSTRAINT "TopUpTransaction_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "CustomerMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
