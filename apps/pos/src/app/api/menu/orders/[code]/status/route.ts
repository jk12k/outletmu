import { OrderSource, PaymentStatus, TransactionStatus } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import {
  appendClearMenuSessionCookies,
  getMenuSessionMessage,
  getMenuSessionTokenFromRequest,
  type MenuSessionFailureCode,
  validateMenuSessionToken
} from "@/lib/menu-session";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const limited = checkRateLimit({
    key: rateLimitKey("menu-order-status", getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const sessionResult = await validateMenuSessionToken(getMenuSessionTokenFromRequest(request));
  if (!sessionResult.ok) {
    return menuSessionUnauthorized(sessionResult.code);
  }

  const { code } = await context.params;
  const normalizedCode = decodeURIComponent(code ?? "").trim();
  if (!normalizedCode || normalizedCode.length > 64) {
    return jsonError("Order tidak ditemukan.", 404);
  }

  try {
    const order = await prisma.order.findFirst({
      where: {
        code: normalizedCode,
        outletId: sessionResult.session.outletId,
        tableId: sessionResult.session.tableId,
        source: OrderSource.QR_TABLE
      },
      select: {
        code: true,
        total: true,
        paymentStatus: true,
        transaction: {
          select: {
            receiptToken: true,
            status: true,
            paidAt: true,
            createdAt: true
          }
        }
      }
    });

    if (!order) {
      return jsonError("Order tidak ditemukan.", 404);
    }

    const hasCustomerReceipt =
      order.paymentStatus === PaymentStatus.PAID &&
      order.transaction?.status === TransactionStatus.SUCCESS &&
      Boolean(order.transaction.receiptToken);
    const paidAt = hasCustomerReceipt ? order.transaction?.paidAt ?? order.transaction?.createdAt ?? null : null;

    return apiSuccess({
      code: order.code,
      paymentStatus: order.paymentStatus.toLowerCase(),
      receiptToken: hasCustomerReceipt ? order.transaction?.receiptToken ?? null : null,
      total: order.total,
      paidAt: paidAt?.toISOString() ?? null
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Status order belum bisa dicek.", 500);
  }
}

function menuSessionUnauthorized(code: MenuSessionFailureCode) {
  const message = getMenuSessionMessage(code);
  const response = Response.json(
    {
      ok: false,
      code,
      message,
      error: message
    },
    { status: 401 }
  );
  appendClearMenuSessionCookies(response);
  return response;
}
