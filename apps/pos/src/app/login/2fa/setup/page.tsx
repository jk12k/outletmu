import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/auth";
import { TwoFactorSetupForm } from "@/components/auth/two-factor-setup-form";
import { isInternalSessionMarkedExpired } from "@/lib/internal-session";
import { getSafeInternalPath } from "@/lib/safe-callback";
import { getTwoFactorGateState } from "@/lib/two-factor-status";

type SetupPageProps = {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

export default async function TwoFactorSetupPage({ searchParams }: SetupPageProps) {
  const [session, query] = await Promise.all([getServerSession(authOptions), searchParams]);
  const callbackUrl = getSafeInternalPath(Array.isArray(query.callbackUrl) ? query.callbackUrl[0] : query.callbackUrl, "/dashboard");

  if (!session?.user?.id) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  if (isInternalSessionMarkedExpired(session)) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}&expired=1`);
  }

  const twoFactorState = getTwoFactorGateState(session);
  if (twoFactorState === "verification-required") {
    redirect(`/login/2fa?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  if (twoFactorState === "ready") {
    redirect(callbackUrl);
  }

  return <TwoFactorSetupForm callbackUrl={callbackUrl} />;
}
