-- Add mock QR payment scan fields for demo QR orders.
ALTER TABLE "Order"
ADD COLUMN "mockPaymentToken" TEXT,
ADD COLUMN "mockPaymentExpiresAt" TIMESTAMP(3),
ADD COLUMN "mockPaymentScannedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Order_mockPaymentToken_key" ON "Order"("mockPaymentToken");
CREATE INDEX "Order_mockPaymentScannedAt_idx" ON "Order"("mockPaymentScannedAt");
