-- CreateTable
CREATE TABLE "MenuSession" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "tableId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MenuSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MenuSession_token_key" ON "MenuSession"("token");

-- CreateIndex
CREATE INDEX "MenuSession_outletId_idx" ON "MenuSession"("outletId");

-- CreateIndex
CREATE INDEX "MenuSession_tableId_idx" ON "MenuSession"("tableId");

-- CreateIndex
CREATE INDEX "MenuSession_expiresAt_idx" ON "MenuSession"("expiresAt");

-- AddForeignKey
ALTER TABLE "MenuSession" ADD CONSTRAINT "MenuSession_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSession" ADD CONSTRAINT "MenuSession_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "OutletTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;
