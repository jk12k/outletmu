import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/rate-limit";

export const HUMAN_VERIFICATION_COOKIE_NAME = "tokomu_human_verified";

const defaultHumanVerificationTtlSeconds = 24 * 60 * 60;
const siteverifyUrl = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
let missingTurnstileWarningLogged = false;

type TurnstileSiteverifyResponse = {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  action?: string;
  cdata?: string;
  "error-codes"?: string[];
};

export type HumanVerificationStatus = {
  enabled: boolean;
  verified: boolean;
  ttlSeconds: number;
  siteKey?: string;
};

export function getHumanVerificationStatus(request: Request): HumanVerificationStatus {
  const enabled = isHumanVerificationEnabled();

  return {
    enabled,
    verified: hasValidHumanVerificationCookie(request),
    ttlSeconds: getHumanVerificationTtlSeconds(),
    ...(enabled ? { siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() } : {})
  };
}

export function isTurnstileConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) && Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

export async function verifyHumanToken({
  request,
  token,
  action
}: {
  request: Request;
  token: string;
  action?: string;
}) {
  if (!isHumanVerificationEnabled()) {
    return { ok: true as const, bypassed: true };
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return {
      ok: false as const,
      status: 503,
      message: "Human verification belum dikonfigurasi."
    };
  }

  if (!token || token.length > 2048) {
    return {
      ok: false as const,
      status: 400,
      message: "Token verifikasi tidak valid."
    };
  }

  try {
    const response = await fetch(siteverifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        response: token,
        remoteip: getClientIp(request),
        idempotency_key: randomUUID()
      })
    });

    const data = (await response.json().catch(() => null)) as TurnstileSiteverifyResponse | null;

    if (!response.ok || !data?.success) {
      return {
        ok: false as const,
        status: 403,
        message: "Verifikasi manusia gagal. Silakan coba lagi."
      };
    }

    if (action && data.action && data.action !== action) {
      return {
        ok: false as const,
        status: 403,
        message: "Verifikasi tidak sesuai dengan aksi halaman."
      };
    }

    return { ok: true as const, bypassed: false };
  } catch {
    return {
      ok: false as const,
      status: 503,
      message: "Layanan verifikasi belum bisa diakses. Coba lagi nanti."
    };
  }
}

export function requireHumanVerification(request: Request) {
  if (hasValidHumanVerificationCookie(request)) {
    return { ok: true as const };
  }

  if (!isHumanVerificationEnabled()) {
    return { ok: true as const };
  }

  return {
    ok: false as const,
    response: NextResponse.json(
      {
        ok: false,
        code: "HUMAN_VERIFICATION_REQUIRED",
        message: "Verifikasi manusia diperlukan sebelum melanjutkan.",
        error: "Verifikasi manusia diperlukan sebelum melanjutkan."
      },
      { status: 403 }
    )
  };
}

export function appendHumanVerificationCookie(response: NextResponse) {
  response.cookies.set(HUMAN_VERIFICATION_COOKIE_NAME, createHumanVerificationCookieValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: getHumanVerificationTtlSeconds()
  });
}

export function hasValidHumanVerificationCookie(request: Request) {
  const cookieValue = getCookieValue(request, HUMAN_VERIFICATION_COOKIE_NAME);
  if (!cookieValue) return false;

  const parts = cookieValue.split(".");
  if (parts.length !== 3) return false;

  const [expiresAtRaw, nonce, signature] = parts;
  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  if (!nonce || !signature) return false;

  const expected = signHumanVerificationPayload(`${expiresAtRaw}.${nonce}`);
  return safeCompare(signature, expected);
}

export function isHumanVerificationEnabled() {
  if (process.env.HUMAN_VERIFICATION_DISABLED === "true") return false;
  const configured = isTurnstileConfigured();
  if (!configured && process.env.NODE_ENV !== "test" && !missingTurnstileWarningLogged) {
    missingTurnstileWarningLogged = true;
    console.warn("Turnstile human verification is bypassed because NEXT_PUBLIC_TURNSTILE_SITE_KEY or TURNSTILE_SECRET_KEY is not configured.");
  }
  return configured;
}

function createHumanVerificationCookieValue() {
  const expiresAt = Date.now() + getHumanVerificationTtlSeconds() * 1000;
  const nonce = randomUUID().replaceAll("-", "");
  const payload = `${expiresAt}.${nonce}`;
  return `${payload}.${signHumanVerificationPayload(payload)}`;
}

function signHumanVerificationPayload(payload: string) {
  const secret = getCookieSecret();
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function getCookieSecret() {
  return process.env.TURNSTILE_COOKIE_SECRET ?? process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "tokomu-local-human-verification";
}

function getHumanVerificationTtlSeconds() {
  const configured = Number(process.env.HUMAN_VERIFICATION_TTL_SECONDS);
  if (Number.isFinite(configured) && configured >= 60) {
    return Math.floor(configured);
  }
  return defaultHumanVerificationTtlSeconds;
}

function getCookieValue(request: Request, name: string) {
  const header = request.headers.get("cookie");
  if (!header) return null;

  for (const item of header.split(";")) {
    const [rawKey, ...rawValue] = item.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rawValue.join("="));
  }

  return null;
}

function safeCompare(value: string, expected: string) {
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return valueBuffer.length === expectedBuffer.length && timingSafeEqual(valueBuffer, expectedBuffer);
}
