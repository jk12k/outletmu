import { TopUpTransactionStatus } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { memberTopUpCreateSchema } from "@/lib/api-validation";
import { requireMemberAccess } from "@/lib/member-access";
import {
  buildMemberTopUpMockConfirmUrl,
  createMemberTopUpExpiresAt,
  generateUniqueMemberTopUpToken,
  serializeMemberTopUpTransaction
} from "@/lib/member-topup";
import { prisma } from "@/lib/prisma";
import { generateQrPngDataUrl } from "@/lib/qr";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireHumanVerification } from "@/lib/human-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const human = requireHumanVerification(request);
  if (!human.ok) return human.response;

  const limited = checkRateLimit({
    key: rateLimitKey("member-topup-create", getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, memberTopUpCreateSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const access = await requireMemberAccess(request, parsed.data.outletSlug);
    if (!access.ok) return access.response;

    const now = new Date();
    const token = await generateUniqueMemberTopUpToken();
    const expiresAt = createMemberTopUpExpiresAt(now);
    const mockPaymentUrl = buildMemberTopUpMockConfirmUrl(request.url, token);
    const mockPaymentQrDataUrl = await generateQrPngDataUrl(mockPaymentUrl);

    const topUpTransaction = await prisma.topUpTransaction.create({
      data: {
        outletId: access.member.outletId,
        memberId: access.member.id,
        amount: parsed.data.amount,
        status: TopUpTransactionStatus.PENDING,
        paymentMethod: "QRIS_DEMO",
        providerReference: token,
        expiresAt
      }
    });
    await writeAuditLog({
      outletId: access.member.outletId,
      action: "MEMBER_TOPUP_CREATE",
      entityType: "TopUpTransaction",
      entityId: topUpTransaction.id,
      metadata: {
        memberId: access.member.id,
        topUpTransactionId: topUpTransaction.id,
        amount: topUpTransaction.amount,
        status: topUpTransaction.status
      }
    });

    return apiSuccess(
      {
        topUpTransaction: serializeMemberTopUpTransaction(topUpTransaction),
        mockPaymentToken: token,
        mockPaymentUrl,
        mockPaymentQrDataUrl,
        mockPaymentExpiresAt: expiresAt.toISOString()
      },
      201
    );
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member top up create failed:", error);
    }

    return jsonError("Top up saldo belum bisa dibuat.", 500);
  }
}
