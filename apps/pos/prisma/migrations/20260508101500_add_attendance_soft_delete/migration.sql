-- AlterTable
ALTER TABLE "AttendanceLog" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedById" TEXT;

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_deletedAt_idx" ON "AttendanceLog"("outletId", "deletedAt");

-- CreateIndex
CREATE INDEX "AttendanceLog_deletedById_idx" ON "AttendanceLog"("deletedById");
