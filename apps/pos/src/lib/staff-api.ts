import type { OutletMember, User } from "@prisma/client";

export type StaffMember = OutletMember & {
  user: Pick<
    User,
    | "id"
    | "name"
    | "email"
    | "isActive"
    | "isSystemAdmin"
    | "twoFactorEnabled"
    | "twoFactorConfirmedAt"
    | "createdAt"
    | "updatedAt"
  >;
};

export function serializeStaff(member: StaffMember) {
  return {
    id: member.id,
    userId: member.userId,
    name: member.user.name,
    email: member.user.email,
    role: member.role,
    whatsappPhone: member.whatsappPhone,
    faceRegistered: Boolean(member.faceDescriptor),
    faceRegisteredAt: member.faceRegisteredAt?.toISOString() ?? null,
    faceUpdatedAt: member.faceUpdatedAt?.toISOString() ?? null,
    isActive: member.isActive && member.user.isActive,
    twoFactorEnabled: member.user.twoFactorEnabled,
    twoFactorStatus: member.user.twoFactorEnabled ? "Aktif" : "Belum setup",
    twoFactorConfirmedAt: member.user.twoFactorConfirmedAt?.toISOString() ?? null,
    isProtectedSystemAdmin:
      member.user.isSystemAdmin || member.role === "ADMIN" || member.user.email.toLowerCase() === "admin@outletmu.test",
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString()
  };
}
