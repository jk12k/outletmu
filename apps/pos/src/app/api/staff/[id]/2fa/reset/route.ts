import { Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireRecentReauth } from "@/lib/reauth-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const protectedSystemAdminMessage = "Admin sistem tidak bisa dihapus atau diubah rolenya.";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("staff-2fa-reset", auth.user.id, getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const reauth = requireRecentReauth(request, auth.user);
  if (!reauth.ok) return reauth.response;

  const { id } = await context.params;

  try {
    const existing = await prisma.outletMember.findFirst({
      where: { id, outletId: auth.user.outletId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            isSystemAdmin: true
          }
        }
      }
    });

    if (!existing) return jsonError("Staff tidak ditemukan.", 404);
    if (isProtectedSystemAdmin(existing)) return jsonError(protectedSystemAdminMessage, 403);
    if (auth.user.role === Role.MANAGER && (existing.role === Role.OWNER || existing.role === Role.ADMIN)) {
      return jsonError("Manager tidak boleh reset 2FA OWNER atau ADMIN.", 403);
    }

    await prisma.$transaction([
      prisma.twoFactorRecoveryCode.deleteMany({ where: { userId: existing.userId } }),
      prisma.user.update({
        where: { id: existing.userId },
        data: {
          twoFactorRequired: true,
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorConfirmedAt: null
        }
      })
    ]);

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "STAFF_2FA_RESET",
      entityType: "User",
      entityId: existing.userId,
      metadata: { targetUserId: existing.userId, actorUserId: auth.user.id, targetRole: existing.role }
    });

    return apiSuccess({});
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal reset 2FA staff.", 500);
  }
}

function isProtectedSystemAdmin(member: { role: Role; user: { email: string; isSystemAdmin: boolean } }) {
  return member.user.isSystemAdmin || member.role === Role.ADMIN || member.user.email.toLowerCase() === "admin@outletmu.test";
}
