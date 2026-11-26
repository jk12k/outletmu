import { NextResponse } from "next/server";
import { getHumanVerificationStatus } from "@/lib/human-verification";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("human-verification-status", getClientIp(request)),
    limit: 60,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  return NextResponse.json({
    ok: true,
    ...getHumanVerificationStatus(request)
  });
}
