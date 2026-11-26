export const DEFAULT_INTERNAL_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;
export const SESSION_EXPIRED_MESSAGE = "Session expired. Please login again.";

export const INTERNAL_SESSION_MAX_AGE_SECONDS = getInternalSessionMaxAgeSeconds();
export const INTERNAL_SESSION_MAX_AGE_MS = INTERNAL_SESSION_MAX_AGE_SECONDS * 1000;

export function getInternalSessionMaxAgeSeconds() {
  const configured = Number(process.env.INTERNAL_SESSION_MAX_AGE_SECONDS);
  if (Number.isFinite(configured) && configured > 0) {
    return Math.floor(configured);
  }

  return DEFAULT_INTERNAL_SESSION_MAX_AGE_SECONDS;
}

export function createInternalSessionWindow(now = Date.now()) {
  return {
    sessionStartedAt: now,
    sessionExpiresAt: now + INTERNAL_SESSION_MAX_AGE_MS
  };
}

export function isInternalSessionExpired(expiresAt: unknown, now = Date.now()) {
  const expiresAtMs = coerceTimeMs(expiresAt);
  return !expiresAtMs || expiresAtMs <= now;
}

export function isInternalSessionMarkedExpired(
  session: { sessionExpiresAt?: unknown; sessionExpired?: boolean } | null | undefined
) {
  return Boolean(session?.sessionExpired) || isInternalSessionExpired(session?.sessionExpiresAt);
}

export function formatSessionTimestamp(value: unknown) {
  const timeMs = coerceTimeMs(value);
  return timeMs ? new Date(timeMs).toISOString() : undefined;
}

function coerceTimeMs(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      return numeric;
    }

    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}
