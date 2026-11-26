-- Add email OTP verification for optional QR menu member registration.

ALTER TABLE "CustomerMember" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "CustomerMember" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

DROP INDEX IF EXISTS "CustomerMember_outletId_email_idx";
CREATE UNIQUE INDEX "CustomerMember_outletId_email_key" ON "CustomerMember"("outletId", "email");

CREATE TABLE "CustomerEmailOtp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'MEMBER_REGISTER',
    "outletId" TEXT NOT NULL,
    "menuSessionId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerEmailOtp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomerEmailOtp_email_idx" ON "CustomerEmailOtp"("email");
CREATE INDEX "CustomerEmailOtp_outletId_idx" ON "CustomerEmailOtp"("outletId");
CREATE INDEX "CustomerEmailOtp_expiresAt_idx" ON "CustomerEmailOtp"("expiresAt");
