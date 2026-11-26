-- Store multiple deterministic face templates per staff member so attendance
-- can tolerate normal appearance changes without trusting phone/chat identity.
CREATE TABLE "StaffFaceTemplate" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "label" TEXT,
    "descriptor" JSONB NOT NULL,
    "source" "AttendanceSource" NOT NULL DEFAULT 'WHATSAPP_OPENCLAW',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffFaceTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StaffFaceTemplate_outletId_staffId_isActive_idx" ON "StaffFaceTemplate"("outletId", "staffId", "isActive");
CREATE INDEX "StaffFaceTemplate_staffId_isActive_idx" ON "StaffFaceTemplate"("staffId", "isActive");

ALTER TABLE "StaffFaceTemplate" ADD CONSTRAINT "StaffFaceTemplate_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffFaceTemplate" ADD CONSTRAINT "StaffFaceTemplate_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "OutletMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
