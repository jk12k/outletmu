import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import {
  canAccessRoute,
  findProtectedApiRoute,
  findProtectedPageRoute,
  isAccessRole,
  roleHome
} from "@/lib/route-access";
import { isInternalSessionExpired, SESSION_EXPIRED_MESSAGE } from "@/lib/internal-session";
import {
  getTwoFactorGateState,
  TWO_FACTOR_SETUP_REQUIRED_MESSAGE,
  TWO_FACTOR_VERIFICATION_REQUIRED_MESSAGE
} from "@/lib/two-factor-status";

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isApiRoute = pathname.startsWith("/api/");
  const matchedRoute = isApiRoute ? findProtectedApiRoute(pathname) : findProtectedPageRoute(pathname);

  if (!matchedRoute) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  });

  if (!token) {
    if (isApiRoute) {
      return apiMiddlewareError(SESSION_EXPIRED_MESSAGE, 401, "UNAUTHORIZED");
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (token.sessionExpired === true || isInternalSessionExpired(token.sessionExpiresAt)) {
    if (isApiRoute) {
      return apiMiddlewareError(SESSION_EXPIRED_MESSAGE, 401, "UNAUTHORIZED");
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    loginUrl.searchParams.set("expired", "1");
    return NextResponse.redirect(loginUrl);
  }

  const role = token.role;

  if (!isAccessRole(role)) {
    if (isApiRoute) {
      return apiMiddlewareError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  const twoFactorState = getTwoFactorGateState(token);
  if (twoFactorState !== "ready") {
    if (isApiRoute) {
      return apiMiddlewareError(
        twoFactorState === "setup-required"
          ? TWO_FACTOR_SETUP_REQUIRED_MESSAGE
          : TWO_FACTOR_VERIFICATION_REQUIRED_MESSAGE,
        403,
        "TWO_FACTOR_REQUIRED"
      );
    }

    const twoFactorUrl = new URL(twoFactorState === "setup-required" ? "/login/2fa/setup" : "/login/2fa", request.url);
    twoFactorUrl.searchParams.set("callbackUrl", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(twoFactorUrl);
  }

  if (!canAccessRoute(role, matchedRoute)) {
    if (isApiRoute) {
      return apiMiddlewareError("Forbidden", 403, "FORBIDDEN");
    }

    const forbiddenUrl = new URL("/forbidden", request.url);
    forbiddenUrl.searchParams.set("from", pathname);
    forbiddenUrl.searchParams.set("home", roleHome[role]);
    return NextResponse.redirect(forbiddenUrl);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-poskasir-pathname", pathname);
  requestHeaders.set("x-poskasir-callback-url", `${request.nextUrl.pathname}${request.nextUrl.search}`);

  return NextResponse.next({
    request: {
      headers: requestHeaders
    }
  });
}

function apiMiddlewareError(message: string, status: number, code: string) {
  return NextResponse.json(
    {
      ok: false,
      code,
      message,
      error: message
    },
    { status }
  );
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/kasir/:path*",
    "/pos/:path*",
    "/orders/:path*",
    "/kitchen/:path*",
    "/members/:path*",
    "/products/:path*",
    "/inventory/:path*",
    "/tables/:path*",
    "/reports/:path*",
    "/expenses/:path*",
    "/audit-logs/:path*",
    "/staff/:path*",
    "/settings/:path*",
    "/subscription/:path*",
    "/transactions/:path*",
    "/api/dashboard/:path*",
    "/api/attendance/:path*",
    "/api/pos/:path*",
    "/api/orders/:path*",
    "/api/members/:path*",
    "/api/products/:path*",
    "/api/inventory/:path*",
    "/api/tables/:path*",
    "/api/staff/:path*",
    "/api/settings/:path*",
    "/api/reports/:path*",
    "/api/expenses/:path*",
    "/api/transactions/:path*",
    "/api/audit-logs/:path*",
    "/api/outlets/current/:path*",
    "/api/subscription/:path*",
    "/api/export/:path*",
    "/api/uploads/:path*"
  ]
};
