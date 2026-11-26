import crypto from "node:crypto";

export const MEMBER_SESSION_COOKIE_NAME = "member_session";

const memberSessionCookiePaths = ["/api/menu/member", "/api/orders/qr", "/menu"];

type MemberSessionPayload = {
  memberId: string;
  outletId: string;
  menuSessionId: string;
  exp: number;
};

export function createMemberSessionToken({
  memberId,
  outletId,
  menuSessionId,
  expiresAt
}: {
  memberId: string;
  outletId: string;
  menuSessionId: string;
  expiresAt: Date;
}) {
  const payload: MemberSessionPayload = {
    memberId,
    outletId,
    menuSessionId,
    exp: Math.floor(expiresAt.getTime() / 1000)
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyMemberSessionToken(token?: string | null): MemberSessionPayload | null {
  const [encodedPayload, signature, ...rest] = token?.split(".") ?? [];
  if (!encodedPayload || !signature || rest.length) return null;

  const expectedSignature = signPayload(encodedPayload);
  if (!safeEqual(signature, expectedSignature)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<MemberSessionPayload>;
    if (
      !payload.memberId ||
      !payload.outletId ||
      !payload.menuSessionId ||
      !payload.exp ||
      !Number.isInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return {
      memberId: payload.memberId,
      outletId: payload.outletId,
      menuSessionId: payload.menuSessionId,
      exp: payload.exp
    };
  } catch {
    return null;
  }
}

export function getMemberSessionTokenFromRequest(request: Request) {
  return getMemberSessionTokenFromCookieHeader(request.headers.get("cookie"));
}

export function getMemberSessionTokenFromCookieHeader(cookieHeader: string | null) {
  if (!cookieHeader) return null;

  for (const cookie of cookieHeader.split(";")) {
    const [rawName, ...rawValueParts] = cookie.trim().split("=");
    if (rawName !== MEMBER_SESSION_COOKIE_NAME) continue;

    const rawValue = rawValueParts.join("=");
    if (!rawValue) return null;

    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

export function appendMemberSessionCookies(response: Response, token: string, expiresAt: Date) {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));

  for (const path of memberSessionCookiePaths) {
    response.headers.append(
      "Set-Cookie",
      serializeMemberSessionCookie({
        value: token,
        path,
        maxAge,
        expires: expiresAt
      })
    );
  }

  return response;
}

export function appendClearMemberSessionCookies(response: Response) {
  for (const path of memberSessionCookiePaths) {
    response.headers.append(
      "Set-Cookie",
      serializeMemberSessionCookie({
        value: "",
        path,
        maxAge: 0,
        expires: new Date(0)
      })
    );
  }

  return response;
}

function signPayload(encodedPayload: string) {
  return crypto.createHmac("sha256", getMemberSessionSecret()).update(encodedPayload).digest("base64url");
}

function getMemberSessionSecret() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is required for member sessions.");
  }

  return secret;
}

function safeEqual(value: string, expected: string) {
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  if (valueBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(valueBuffer, expectedBuffer);
}

function serializeMemberSessionCookie({
  value,
  path,
  maxAge,
  expires
}: {
  value: string;
  path: string;
  maxAge: number;
  expires: Date;
}) {
  const parts = [
    `${MEMBER_SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    `Path=${path}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
    `Expires=${expires.toUTCString()}`
  ];

  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }

  return parts.join("; ");
}
