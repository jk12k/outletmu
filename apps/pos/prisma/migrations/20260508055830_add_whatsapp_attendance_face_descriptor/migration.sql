-- AlterTable
ALTER TABLE "AttendanceLog" ADD COLUMN     "faceDescriptor" JSONB,
ADD COLUMN     "matchedAttendanceId" TEXT,
ADD COLUMN     "whatsappPhone" TEXT;

-- CreateIndex
CREATE INDEX "AttendanceLog_outletId_whatsappPhone_messageTimestamp_idx" ON "AttendanceLog"("outletId", "whatsappPhone", "messageTimestamp");

-- CreateIndex
CREATE INDEX "AttendanceLog_matchedAttendanceId_idx" ON "AttendanceLog"("matchedAttendanceId");
