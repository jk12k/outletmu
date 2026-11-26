import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, validateJsonBody } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { createReauthToken } from "@/lib/reauth-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reauthSchema = z.object({
  password: z.string().min(1).max(128)
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const ipAddress = getClientIp(request);
  const limited = checkRateLimit({
    key: rateLimitKey("reauth", ipAddress, auth.user.id),
    limit: 8,
    windowMs: 10 * 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, reauthSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        passwordHash: true,
        isActive: true,
        memberships: {
          where: { outletId: auth.user.outletId, isActive: true },
          select: { id: true },
          take: 1
        }
      }
    });

    if (!user?.isActive || !user.memberships.length) {
      await writeReauthAuditLog(auth.user.outletId, auth.user.id, "failed", ipAddress);
      return jsonError("Sesi tidak valid. Silakan login ulang.", 401);
    }

    const validPassword = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!validPassword) {
      await writeReauthAuditLog(auth.user.outletId, auth.user.id, "failed", ipAddress);
      return jsonError("Password tidak valid.", 401);
    }

    const reauth = createReauthToken(auth.user);
    await writeReauthAuditLog(auth.user.outletId, auth.user.id, "success", ipAddress);

    return apiSuccess({
      reauthToken: reauth.token,
      reauthUntil: reauth.expiresAt.toISOString()
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Reauth failed:", error);
    }
    return jsonError("Verifikasi ulang gagal.", 500);
  }
}

async function writeReauthAuditLog(outletId: string, userId: string, result: "success" | "failed", ipAddress: string) {
  await writeAuditLog({
    outletId,
    userId,
    action: result === "success" ? "REAUTH_SUCCESS" : "REAUTH_FAILED",
    entityType: "User",
    entityId: userId,
    metadata: {
      result,
      purpose: "sensitive_action",
      ipAddress
    }
  });
}
