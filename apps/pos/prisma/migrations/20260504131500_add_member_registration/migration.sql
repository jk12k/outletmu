-- Add optional QR menu customer/member registration.

CREATE TABLE "CustomerMember" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "role" "Role" NOT NULL DEFAULT 'MEMBER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerMember_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Order" ADD COLUMN "customerMemberId" TEXT;

CREATE UNIQUE INDEX "CustomerMember_outletId_phone_key" ON "CustomerMember"("outletId", "phone");
CREATE INDEX "CustomerMember_outletId_email_idx" ON "CustomerMember"("outletId", "email");
CREATE INDEX "CustomerMember_outletId_isActive_idx" ON "CustomerMember"("outletId", "isActive");
CREATE INDEX "Order_customerMemberId_idx" ON "Order"("customerMemberId");

ALTER TABLE "CustomerMember" ADD CONSTRAINT "CustomerMember_outletId_fkey"
    FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Order" ADD CONSTRAINT "Order_customerMemberId_fkey"
    FOREIGN KEY ("customerMemberId") REFERENCES "CustomerMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;
