import { createHmac, timingSafeEqual } from "crypto";
import type { ApiSessionUser } from "@/lib/auth-guard";
import { jsonError } from "@/lib/api-utils";

export const REAUTH_TTL_MINUTES = 10;

type ReauthPayload = {
  userId: string;
  outletId: string;
  exp: number;
};

export function createReauthToken(user: Pick<ApiSessionUser, "id" | "outletId">, now = new Date()) {
  const expiresAt = new Date(now.getTime() + REAUTH_TTL_MINUTES * 60 * 1000);
  const payloadPart = Buffer.from(
    JSON.stringify({
      userId: user.id,
      outletId: user.outletId,
      exp: expiresAt.getTime()
    } satisfies ReauthPayload),
    "utf8"
  ).toString("base64url");

  return {
    token: `${payloadPart}.${sign(payloadPart)}`,
    expiresAt
  };
}

export function verifyReauthToken(token: string, user: Pick<ApiSessionUser, "id" | "outletId">) {
  const [payloadPart, signature] = token.split(".");
  if (!payloadPart || !signature || !safeEqual(signature, sign(payloadPart))) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as Partial<ReauthPayload>;
    return (
      payload.userId === user.id &&
      payload.outletId === user.outletId &&
      typeof payload.exp === "number" &&
      payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export function requireRecentReauth(request: Request, user: Pick<ApiSessionUser, "id" | "outletId">) {
  const token = request.headers.get("x-reauth-token")?.trim();

  if (!token || !verifyReauthToken(token, user)) {
    return {
      ok: false as const,
      response: jsonError("Verifikasi ulang diperlukan.", 401)
    };
  }

  return { ok: true as const };
}

function sign(payloadPart: string) {
  return createHmac("sha256", getSecret()).update(payloadPart).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function getSecret() {
  return process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "poskasir-dev-reauth-secret";
}
