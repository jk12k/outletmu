import type { Session } from "next-auth";
import { encode, type JWT } from "next-auth/jwt";
import { INTERNAL_SESSION_MAX_AGE_SECONDS } from "@/lib/internal-session";

type TwoFactorSessionUpdate = {
  twoFactorEnabled: boolean;
  twoFactorVerified: boolean;
};

export async function writeTwoFactorSessionCookie(response: Response, session: Session, update: TwoFactorSessionUpdate) {
  if (!session.user?.id || !session.user.role || !session.user.outletId || !session.user.outletSlug) {
    return response;
  }

  const sessionStartedAt = toTimestamp(session.sessionStartedAt) ?? Date.now();
  const sessionExpiresAt =
    toTimestamp(session.sessionExpiresAt) ?? Date.now() + INTERNAL_SESSION_MAX_AGE_SECONDS * 1000;
  const maxAge = Math.max(1, Math.floor((sessionExpiresAt - Date.now()) / 1000));
  const token: JWT = {
    userId: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
    isSystemAdmin: session.user.isSystemAdmin,
    outletId: session.user.outletId,
    outletSlug: session.user.outletSlug,
    sessionStartedAt,
    sessionExpiresAt,
    sessionExpired: false,
    twoFactorRequired: true,
    twoFactorEnabled: update.twoFactorEnabled,
    twoFactorVerified: update.twoFactorVerified
  };

  const encoded = await encode({
    token,
    secret: getAuthSecret(),
    maxAge
  });

  response.headers.append("Set-Cookie", serializeSessionCookie(encoded, new Date(sessionExpiresAt), maxAge));
  return response;
}

function toTimestamp(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET/NEXTAUTH_SECRET wajib diisi untuk update session.");
  return secret;
}

function serializeSessionCookie(value: string, expires: Date, maxAge: number) {
  const secure = isSecureCookie();
  const name = secure ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expires.toUTCString()}`,
    `Max-Age=${maxAge}`
  ];

  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function isSecureCookie() {
  return Boolean(process.env.NEXTAUTH_URL?.startsWith("https://") || process.env.VERCEL);
}
