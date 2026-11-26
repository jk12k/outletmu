import NextAuth from "next-auth";
import { authOptions } from "@/auth";
import { requireHumanVerification } from "@/lib/human-verification";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

const handler = NextAuth(authOptions);

export { handler as GET };

type AuthRouteContext = {
  params: Promise<{ nextauth: string[] }>;
};

export async function POST(request: Request, context: AuthRouteContext) {
  const action = new URL(request.url).pathname;

  if (action.endsWith("/api/auth/callback/credentials")) {
    const human = requireHumanVerification(request);
    if (!human.ok) return human.response;

    const email = await readCredentialEmail(request);
    const limited = checkRateLimit({
      key: rateLimitKey("login", getClientIp(request), email),
      limit: 8,
      windowMs: 10 * 60 * 1000,
      message: "Terlalu banyak percobaan login. Coba lagi nanti."
    });
    if (limited) return limited;
  }

  return handler(request, context);
}

async function readCredentialEmail(request: Request) {
  try {
    const form = await request.clone().formData();
    const email = form.get("email");
    return typeof email === "string" ? email.trim().toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}
