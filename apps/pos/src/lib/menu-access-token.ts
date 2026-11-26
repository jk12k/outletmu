import { createHmac, createHash, timingSafeEqual } from "crypto";

export const MENU_ACCESS_TTL_MINUTES = 30;

type MenuAccessPayload = {
  outletId: string;
  tableId: string;
  tableTokenHash: string;
  exp: number;
};

type CreateMenuAccessTokenInput = {
  outletId: string;
  tableId: string;
  tableToken: string;
  now?: Date;
};

type VerifyMenuAccessTokenInput = {
  token: string;
  outletId: string;
  tableId: string;
  tableToken: string;
};

export function createMenuAccessToken({ outletId, tableId, tableToken, now = new Date() }: CreateMenuAccessTokenInput) {
  const expiresAt = new Date(now.getTime() + MENU_ACCESS_TTL_MINUTES * 60 * 1000);
  const payload: MenuAccessPayload = {
    outletId,
    tableId,
    tableTokenHash: hashTableToken(tableToken),
    exp: expiresAt.getTime()
  };
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(payloadPart);

  return {
    token: `${payloadPart}.${signature}`,
    expiresAt
  };
}

export function verifyMenuAccessToken({ token, outletId, tableId, tableToken }: VerifyMenuAccessTokenInput) {
  const [payloadPart, signature] = token.split(".");
  if (!payloadPart || !signature) {
    return { ok: false as const, message: "Sesi meja tidak valid." };
  }

  if (!safeEqual(signature, sign(payloadPart))) {
    return { ok: false as const, message: "Sesi meja tidak valid." };
  }

  const payload = parsePayload(payloadPart);
  if (!payload) {
    return { ok: false as const, message: "Sesi meja tidak valid." };
  }

  if (payload.exp <= Date.now()) {
    return { ok: false as const, message: "Sesi meja kedaluwarsa. Silakan scan ulang QR meja." };
  }

  if (payload.outletId !== outletId || payload.tableId !== tableId || payload.tableTokenHash !== hashTableToken(tableToken)) {
    return { ok: false as const, message: "Sesi meja tidak cocok dengan QR meja." };
  }

  return { ok: true as const, expiresAt: new Date(payload.exp) };
}

function parsePayload(payloadPart: string): MenuAccessPayload | null {
  try {
    const parsed = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as Partial<MenuAccessPayload>;
    if (
      typeof parsed.outletId !== "string" ||
      typeof parsed.tableId !== "string" ||
      typeof parsed.tableTokenHash !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    return {
      outletId: parsed.outletId,
      tableId: parsed.tableId,
      tableTokenHash: parsed.tableTokenHash,
      exp: parsed.exp
    };
  } catch {
    return null;
  }
}

function hashTableToken(tableToken: string) {
  return createHash("sha256").update(tableToken).digest("base64url");
}

function sign(payloadPart: string) {
  return createHmac("sha256", getSecret()).update(payloadPart).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function base64UrlEncode(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function getSecret() {
  return process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "poskasir-dev-menu-access-secret";
}
