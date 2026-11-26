import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireIdentitySession } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  createTwoFactorOtpAuthUrl,
  createTwoFactorQrDataUrl,
  generateTwoFactorSecret
} from "@/lib/two-factor";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireIdentitySession();
  if (!auth.ok) return auth.response;
  const limited = checkRateLimit({
    key: rateLimitKey("2fa-setup-start", auth.user.id, getClientIp(request)),
    limit: 10,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        email: true,
        isActive: true,
        twoFactorEnabled: true
      }
    });

    if (!user || !user.isActive) return jsonError("Session tidak valid. Silakan login ulang.", 401);
    if (user.twoFactorEnabled) return jsonError("2FA sudah aktif. Silakan verifikasi kode 2FA.", 409);

    const secret = generateTwoFactorSecret();
    const otpauthUrl = createTwoFactorOtpAuthUrl(user.email, secret);
    const qrDataUrl = await createTwoFactorQrDataUrl(otpauthUrl);

    // TODO: encrypt twoFactorSecret with an app encryption key before production multi-tenant rollout.
    await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        twoFactorRequired: true,
        twoFactorEnabled: false,
        twoFactorSecret: secret,
        twoFactorConfirmedAt: null
      }
    });

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "TWO_FACTOR_SETUP_STARTED",
      entityType: "User",
      entityId: auth.user.id,
      metadata: {
        started: true,
        method: "totp"
      }
    });

    return apiSuccess({
      qrDataUrl,
      otpauthUrl
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memulai setup 2FA.", 500);
  }
}
