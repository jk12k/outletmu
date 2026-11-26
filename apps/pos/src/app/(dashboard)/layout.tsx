import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authOptions } from "@/auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { isInternalSessionMarkedExpired } from "@/lib/internal-session";
import { canAccessRoute, findProtectedPageRoute, isAccessRole } from "@/lib/route-access";
import { getTwoFactorLoginPath } from "@/lib/two-factor-status";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [session, requestHeaders] = await Promise.all([getServerSession(authOptions), headers()]);
  const pathname = requestHeaders.get("x-poskasir-pathname") ?? "";
  const callbackUrl = requestHeaders.get("x-poskasir-callback-url") ?? pathname;

  if (!session?.user?.id || !isAccessRole(session.user.role)) {
    const suffix = callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : "";
    redirect(`/login${suffix}`);
  }

  if (isInternalSessionMarkedExpired(session)) {
    const suffix = callbackUrl
      ? `?callbackUrl=${encodeURIComponent(callbackUrl)}&expired=1`
      : "?expired=1";
    redirect(`/login${suffix}`);
  }

  const twoFactorPath = getTwoFactorLoginPath(session, callbackUrl || "/dashboard");
  if (twoFactorPath) {
    redirect(twoFactorPath);
  }

  const route = findProtectedPageRoute(pathname);
  if (route && !canAccessRoute(session.user.role, route)) {
    redirect(`/forbidden?from=${encodeURIComponent(pathname)}`);
  }

  return <DashboardShell>{children}</DashboardShell>;
}
