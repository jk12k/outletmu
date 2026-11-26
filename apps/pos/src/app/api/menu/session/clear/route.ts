import { appendClearMenuSessionCookies } from "@/lib/menu-session";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("menu-session-clear", getClientIp(request)),
    limit: 10,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const response = Response.json({ ok: true });
  return appendClearMenuSessionCookies(response);
}
