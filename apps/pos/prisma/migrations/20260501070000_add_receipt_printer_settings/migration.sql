-- AlterTable
ALTER TABLE "Outlet" ADD COLUMN "receiptPaperSize" TEXT NOT NULL DEFAULT '58mm';
ALTER TABLE "Outlet" ADD COLUMN "receiptAutoPrint" BOOLEAN NOT NULL DEFAULT false;
