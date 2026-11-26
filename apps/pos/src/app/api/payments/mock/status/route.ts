import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { PAYMENT_EXPIRED_CUSTOMER_MESSAGE } from "@/lib/order-expiry";
import { getMockPaymentStatus, normalizeMockPaymentToken } from "@/lib/mock-payment";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeOrder } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("mock-payment-status", getClientIp(request)),
    limit: 120,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const token = normalizeMockPaymentToken(searchParams.get("token"));
  if (!token) return jsonError("Token QR demo tidak valid.", 400);

  try {
    const result = await getMockPaymentStatus(token);

    if (!result.ok) {
      return jsonError(result.message, 404);
    }

    return apiSuccess({
      status: result.status,
      message: result.status === "EXPIRED" ? PAYMENT_EXPIRED_CUSTOMER_MESSAGE : undefined,
      order: serializeOrder(result.order),
      expiresAt: result.order.mockPaymentExpiresAt?.toISOString() ?? null,
      scannedAt: result.order.mockPaymentScannedAt?.toISOString() ?? null
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal membaca status QR demo.", 500);
  }
}
