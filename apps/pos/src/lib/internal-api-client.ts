"use client";

export function redirectToLoginForExpiredSession(callbackUrl = getCurrentCallbackUrl()) {
  const params = new URLSearchParams({
    callbackUrl,
    expired: "1"
  });

  window.location.href = `/login?${params.toString()}`;
}

export function handleInternalApiUnauthorized(response: Response, callbackUrl?: string) {
  if (response.status !== 401) return false;

  redirectToLoginForExpiredSession(callbackUrl);
  return true;
}

function getCurrentCallbackUrl() {
  if (typeof window === "undefined") return "/dashboard";

  const pathname = window.location.pathname || "/dashboard";
  return `${pathname}${window.location.search}`;
}
