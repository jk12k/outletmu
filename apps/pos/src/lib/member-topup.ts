import { randomBytes } from "crypto";
import { MemberBalanceLedgerType, Role, TopUpTransactionStatus, type Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

export const MEMBER_TOPUP_TTL_MINUTES = 10;
export const MEMBER_TOPUP_PAYMENT_METHOD = "MOCK_QRIS";
export const MEMBER_TOPUP_DISPLAY_METHOD = "QRIS_DEMO";

const topUpTransactionSelect = {
  id: true,
  outletId: true,
  memberId: true,
  amount: true,
  status: true,
  paymentMethod: true,
  providerReference: true,
  expiresAt: true,
  paidAt: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.TopUpTransactionSelect;

const memberProfileSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  balance: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.CustomerMemberSelect;

type SelectedTopUpTransaction = Prisma.TopUpTransactionGetPayload<{ select: typeof topUpTransactionSelect }>;

export function generateMemberTopUpToken() {
  return randomBytes(32).toString("base64url");
}

export async function generateUniqueMemberTopUpToken() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const token = generateMemberTopUpToken();
    const existing = await prisma.topUpTransaction.findFirst({
      where: { providerReference: token },
      select: { id: true }
    });
    if (!existing) return token;
  }

  throw new Error("Gagal membuat token top up demo unik.");
}

export function createMemberTopUpExpiresAt(baseDate = new Date()) {
  return new Date(baseDate.getTime() + MEMBER_TOPUP_TTL_MINUTES * 60 * 1000);
}

export function buildMemberTopUpMockConfirmUrl(requestUrl: string, token: string) {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin = configuredBaseUrl ? configuredBaseUrl.replace(/\/$/, "") : new URL(requestUrl).origin;
  return `${origin}/payment/mock/topup/confirm?token=${encodeURIComponent(token)}`;
}

export function normalizeMemberTopUpToken(token: unknown) {
  if (typeof token !== "string") return "";
  const trimmed = token.trim();
  if (trimmed.length < 32 || trimmed.length > 160) return "";
  return trimmed;
}

export function serializeMemberTopUpTransaction(topUp: SelectedTopUpTransaction) {
  return {
    id: topUp.id,
    outletId: topUp.outletId,
    memberId: topUp.memberId,
    amount: topUp.amount,
    status: topUp.status,
    paymentMethod: topUp.paymentMethod ?? undefined,
    providerReference: topUp.providerReference ?? undefined,
    expiresAt: topUp.expiresAt.toISOString(),
    paidAt: topUp.paidAt?.toISOString(),
    createdAt: topUp.createdAt.toISOString(),
    updatedAt: topUp.updatedAt.toISOString()
  };
}

export async function getMemberTopUpStatus({
  tokenInput,
  outletId,
  memberId
}: {
  tokenInput: unknown;
  outletId: string;
  memberId: string;
}) {
  const token = normalizeMemberTopUpToken(tokenInput);
  if (!token) {
    return { ok: false as const, status: "INVALID" as const, message: "Token top up QRIS Demo tidak valid." };
  }

  const now = new Date();
  await prisma.topUpTransaction.updateMany({
    where: {
      providerReference: token,
      outletId,
      memberId,
      status: TopUpTransactionStatus.PENDING,
      expiresAt: { lte: now }
    },
    data: { status: TopUpTransactionStatus.EXPIRED }
  });

  const topUpTransaction = await prisma.topUpTransaction.findFirst({
    where: { providerReference: token, outletId, memberId },
    select: topUpTransactionSelect
  });

  if (!topUpTransaction) {
    return { ok: false as const, status: "INVALID" as const, message: "Top up QRIS Demo tidak ditemukan." };
  }

  return { ok: true as const, status: topUpTransaction.status, topUpTransaction };
}

export async function confirmMemberTopUpMockPayment({
  tokenInput,
  outletId,
  memberId
}: {
  tokenInput: unknown;
  outletId: string;
  memberId: string;
}) {
  const token = normalizeMemberTopUpToken(tokenInput);
  if (!token) {
    return { ok: false as const, status: "INVALID" as const, message: "Token top up QRIS Demo tidak valid." };
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const topUpTransaction = await tx.topUpTransaction.findFirst({
      where: { providerReference: token, outletId, memberId },
      select: topUpTransactionSelect
    });

    if (!topUpTransaction) {
      return { ok: false as const, status: "INVALID" as const, message: "Top up QRIS Demo tidak ditemukan." };
    }

    if (topUpTransaction.status === TopUpTransactionStatus.PAID) {
      const member = await tx.customerMember.findFirst({
        where: { id: memberId, outletId, isActive: true, role: Role.MEMBER },
        select: memberProfileSelect
      });

      return {
        ok: true as const,
        status: TopUpTransactionStatus.PAID,
        topUpTransaction,
        member,
        ledger: null,
        alreadyPaid: true
      };
    }

    if (
      topUpTransaction.status === TopUpTransactionStatus.EXPIRED ||
      topUpTransaction.expiresAt.getTime() <= now.getTime()
    ) {
      if (topUpTransaction.status === TopUpTransactionStatus.PENDING) {
        await tx.topUpTransaction.updateMany({
          where: { id: topUpTransaction.id, status: TopUpTransactionStatus.PENDING },
          data: { status: TopUpTransactionStatus.EXPIRED }
        });
      }

      return { ok: false as const, status: "EXPIRED" as const, message: "Waktu pembayaran top up habis." };
    }

    if (topUpTransaction.status !== TopUpTransactionStatus.PENDING) {
      return { ok: false as const, status: "FAILED" as const, message: "Top up QRIS Demo gagal." };
    }

    const confirmed = await tx.topUpTransaction.updateMany({
      where: {
        id: topUpTransaction.id,
        outletId,
        memberId,
        status: TopUpTransactionStatus.PENDING,
        expiresAt: { gt: now }
      },
      data: {
        status: TopUpTransactionStatus.PAID,
        paymentMethod: MEMBER_TOPUP_PAYMENT_METHOD,
        paidAt: now
      }
    });

    if (confirmed.count !== 1) {
      const refreshed = await tx.topUpTransaction.findFirst({
        where: { providerReference: token, outletId, memberId },
        select: topUpTransactionSelect
      });

      if (refreshed?.status === TopUpTransactionStatus.PAID) {
        const member = await tx.customerMember.findFirst({
          where: { id: memberId, outletId, isActive: true, role: Role.MEMBER },
          select: memberProfileSelect
        });

        return {
          ok: true as const,
          status: TopUpTransactionStatus.PAID,
          topUpTransaction: refreshed,
          member,
          ledger: null,
          alreadyPaid: true
        };
      }

      return { ok: false as const, status: "EXPIRED" as const, message: "Waktu pembayaran top up habis." };
    }

    const member = await tx.customerMember.findFirst({
      where: { id: memberId, outletId, isActive: true, role: Role.MEMBER },
      select: memberProfileSelect
    });

    if (!member) {
      throw new MemberTopUpError("Member tidak valid untuk outlet ini.", 403);
    }

    const balanceBefore = member.balance;
    const balanceAfter = balanceBefore + topUpTransaction.amount;

    const updatedMember = await tx.customerMember.update({
      where: { id: member.id },
      data: { balance: balanceAfter },
      select: memberProfileSelect
    });

    const ledger = await tx.customerMemberBalanceLedger.create({
      data: {
        memberId,
        outletId,
        type: MemberBalanceLedgerType.TOPUP,
        amount: topUpTransaction.amount,
        balanceBefore,
        balanceAfter,
        referenceId: topUpTransaction.id,
        note: "Top Up Saldo QRIS Demo"
      }
    });

    const paidTopUpTransaction = await tx.topUpTransaction.findUniqueOrThrow({
      where: { id: topUpTransaction.id },
      select: topUpTransactionSelect
    });

    return {
      ok: true as const,
      status: TopUpTransactionStatus.PAID,
      topUpTransaction: paidTopUpTransaction,
      member: updatedMember,
      ledger,
      alreadyPaid: false
    };
  });

  if (result.ok && result.ledger && !result.alreadyPaid) {
    await writeAuditLog({
      outletId,
      action: "MEMBER_TOPUP_CONFIRM",
      entityType: "TopUpTransaction",
      entityId: result.topUpTransaction.id,
      metadata: {
        memberId,
        topUpTransactionId: result.topUpTransaction.id,
        amount: result.topUpTransaction.amount,
        status: result.topUpTransaction.status,
        ledgerId: result.ledger.id
      }
    });
  }

  return result;
}

export class MemberTopUpError extends Error {
  constructor(
    message: string,
    public readonly status = 400
  ) {
    super(message);
  }
}
