-- CreateEnum
CREATE TYPE "AttendanceVerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AttendanceLateStatus" AS ENUM ('NOT_APPLICABLE', 'ON_TIME', 'LATE');

-- AlterTable
ALTER TABLE "Outlet" ADD COLUMN     "attendanceClockInTime" TEXT NOT NULL DEFAULT '08:00',
ADD COLUMN     "attendanceClockOutTime" TEXT NOT NULL DEFAULT '17:00',
ADD COLUMN     "attendanceLateToleranceMinutes" INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE "AttendanceLog" ADD COLUMN     "lateStatus" "AttendanceLateStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "scheduledClockInMinutes" INTEGER,
ADD COLUMN     "scheduledClockOutMinutes" INTEGER,
ADD COLUMN     "verificationStatus" "AttendanceVerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_verificationStatus_idx" ON "AttendanceLog"("outletId", "verificationStatus");

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_lateStatus_idx" ON "AttendanceLog"("outletId", "lateStatus");
