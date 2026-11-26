import { apiSuccess } from "@/lib/api-utils";
import { appendClearMemberSessionCookies } from "@/lib/member-session";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("menu-member-logout", getClientIp(request)),
    limit: 10,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const response = apiSuccess({
    success: true,
    member: null
  });
  appendClearMemberSessionCookies(response);
  return response;
}
