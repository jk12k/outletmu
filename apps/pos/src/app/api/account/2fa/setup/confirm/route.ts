import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  parseJsonBodySafe,
  stringValue
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { requireIdentitySession } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { generateRecoveryCodes, hashRecoveryCode, verifyTotpCode } from "@/lib/two-factor";
import { writeTwoFactorSessionCookie } from "@/lib/two-factor-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireIdentitySession();
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("2fa-setup-confirm", auth.user.id, getClientIp(request)),
    limit: 8,
    windowMs: 10 * 60 * 1000,
    message: "Terlalu banyak percobaan 2FA. Coba lagi nanti."
  });
  if (limited) return limited;

  const body = await parseJsonBodySafe(request);
  const code = stringValue(body.code);

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        email: true,
        isActive: true,
        twoFactorEnabled: true,
        twoFactorSecret: true
      }
    });

    if (!user || !user.isActive) return jsonError("Session tidak valid. Silakan login ulang.", 401);
    if (user.twoFactorEnabled) return jsonError("2FA sudah aktif. Silakan verifikasi kode 2FA.", 409);

    const valid = await verifyTotpCode(user.twoFactorSecret, code);
    if (!valid) {
      await writeAuditLog({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        action: "TWO_FACTOR_SETUP_FAILED",
        entityType: "User",
        entityId: auth.user.id,
        metadata: { reason: "INVALID_CODE" }
      });
      return jsonError("Kode 2FA tidak valid.", 400);
    }

    const recoveryCodes = generateRecoveryCodes();
    const recoveryCodeData = await Promise.all(
      recoveryCodes.map(async (recoveryCode) => ({
        userId: auth.user.id,
        codeHash: await hashRecoveryCode(recoveryCode)
      }))
    );

    await prisma.$transaction([
      prisma.twoFactorRecoveryCode.deleteMany({ where: { userId: auth.user.id } }),
      prisma.user.update({
        where: { id: auth.user.id },
        data: {
          twoFactorRequired: true,
          twoFactorEnabled: true,
          twoFactorConfirmedAt: new Date()
        }
      }),
      prisma.twoFactorRecoveryCode.createMany({ data: recoveryCodeData })
    ]);

    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "TWO_FACTOR_ENABLED",
      entityType: "User",
      entityId: auth.user.id
    });

    const response = apiSuccess({ recoveryCodes });
    return writeTwoFactorSessionCookie(response, auth.session, {
      twoFactorEnabled: true,
      twoFactorVerified: true
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal mengaktifkan 2FA.", 500);
  }
}
