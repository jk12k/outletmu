import { getServerSession } from "next-auth";
import { Role } from "@prisma/client";
import { authOptions } from "@/auth";
import { apiError } from "@/lib/api-utils";
import { isInternalSessionMarkedExpired, SESSION_EXPIRED_MESSAGE } from "@/lib/internal-session";
import { getTwoFactorRequiredMessage } from "@/lib/two-factor-status";

export type ApiSessionUser = {
  id: string;
  outletId: string;
  outletSlug: string;
  role: Role;
  isSystemAdmin: boolean;
  twoFactorRequired: boolean;
  twoFactorEnabled: boolean;
  twoFactorVerified: boolean;
  name?: string | null;
  email?: string | null;
};

export async function getCurrentSession() {
  return getServerSession(authOptions);
}

export async function requireSession() {
  const auth = await requireIdentitySession();
  if (!auth.ok) return auth;

  const twoFactorMessage = getTwoFactorRequiredMessage(auth.session);
  if (twoFactorMessage) {
    return {
      ok: false as const,
      response: apiError(twoFactorMessage, 403)
    };
  }

  return auth;
}

export async function requireIdentitySession() {
  const session = await getCurrentSession();

  if (!session?.user?.id || !session.user.outletId || !session.user.outletSlug || !session.user.role) {
    return {
      ok: false as const,
      response: apiError(SESSION_EXPIRED_MESSAGE, 401)
    };
  }

  if (isInternalSessionMarkedExpired(session)) {
    return {
      ok: false as const,
      response: apiError(SESSION_EXPIRED_MESSAGE, 401)
    };
  }

  const user: ApiSessionUser = {
    id: session.user.id,
    outletId: session.user.outletId,
    outletSlug: session.user.outletSlug,
    role: session.user.role,
    isSystemAdmin: session.user.isSystemAdmin,
    twoFactorRequired: session.twoFactorRequired !== false,
    twoFactorEnabled: Boolean(session.twoFactorEnabled),
    twoFactorVerified: Boolean(session.twoFactorVerified),
    name: session.user.name,
    email: session.user.email
  };

  return {
    ok: true as const,
    session,
    user
  };
}

export async function requireRole(roles: Role[]) {
  const auth = await requireSession();
  if (!auth.ok) return auth;

  if (auth.user.role === Role.ADMIN) {
    return auth;
  }

  if (!roles.includes(auth.user.role)) {
    return {
      ok: false as const,
      response: apiError("Forbidden", 403)
    };
  }

  return auth;
}

export async function requireOutletAccess(roles?: Role[]) {
  return roles?.length ? requireRole(roles) : requireSession();
}

export async function requireAuth(roles?: Role[]) {
  return requireOutletAccess(roles);
}

export function assertResourceBelongsToOutlet(resourceOutletId: string | null | undefined, sessionOutletId: string) {
  return Boolean(resourceOutletId && resourceOutletId === sessionOutletId);
}
