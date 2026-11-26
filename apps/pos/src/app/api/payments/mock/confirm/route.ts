import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError, validateJsonBody } from "@/lib/api-utils";
import { mockPaymentConfirmSchema } from "@/lib/api-validation";
import { confirmMockPaymentToken } from "@/lib/mock-payment";
import { OrderSettlementError } from "@/lib/order-settlement";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeOrder } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("mock-payment-confirm", getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, mockPaymentConfirmSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await confirmMockPaymentToken(parsed.data.token);

    if (!result.ok) {
      return jsonError(result.message, result.status === "EXPIRED" ? 410 : 404);
    }

    return apiSuccess({
      status: result.status,
      message: "Pembayaran demo berhasil dikonfirmasi. Order masuk ke kitchen.",
      order: serializeOrder(result.order)
    });
  } catch (error) {
    if (error instanceof OrderSettlementError) {
      return jsonError(error.message, 400);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Mock payment confirm failed:", error);
    }
    return jsonError("Konfirmasi pembayaran demo gagal.", 500);
  }
}
