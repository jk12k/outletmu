import { MemberBalanceLedgerType, OrderStatus, PaymentMethod, PaymentStatus, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  makeBackendOrderCode,
  validateJsonBody
} from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit-log";
import { qrOrderSchema } from "@/lib/api-validation";
import {
  OrderCalculationError,
  calculateOrderItems,
  calculateTotals,
  buildOrderItemCreateInput,
  jsonOrderCalculationError
} from "@/lib/order-calculation";
import {
  buildMockPaymentConfirmUrl,
  createMockPaymentExpiresAt,
  generateUniqueMockPaymentToken
} from "@/lib/mock-payment";
import { OrderSettlementError, settlePaidOrder } from "@/lib/order-settlement";
import {
  getMenuSessionTokenFromRequest,
  INVALID_MENU_SESSION_CODE,
  menuSessionJsonError,
  validateMenuSession
} from "@/lib/menu-session";
import { getMemberSessionTokenFromRequest, verifyMemberSessionToken } from "@/lib/member-session";
import { prisma } from "@/lib/prisma";
import { generateQrPngDataUrl } from "@/lib/qr";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { serializeOrder } from "@/lib/serializers";
import { requireHumanVerification } from "@/lib/human-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const orderInclude = {
  transaction: { select: { id: true, receiptToken: true } },
  table: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { modifiers: true }
  }
};

export async function POST(request: Request) {
  const human = requireHumanVerification(request);
  if (!human.ok) return human.response;

  const limited = checkRateLimit({
    key: rateLimitKey("qr-order", getClientIp(request)),
    limit: 30,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, qrOrderSchema);
  if (!parsed.ok) return parsed.response;

  const { outletSlug, customerName, customerMemberId, paymentMethod, note, items } = parsed.data;
  const sessionToken = getMenuSessionTokenFromRequest(request);

  try {
    const sessionResult = await validateMenuSession({
      token: sessionToken,
      outletSlug
    });
    if (!sessionResult.ok) return menuSessionJsonError(sessionResult.code);

    const { outlet, table } = sessionResult.session;
    if (!table) return menuSessionJsonError(INVALID_MENU_SESSION_CODE);

    const shouldReadMemberSession = Boolean(customerMemberId) || paymentMethod === PaymentMethod.MEMBER_BALANCE;
    const memberSession = shouldReadMemberSession ? verifyMemberSessionToken(getMemberSessionTokenFromRequest(request)) : null;

    if (paymentMethod === PaymentMethod.MEMBER_BALANCE && !memberSession) {
      return jsonError("Masuk sebagai member untuk memakai saldo.", 401);
    }

    if (
      shouldReadMemberSession &&
      (!memberSession ||
        (customerMemberId && memberSession.memberId !== customerMemberId) ||
        memberSession.outletId !== outlet.id ||
        memberSession.menuSessionId !== sessionResult.session.id)
    ) {
      return jsonError("Member tidak valid untuk outlet ini.", 403);
    }

    const customerMember = memberSession
      ? await prisma.customerMember.findFirst({
          where: {
            id: memberSession.memberId,
            outletId: outlet.id,
            isActive: true,
            role: Role.MEMBER
          },
          select: { id: true, balance: true }
        })
      : null;

    if (shouldReadMemberSession && !customerMember) {
      return jsonError("Member tidak valid untuk outlet ini.", 403);
    }

    if (paymentMethod === PaymentMethod.MEMBER_BALANCE) {
      if (!memberSession || !customerMember) {
        return jsonError("Masuk sebagai member untuk memakai saldo.", 401);
      }

      const result = await prisma.$transaction(async (tx) => {
        const calculatedItems = await calculateOrderItems(outlet.id, items, tx);
        const totals = calculateTotals({
          items: calculatedItems,
          taxRate: outlet.taxRate,
          serviceRate: outlet.serviceRate
        });

        const debit = await tx.customerMember.updateMany({
          where: {
            id: memberSession.memberId,
            outletId: outlet.id,
            isActive: true,
            role: Role.MEMBER,
            balance: { gte: totals.total }
          },
          data: {
            balance: { decrement: totals.total }
          }
        });

        if (debit.count !== 1) {
          const currentMember = await tx.customerMember.findFirst({
            where: {
              id: memberSession.memberId,
              outletId: outlet.id,
              isActive: true,
              role: Role.MEMBER
            },
            select: { id: true }
          });

          if (!currentMember) {
            throw new MemberBalanceCheckoutError("Member tidak valid untuk outlet ini.", 403);
          }

          throw new MemberBalanceCheckoutError("Saldo member tidak cukup.", 400);
        }

        const updatedMember = await tx.customerMember.findUnique({
          where: { id: memberSession.memberId },
          select: { balance: true }
        });

        if (!updatedMember || updatedMember.balance < 0) {
          throw new MemberBalanceCheckoutError("Saldo member tidak cukup.", 400);
        }

        const balanceAfter = updatedMember.balance;
        const balanceBefore = balanceAfter + totals.total;
        const now = new Date();

        const createdOrder = await tx.order.create({
          data: {
            outlet: { connect: { id: outlet.id } },
            table: { connect: { id: table.id } },
            customerMember: { connect: { id: memberSession.memberId } },
            code: makeBackendOrderCode("QR"),
            source: "QR_TABLE",
            customerName,
            notes: note || undefined,
            subtotal: totals.subtotal,
            serviceCharge: totals.serviceCharge,
            tax: totals.tax,
            total: totals.total,
            status: OrderStatus.WAITING,
            paymentStatus: PaymentStatus.UNPAID,
            paymentMethod: PaymentMethod.MEMBER_BALANCE,
            estimatedReadyAt: new Date(now.getTime() + outlet.averagePrepTimeMinutes * 60 * 1000),
            items: { create: buildOrderItemCreateInput(calculatedItems) }
          }
        });

        const settledOrder = await settlePaidOrder(tx, {
          orderId: createdOrder.id,
          outletId: outlet.id,
          paymentMethod: PaymentMethod.MEMBER_BALANCE,
          nextStatus: OrderStatus.WAITING,
          paidAmount: totals.total
        });

        await tx.customerMemberBalanceLedger.create({
          data: {
            memberId: memberSession.memberId,
            outletId: outlet.id,
            type: MemberBalanceLedgerType.PAYMENT,
            amount: -totals.total,
            balanceBefore,
            balanceAfter,
            referenceId: settledOrder.transaction?.id ?? settledOrder.id,
            note: `Pembayaran order ${settledOrder.code}`
          }
        });

        return {
          order: settledOrder,
          memberBalance: balanceAfter
        };
      });

      await writeAuditLog({
        outletId: outlet.id,
        action: "MEMBER_BALANCE_DEBIT",
        entityType: "CustomerMember",
        entityId: memberSession.memberId,
        metadata: {
          memberId: memberSession.memberId,
          orderCode: result.order.code,
          amount: result.order.total,
          paymentMethod: PaymentMethod.MEMBER_BALANCE
        }
      });

      return apiSuccess(
        {
          order: serializeOrder(result.order),
          memberBalance: result.memberBalance,
          message: "Transaksi berhasil menggunakan Saldo Member"
        },
        201
      );
    }

    const calculatedItems = await calculateOrderItems(outlet.id, items);
    const totals = calculateTotals({
      items: calculatedItems,
      taxRate: outlet.taxRate,
      serviceRate: outlet.serviceRate
    });
    const now = new Date();
    const mockPaymentToken = await generateUniqueMockPaymentToken();
    const mockPaymentExpiresAt = createMockPaymentExpiresAt(now);
    const mockPaymentUrl = buildMockPaymentConfirmUrl(request.url, mockPaymentToken);
    const mockPaymentQrDataUrl = await generateQrPngDataUrl(mockPaymentUrl);

    const order = await prisma.order.create({
      data: {
        outlet: { connect: { id: outlet.id } },
        table: { connect: { id: table.id } },
        ...(customerMember ? { customerMember: { connect: { id: customerMember.id } } } : {}),
        code: makeBackendOrderCode("QR"),
        source: "QR_TABLE",
        customerName,
        notes: note || undefined,
        subtotal: totals.subtotal,
        serviceCharge: totals.serviceCharge,
        tax: totals.tax,
        total: totals.total,
        status: "WAITING",
        paymentStatus: PaymentStatus.UNPAID,
        paymentMethod: PaymentMethod.QRIS,
        mockPaymentToken,
        mockPaymentExpiresAt,
        estimatedReadyAt: new Date(now.getTime() + outlet.averagePrepTimeMinutes * 60 * 1000),
        items: { create: buildOrderItemCreateInput(calculatedItems) }
      },
      include: orderInclude
    });

    return apiSuccess(
      {
        order: serializeOrder(order),
        mockPaymentToken,
        mockPaymentUrl,
        mockPaymentQrDataUrl,
        mockPaymentExpiresAt: mockPaymentExpiresAt.toISOString()
      },
      201
    );
  } catch (error) {
    if (error instanceof OrderCalculationError) {
      return jsonOrderCalculationError(error);
    }

    if (error instanceof MemberBalanceCheckoutError) {
      return jsonError(error.message, error.status);
    }

    if (error instanceof OrderSettlementError) {
      if (error.code === "PRODUCT_NOT_FOUND") {
        return jsonError("Produk order tidak ditemukan untuk outlet ini.", 404);
      }

      return jsonError(error.message, 400);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("QR order failed:", error);
    }
    return jsonError("Order tidak valid.");
  }
}

class MemberBalanceCheckoutError extends Error {
  constructor(
    message: string,
    public readonly status = 400
  ) {
    super(message);
  }
}
