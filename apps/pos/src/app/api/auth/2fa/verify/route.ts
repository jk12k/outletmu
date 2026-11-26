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
import {
  assert2faNotLocked,
  register2faFailure,
  reset2faFailures,
  TwoFactorLockoutError
} from "@/lib/login-lockout";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { recoveryCodeMatches, verifyTotpCode } from "@/lib/two-factor";
import { TWO_FACTOR_SETUP_REQUIRED_MESSAGE } from "@/lib/two-factor-status";
import { writeTwoFactorSessionCookie } from "@/lib/two-factor-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireIdentitySession();
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit({
    key: rateLimitKey("2fa-verify", auth.user.id, getClientIp(request)),
    limit: 8,
    windowMs: 10 * 60 * 1000,
    message: "Terlalu banyak percobaan 2FA. Coba lagi nanti."
  });
  if (limited) return limited;

  const body = await parseJsonBodySafe(request);
  const mode = stringValue(body.mode) === "recovery" ? "recovery" : "totp";
  const code = mode === "recovery" ? stringValue(body.recoveryCode) : stringValue(body.code);

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        isActive: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        twoFactorRecoveryCodes: {
          where: { usedAt: null },
          select: {
            id: true,
            codeHash: true
          }
        }
      }
    });

    if (!user || !user.isActive) return jsonError("Session tidak valid. Silakan login ulang.", 401);
    if (!user.twoFactorEnabled || !user.twoFactorSecret) {
      return jsonError(TWO_FACTOR_SETUP_REQUIRED_MESSAGE, 403);
    }

    await assert2faNotLocked(user.id);

    if (mode === "recovery") {
      const matchedRecoveryCode = await findMatchingRecoveryCode(code, user.twoFactorRecoveryCodes);
      if (!matchedRecoveryCode) {
        await register2faFailure(user.id);
        await writeFailedAttempt(auth.user.outletId, auth.user.id, "INVALID_RECOVERY_CODE");
        return jsonError("Kode recovery tidak valid.", 400);
      }

      const recoveryCodeUpdate = await prisma.twoFactorRecoveryCode.updateMany({
        where: {
          id: matchedRecoveryCode.id,
          usedAt: null
        },
        data: { usedAt: new Date() }
      });

      if (recoveryCodeUpdate.count !== 1) {
        await register2faFailure(user.id);
        await writeFailedAttempt(auth.user.outletId, auth.user.id, "RECOVERY_CODE_ALREADY_USED");
        return jsonError("Kode recovery tidak valid.", 400);
      }

      await writeAuditLog({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        action: "TWO_FACTOR_RECOVERY_CODE_USED",
        entityType: "User",
        entityId: auth.user.id
      });
      await writeAuditLog({
        outletId: auth.user.outletId,
        userId: auth.user.id,
        action: "TWO_FACTOR_VERIFIED",
        entityType: "User",
        entityId: auth.user.id,
        metadata: { method: "recovery", recoveryCodeUsed: true }
      });

      await reset2faFailures(user.id);
      const response = apiSuccess({ recoveryCodeUsed: true });
      return writeTwoFactorSessionCookie(response, auth.session, {
        twoFactorEnabled: true,
        twoFactorVerified: true
      });
    }

    const valid = await verifyTotpCode(user.twoFactorSecret, code);
    if (!valid) {
      await register2faFailure(user.id);
      await writeFailedAttempt(auth.user.outletId, auth.user.id, "INVALID_TOTP_CODE");
      return jsonError("Kode 2FA tidak valid.", 400);
    }

    await reset2faFailures(user.id);
    await writeAuditLog({
      outletId: auth.user.outletId,
      userId: auth.user.id,
      action: "TWO_FACTOR_VERIFIED",
      entityType: "User",
      entityId: auth.user.id,
      metadata: { method: "totp" }
    });
    const response = apiSuccess({ recoveryCodeUsed: false });
    return writeTwoFactorSessionCookie(response, auth.session, {
      twoFactorEnabled: true,
      twoFactorVerified: true
    });
  } catch (error) {
    if (error instanceof TwoFactorLockoutError) {
      return jsonError(error.message, 429);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memverifikasi 2FA.", 500);
  }
}

async function findMatchingRecoveryCode(
  code: string,
  recoveryCodes: Array<{ id: string; codeHash: string }>
) {
  for (const recoveryCode of recoveryCodes) {
    if (await recoveryCodeMatches(code, recoveryCode.codeHash)) {
      return recoveryCode;
    }
  }

  return null;
}

async function writeFailedAttempt(outletId: string, userId: string, reason: string) {
  await writeAuditLog({
    outletId,
    userId,
    action: "TWO_FACTOR_FAILED",
    entityType: "User",
    entityId: userId,
    metadata: { reason: reason.toLowerCase() }
  });
}
