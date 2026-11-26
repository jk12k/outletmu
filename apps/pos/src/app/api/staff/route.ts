import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { staffCreateSchema } from "@/lib/api-validation";
import { maskEmail, maskPhone, writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { normalizeWhatsappPhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeStaff } from "@/lib/staff-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const protectedSystemAdminMessage = "Admin sistem tidak bisa dihapus atau diubah rolenya.";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  try {
    const staff = await prisma.outletMember.findMany({
      where: { outletId: auth.user.outletId },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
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

    return apiSuccess({ staff: staff.map(serializeStaff) });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat staff.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("staff-create", auth.user.id, getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, staffCreateSchema);
  if (!parsed.ok) return parsed.response;

  const { name, email, role, whatsappPhone } = parsed.data;
  const password = parsed.data.password || generateTemporaryPassword();

  if (auth.user.role !== Role.ADMIN && role === Role.ADMIN) {
    return jsonError("Hanya ADMIN yang boleh membuat Admin Sistem.", 403);
  }

  if (auth.user.role === Role.MANAGER && (role === Role.OWNER || role === Role.ADMIN)) {
    return jsonError("Manager tidak boleh membuat OWNER atau ADMIN.", 403);
  }

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, role: true, isSystemAdmin: true }
    });
    if (existingUser && isProtectedSystemAdmin(existingUser)) {
      return jsonError(protectedSystemAdminMessage, 403);
    }

    const duplicatePhone = whatsappPhone
      ? await findActiveWhatsappPhoneConflict({
          outletId: auth.user.outletId,
          phone: whatsappPhone,
          excludeUserId: existingUser?.id
        })
      : null;
    if (duplicatePhone) {
      return jsonError("Nomor WhatsApp sudah dipakai staff aktif lain.", 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { email },
        update: {
          name,
          role,
          passwordHash,
          isActive: true,
          twoFactorRequired: true
        },
        create: {
          name,
          email,
          role,
          passwordHash,
          isActive: true,
          isSystemAdmin: false,
          twoFactorRequired: true,
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorConfirmedAt: null
        }
      });

      const member = await tx.outletMember.upsert({
        where: { outletId_userId: { outletId: auth.user.outletId, userId: user.id } },
        update: { role, whatsappPhone: whatsappPhone ?? null, isActive: true },
        create: { outletId: auth.user.outletId, userId: user.id, role, whatsappPhone: whatsappPhone ?? null, isActive: true },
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

      return member;
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "STAFF_CREATE",
      entityType: "OutletMember",
      entityId: result.id,
      metadata: {
        targetUserId: result.userId,
        role: result.role,
        emailMasked: maskEmail(email),
        whatsappMasked: maskPhone(result.whatsappPhone)
      }
    });

    return apiSuccess({ staff: serializeStaff(result), temporaryPassword: password }, 201);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal mengundang staff.", 500);
  }
}

function generateTemporaryPassword() {
  return `${randomBytes(9).toString("base64url")}Aa1!`;
}

function isProtectedSystemAdmin(user: { email: string; role: Role; isSystemAdmin: boolean }) {
  return user.isSystemAdmin || user.role === Role.ADMIN || user.email.toLowerCase() === "admin@outletmu.test";
}

async function findActiveWhatsappPhoneConflict({
  outletId,
  phone,
  excludeUserId
}: {
  outletId: string;
  phone: string;
  excludeUserId?: string;
}) {
  const normalized = normalizeWhatsappPhone(phone);
  if (!normalized) return null;

  const members = await prisma.outletMember.findMany({
    where: {
      outletId,
      isActive: true,
      whatsappPhone: { not: null },
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
      user: { isActive: true }
    },
    select: {
      id: true,
      whatsappPhone: true
    }
  });

  return members.find((member) => normalizeWhatsappPhone(member.whatsappPhone) === normalized) ?? null;
}
