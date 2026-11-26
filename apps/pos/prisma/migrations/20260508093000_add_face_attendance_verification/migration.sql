-- AlterEnum
ALTER TYPE "AttendanceSource" ADD VALUE 'WEB_FACE';

-- AlterTable
ALTER TABLE "OutletMember" ADD COLUMN     "faceDescriptor" JSONB,
ADD COLUMN     "faceRegisteredAt" TIMESTAMP(3),
ADD COLUMN     "faceUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AttendanceLog" ADD COLUMN     "faceDistance" DOUBLE PRECISION,
ADD COLUMN     "faceFailureReason" TEXT,
ADD COLUMN     "faceVerified" BOOLEAN NOT NULL DEFAULT false;
