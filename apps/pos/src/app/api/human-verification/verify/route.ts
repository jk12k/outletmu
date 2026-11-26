import { NextResponse } from "next/server";
import { z } from "zod";
import {
  appendHumanVerificationCookie,
  getHumanVerificationStatus,
  verifyHumanToken
} from "@/lib/human-verification";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const verificationSchema = z.object({
  token: z.string().trim().min(1).max(2048),
  action: z.string().trim().max(64).optional()
});

export async function POST(request: Request) {
  const limited = checkRateLimit({
    key: rateLimitKey("human-verification-verify", getClientIp(request)),
    limit: 20,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const body = await request.json().catch(() => ({}));
  const parsed = verificationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "BAD_REQUEST",
        message: "Token verifikasi tidak valid.",
        error: "Token verifikasi tidak valid."
      },
      { status: 400 }
    );
  }

  const result = await verifyHumanToken({
    request,
    token: parsed.data.token,
    action: parsed.data.action
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: "HUMAN_VERIFICATION_FAILED",
        message: result.message,
        error: result.message
      },
      { status: result.status }
    );
  }

  const response = NextResponse.json({
    ok: true,
    ...getHumanVerificationStatus(request),
    verified: true
  });
  appendHumanVerificationCookie(response);

  return response;
}
