-- CreateEnum
CREATE TYPE "AttendanceType" AS ENUM ('CHECK_IN', 'CHECK_OUT');

-- CreateEnum
CREATE TYPE "AttendanceSource" AS ENUM ('WHATSAPP_OPENCLAW');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('VALID', 'NEED_REVIEW', 'REJECTED');

-- AlterTable
ALTER TABLE "OutletMember" ADD COLUMN     "whatsappPhone" TEXT;

-- CreateTable
CREATE TABLE "AttendanceLog" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "staffId" TEXT,
    "userId" TEXT,
    "type" "AttendanceType" NOT NULL,
    "source" "AttendanceSource" NOT NULL DEFAULT 'WHATSAPP_OPENCLAW',
    "photoPath" TEXT,
    "messageTimestamp" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'VALID',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_idx" ON "AttendanceLog"("outletId");

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_staffId_type_messageTimestamp_idx" ON "AttendanceLog"("outletId", "staffId", "type", "messageTimestamp");

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_userId_messageTimestamp_idx" ON "AttendanceLog"("outletId", "userId", "messageTimestamp");

-- CreateIndex
CREATE INDEX "AttendanceLog_messageTimestamp_idx" ON "AttendanceLog"("messageTimestamp");

-- CreateIndex
CREATE INDEX "AttendanceLog_type_idx" ON "AttendanceLog"("type");

-- CreateIndex
CREATE INDEX "OutletMember_outletId_whatsappPhone_idx" ON "OutletMember"("outletId", "whatsappPhone");

-- AddForeignKey
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "OutletMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
