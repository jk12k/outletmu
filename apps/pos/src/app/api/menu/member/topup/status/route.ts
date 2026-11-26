import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { requireMemberAccess, serializeMemberProfile } from "@/lib/member-access";
import { getMemberTopUpStatus, normalizeMemberTopUpToken, serializeMemberTopUpTransaction } from "@/lib/member-topup";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("member-topup-status", getClientIp(request)),
    limit: 120,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const url = new URL(request.url);
  const outletSlug = url.searchParams.get("outletSlug")?.trim();
  const token = normalizeMemberTopUpToken(url.searchParams.get("token"));

  if (!token) return jsonError("Token top up QRIS Demo tidak valid.", 400);

  try {
    const access = await requireMemberAccess(request, outletSlug);
    if (!access.ok) return access.response;

    const result = await getMemberTopUpStatus({
      tokenInput: token,
      outletId: access.member.outletId,
      memberId: access.member.id
    });

    if (!result.ok) {
      return jsonError(result.message, result.status === "INVALID" ? 404 : 400);
    }

    return apiSuccess({
      status: result.status,
      message: result.status === "EXPIRED" ? "Waktu pembayaran top up habis." : undefined,
      topUpTransaction: serializeMemberTopUpTransaction(result.topUpTransaction),
      member: serializeMemberProfile(access.member),
      memberBalance: access.member.balance,
      expiresAt: result.topUpTransaction.expiresAt.toISOString(),
      paidAt: result.topUpTransaction.paidAt?.toISOString() ?? null
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Status top up saldo belum bisa dimuat.", 500);
  }
}
