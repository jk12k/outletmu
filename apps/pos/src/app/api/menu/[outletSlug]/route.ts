import { apiSuccess, databaseInactiveMessage, isDatabaseUnavailableError, jsonError } from "@/lib/api-utils";
import { getMenuData } from "@/lib/menu-data";
import { getMenuSessionTokenFromRequest, menuSessionJsonError } from "@/lib/menu-session";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ outletSlug: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { outletSlug } = await context.params;
  const limited = checkRateLimit({
    key: rateLimitKey("menu-outlet", outletSlug, getClientIp(request)),
    limit: 120,
    windowMs: 60 * 1000
  });
  if (limited) return limited;

  const session = getMenuSessionTokenFromRequest(request);

  try {
    const menuResult = await getMenuData(outletSlug, session);

    if (!menuResult.ok) {
      return menuSessionJsonError(menuResult.code);
    }

    return apiSuccess(menuResult.data);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal memuat menu outlet.", 500);
  }
}
