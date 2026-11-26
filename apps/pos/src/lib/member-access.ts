import { Role } from "@prisma/client";
import {
  getMenuSessionTokenFromRequest,
  menuSessionJsonError,
  validateMenuSession
} from "@/lib/menu-session";
import {
  getMemberSessionTokenFromRequest,
  verifyMemberSessionToken
} from "@/lib/member-session";
import { jsonError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const memberLoginRequiredMessage = "Silakan masuk member dari menu QR untuk membuka dashboard member.";

export async function getMemberAccessByTokens({
  outletSlug,
  menuSessionToken,
  memberSessionToken
}: {
  outletSlug: string;
  menuSessionToken?: string | null;
  memberSessionToken?: string | null;
}) {
  const menuSessionResult = await validateMenuSession({
    token: menuSessionToken,
    outletSlug
  });

  if (!menuSessionResult.ok) {
    return {
      ...menuSessionResult,
      reason: "menu" as const
    };
  }

  const memberSession = verifyMemberSessionToken(memberSessionToken);
  if (
    !memberSession ||
    memberSession.outletId !== menuSessionResult.session.outletId ||
    memberSession.menuSessionId !== menuSessionResult.session.id
  ) {
    return {
      ok: false as const,
      reason: "member" as const,
      status: 401,
      message: memberLoginRequiredMessage
    };
  }

  const member = await prisma.customerMember.findFirst({
    where: {
      id: memberSession.memberId,
      outletId: menuSessionResult.session.outletId,
      isActive: true,
      role: Role.MEMBER
    },
    select: {
      id: true,
      outletId: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      balance: true,
      createdAt: true,
      updatedAt: true
    }
  });

  if (!member) {
    return {
      ok: false as const,
      reason: "member" as const,
      status: 401,
      message: memberLoginRequiredMessage
    };
  }

  return {
    ok: true as const,
    member,
    menuSession: menuSessionResult.session,
    outlet: menuSessionResult.session.outlet,
    table: menuSessionResult.session.table
  };
}

export async function requireMemberAccess(request: Request, outletSlug: string | null | undefined) {
  if (!outletSlug) {
    return {
      ok: false as const,
      response: jsonError("Sesi menu tidak valid. Silakan scan QR ulang.", 403)
    };
  }

  const access = await getMemberAccessByTokens({
    outletSlug,
    menuSessionToken: getMenuSessionTokenFromRequest(request),
    memberSessionToken: getMemberSessionTokenFromRequest(request)
  });

  if (access.ok) return access;

  if (access.reason === "menu") {
    return {
      ok: false as const,
      response: menuSessionJsonError(access.code)
    };
  }

  return {
    ok: false as const,
    response: jsonError(access.message, access.status)
  };
}

export function serializeMemberProfile(member: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  balance: number;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: member.id,
    name: member.name,
    email: member.email ?? undefined,
    phone: member.phone ?? undefined,
    role: member.role,
    balance: member.balance,
    createdAt: member.createdAt?.toISOString(),
    updatedAt: member.updatedAt?.toISOString()
  };
}

export function serializeMemberBalanceLedger(ledger: {
  id: string;
  memberId: string;
  outletId: string;
  type: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string | null;
  note: string | null;
  createdAt: Date;
}) {
  return {
    id: ledger.id,
    memberId: ledger.memberId,
    outletId: ledger.outletId,
    type: ledger.type,
    amount: ledger.amount,
    balanceBefore: ledger.balanceBefore,
    balanceAfter: ledger.balanceAfter,
    referenceId: ledger.referenceId ?? undefined,
    note: ledger.note ?? undefined,
    createdAt: ledger.createdAt.toISOString()
  };
}
