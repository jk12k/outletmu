export const TWO_FACTOR_SETUP_REQUIRED_MESSAGE = "Two-factor setup required.";
export const TWO_FACTOR_VERIFICATION_REQUIRED_MESSAGE = "Two-factor verification required.";

export type TwoFactorGateState = "ready" | "setup-required" | "verification-required";

export type TwoFactorStatusInput = {
  twoFactorRequired?: unknown;
  twoFactorEnabled?: unknown;
  twoFactorVerified?: unknown;
};

export function getTwoFactorGateState(status: TwoFactorStatusInput): TwoFactorGateState {
  const required = status.twoFactorRequired !== false;
  if (!required) return "ready";
  if (status.twoFactorEnabled !== true) return "setup-required";
  if (status.twoFactorVerified !== true) return "verification-required";
  return "ready";
}

export function getTwoFactorRequiredMessage(status: TwoFactorStatusInput) {
  const state = getTwoFactorGateState(status);
  if (state === "setup-required") return TWO_FACTOR_SETUP_REQUIRED_MESSAGE;
  if (state === "verification-required") return TWO_FACTOR_VERIFICATION_REQUIRED_MESSAGE;
  return null;
}

export function getTwoFactorLoginPath(status: TwoFactorStatusInput, callbackUrl: string) {
  const state = getTwoFactorGateState(status);
  if (state === "setup-required") return `/login/2fa/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  if (state === "verification-required") return `/login/2fa?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  return null;
}
