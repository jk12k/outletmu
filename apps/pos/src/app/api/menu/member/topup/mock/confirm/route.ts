import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { memberTopUpMockConfirmSchema } from "@/lib/api-validation";
import { requireMemberAccess, serializeMemberBalanceLedger, serializeMemberProfile } from "@/lib/member-access";
import {
  confirmMemberTopUpMockPayment,
  MemberTopUpError,
  serializeMemberTopUpTransaction
} from "@/lib/member-topup";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireHumanVerification } from "@/lib/human-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const human = requireHumanVerification(request);
  if (!human.ok) return human.response;

  const limited = checkRateLimit({
    key: rateLimitKey("member-topup-confirm", getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, memberTopUpMockConfirmSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const access = await requireMemberAccess(request, parsed.data.outletSlug);
    if (!access.ok) return access.response;

    const result = await confirmMemberTopUpMockPayment({
      tokenInput: parsed.data.token,
      outletId: access.member.outletId,
      memberId: access.member.id
    });

    if (!result.ok) {
      const statusCode = result.status === "EXPIRED" ? 410 : result.status === "INVALID" ? 404 : 400;
      return jsonError(result.message, statusCode);
    }

    if (!result.member) {
      return jsonError("Member tidak valid untuk outlet ini.", 403);
    }

    return apiSuccess({
      status: result.status,
      message: "Top up berhasil",
      topUpTransaction: serializeMemberTopUpTransaction(result.topUpTransaction),
      member: serializeMemberProfile(result.member),
      memberBalance: result.member.balance,
      ledger: result.ledger ? serializeMemberBalanceLedger(result.ledger) : undefined,
      alreadyPaid: result.alreadyPaid
    });
  } catch (error) {
    if (error instanceof MemberTopUpError) {
      return jsonError(error.message, error.status);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member top up confirm failed:", error);
    }

    return jsonError("Konfirmasi top up saldo belum bisa diproses.", 500);
  }
}
