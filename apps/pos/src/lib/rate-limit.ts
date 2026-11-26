import { jsonError } from "@/lib/api-utils";

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

type RateLimitOptions = {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
  code?: string;
};

const globalForRateLimit = globalThis as typeof globalThis & {
  __poskasirRateLimitStore?: Map<string, RateLimitBucket>;
};

const store = globalForRateLimit.__poskasirRateLimitStore ?? new Map<string, RateLimitBucket>();
globalForRateLimit.__poskasirRateLimitStore = store;

export function checkRateLimit({ key, limit, windowMs, message, code }: RateLimitOptions) {
  const now = Date.now();
  const bucket = store.get(key);

  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    pruneExpiredBuckets(now);
    return null;
  }

  if (bucket.count >= limit) {
    const finalMessage = message ?? "Terlalu banyak percobaan. Coba lagi nanti.";
    if (code) {
      return Response.json(
        {
          ok: false,
          code,
          message: finalMessage,
          error: finalMessage
        },
        { status: 429 }
      );
    }

    return jsonError(finalMessage, 429);
  }

  bucket.count += 1;
  return null;
}

export function getClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (
    forwardedFor ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

export function rateLimitKey(prefix: string, ...parts: Array<string | null | undefined>) {
  return [prefix, ...parts.map((part) => part?.trim().toLowerCase() || "anonymous")].join(":");
}

function pruneExpiredBuckets(now: number) {
  if (store.size < 5000) return;

  store.forEach((bucket, key) => {
    if (bucket.resetAt <= now) {
      store.delete(key);
    }
  });
}
