import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  stringValue,
  validateJsonBody
} from "@/lib/api-utils";
import { staffPatchSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { normalizeWhatsappPhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireRecentReauth } from "@/lib/reauth-token";
import { serializeStaff } from "@/lib/staff-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const protectedSystemAdminMessage = "Admin sistem tidak bisa dihapus atau diubah rolenya.";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("staff-update", auth.user.id, getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;
  const parsed = await validateJsonBody(request, staffPatchSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;

  try {
    const existing = await prisma.outletMember.findFirst({
      where: { id, outletId: auth.user.outletId },
      include: {
        user: {
          select: {
            email: true,
            isSystemAdmin: true
          }
        }
      }
    });

    if (!existing) return jsonError("Staff tidak ditemukan.", 404);

    if (isProtectedSystemAdmin(existing)) {
      return jsonError(protectedSystemAdminMessage, 403);
    }

    if (auth.user.role !== Role.ADMIN && body.role === Role.ADMIN) {
      return jsonError("Hanya ADMIN yang boleh membuat Admin Sistem.", 403);
    }

    if (auth.user.role === Role.MANAGER && (existing.role === Role.OWNER || body.role === Role.OWNER || body.role === Role.ADMIN)) {
      return jsonError("Manager tidak boleh mengubah OWNER atau ADMIN.", 403);
    }

    const password = stringValue(body.password);
    const role = body.role ?? existing.role;
    const nextActive = typeof body.isActive === "boolean" ? body.isActive : existing.isActive;
    const deactivatingOwner = existing.isActive && existing.role === Role.OWNER && (role !== Role.OWNER || nextActive === false);
    const losingManagementAccess =
      existing.isActive && isManagementRole(existing.role) && (!isManagementRole(role) || nextActive === false);

    if (deactivatingOwner) {
      const activeOwnerCount = await prisma.outletMember.count({
        where: { outletId: auth.user.outletId, role: Role.OWNER, isActive: true }
      });
      if (activeOwnerCount <= 1) {
        return jsonError("Outlet harus punya minimal satu OWNER aktif.", 409);
      }
    }

    if (losingManagementAccess) {
      const activeManagerCount = await countActiveManagementMembers(auth.user.outletId, existing.id);
      if (activeManagerCount < 1) {
        return jsonError("Outlet harus punya minimal satu OWNER/MANAGER aktif.", 409);
      }
    }

    const nextWhatsappPhone = body.whatsappPhone !== undefined ? body.whatsappPhone : existing.whatsappPhone;
    if (nextActive && nextWhatsappPhone) {
      const duplicatePhone = await findActiveWhatsappPhoneConflict({
        outletId: auth.user.outletId,
        phone: nextWhatsappPhone,
        excludeMemberId: existing.id
      });
      if (duplicatePhone) {
        return jsonError("Nomor WhatsApp sudah dipakai staff aktif lain.", 409);
      }
    }

    const member = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.email !== undefined ? { email: body.email } : {}),
          ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
          ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
          role
        }
      });

      return tx.outletMember.update({
        where: { id: existing.id },
        data: {
          role,
          ...(body.whatsappPhone !== undefined ? { whatsappPhone: body.whatsappPhone } : {}),
          ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {})
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              isActive: true,
              isSystemAdmin: true,
              twoFactorEnabled: true,
              twoFactorConfirmedAt: true,
              createdAt: true,
              updatedAt: true
            }
          }
        }
      });
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "STAFF_UPDATE",
      entityType: "OutletMember",
      entityId: existing.id,
      metadata: {
        targetUserId: existing.userId,
        previousRole: existing.role,
        nextRole: member.role,
        roleChanged: existing.role !== member.role,
        activeChanged: existing.isActive !== member.isActive,
        whatsappPhoneChanged: existing.whatsappPhone !== member.whatsappPhone,
        passwordReset: Boolean(password)
      }
    });

    return apiSuccess({ staff: serializeStaff(member) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menyimpan staff.", 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("staff-delete", auth.user.id, getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { id } = await context.params;

  try {
    const existing = await prisma.outletMember.findFirst({
      where: { id, outletId: auth.user.outletId },
      include: {
        user: {
          select: {
            email: true,
            isSystemAdmin: true
          }
        }
      }
    });

    if (!existing) return jsonError("Staff tidak ditemukan.", 404);

    if (isProtectedSystemAdmin(existing)) {
      return jsonError(protectedSystemAdminMessage, 403);
    }

    const reauth = requireRecentReauth(request, auth.user);
    if (!reauth.ok) return reauth.response;

    if (auth.user.role === Role.MANAGER && existing.role === Role.OWNER) {
      return jsonError("Manager tidak boleh menghapus OWNER.", 403);
    }

    if (existing.userId === auth.user.id) {
      const activeManagerCount = await countActiveManagementMembers(auth.user.outletId, existing.id);
      if (activeManagerCount < 1) {
        return jsonError("Outlet harus punya minimal satu OWNER/MANAGER aktif.", 409);
      }
    }

    if (existing.isActive && existing.role === Role.OWNER) {
      const activeOwnerCount = await prisma.outletMember.count({
        where: { outletId: auth.user.outletId, role: Role.OWNER, isActive: true }
      });
      if (activeOwnerCount <= 1) {
        return jsonError("Outlet harus punya minimal satu OWNER aktif.", 409);
      }
    }

    if (existing.isActive && isManagementRole(existing.role)) {
      const activeManagerCount = await countActiveManagementMembers(auth.user.outletId, existing.id);
      if (activeManagerCount < 1) {
        return jsonError("Outlet harus punya minimal satu OWNER/MANAGER aktif.", 409);
      }
    }

    await prisma.outletMember.update({
      where: { id: existing.id },
      data: { isActive: false }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "STAFF_DEACTIVATE",
      entityType: "OutletMember",
      entityId: existing.id,
      metadata: { targetUserId: existing.userId, role: existing.role }
    });

    return apiSuccess({});
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal menghapus staff.", 500);
  }
}

function isManagementRole(role: Role) {
  return role === Role.OWNER || role === Role.MANAGER;
}

function isProtectedSystemAdmin(member: { role: Role; user: { email: string; isSystemAdmin: boolean } }) {
  return member.user.isSystemAdmin || member.role === Role.ADMIN || member.user.email.toLowerCase() === "admin@outletmu.test";
}

function countActiveManagementMembers(outletId: string, excludeMemberId: string) {
  return prisma.outletMember.count({
    where: {
      outletId,
      isActive: true,
      role: { in: [Role.OWNER, Role.MANAGER] },
      id: { not: excludeMemberId }
    }
  });
}

async function findActiveWhatsappPhoneConflict({
  outletId,
  phone,
  excludeMemberId
}: {
  outletId: string;
  phone: string;
  excludeMemberId: string;
}) {
  const normalized = normalizeWhatsappPhone(phone);
  if (!normalized) return null;

  const members = await prisma.outletMember.findMany({
    where: {
      outletId,
      id: { not: excludeMemberId },
      isActive: true,
      whatsappPhone: { not: null },
      user: { isActive: true }
    },
    select: {
      id: true,
      whatsappPhone: true
    }
  });

  return members.find((member) => normalizeWhatsappPhone(member.whatsappPhone) === normalized) ?? null;
}
