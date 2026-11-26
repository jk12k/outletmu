import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireIdentitySession } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireIdentitySession();
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("2fa-setup-status", auth.user.id, getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        twoFactorRequired: true,
        twoFactorEnabled: true,
        twoFactorConfirmedAt: true
      }
    });

    if (!user) return jsonError("Session tidak valid. Silakan login ulang.", 401);

    return apiSuccess({
      twoFactor: {
        required: user.twoFactorRequired,
        enabled: user.twoFactorEnabled,
        confirmedAt: user.twoFactorConfirmedAt?.toISOString() ?? null
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat status 2FA.", 500);
  }
}
