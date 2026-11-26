import { Role } from "@prisma/client";
import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { getMenuSessionTokenFromRequest, menuSessionJsonError, validateMenuSession } from "@/lib/menu-session";
import {
  appendClearMemberSessionCookies,
  getMemberSessionTokenFromRequest,
  verifyMemberSessionToken
} from "@/lib/member-session";
import { serializeMemberProfile } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const outletSlug = url.searchParams.get("outletSlug")?.trim();
  const limited = checkRateLimit({
    key: rateLimitKey("menu-member-me", outletSlug || "unknown", getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const menuSessionToken = getMenuSessionTokenFromRequest(request);

  if (!outletSlug) {
    return jsonError("Sesi menu tidak valid. Silakan scan QR ulang.", 403);
  }

  try {
    const menuSessionResult = await validateMenuSession({
      token: menuSessionToken,
      outletSlug
    });
    if (!menuSessionResult.ok) return menuSessionJsonError(menuSessionResult.code);

    const memberSession = verifyMemberSessionToken(getMemberSessionTokenFromRequest(request));
    if (
      !memberSession ||
      memberSession.outletId !== menuSessionResult.session.outletId ||
      memberSession.menuSessionId !== menuSessionResult.session.id
    ) {
      return clearMemberSessionResponse();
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
        name: true,
        email: true,
        phone: true,
        role: true,
        balance: true
      }
    });

    if (!member) {
      return clearMemberSessionResponse();
    }

    return apiSuccess({
      member: serializeMemberProfile(member)
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member session lookup failed:", error);
    }

    return jsonError("Status member belum bisa dibaca.");
  }
}

function clearMemberSessionResponse() {
  const response = apiSuccess({ member: null });
  appendClearMemberSessionCookies(response);
  return response;
}
