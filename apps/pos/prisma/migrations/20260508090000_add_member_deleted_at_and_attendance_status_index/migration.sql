-- AlterTable
ALTER TABLE "CustomerMember" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "CustomerMember_outletId_deletedAt_idx" ON "CustomerMember"("outletId", "deletedAt");

-- CreateIndex
CREATE INDEX "AttendanceLog_status_idx" ON "AttendanceLog"("status");
