export function getSafeInternalPath(value: string | null | undefined, fallback: string) {
  if (!value) return fallback;

  try {
    const decoded = decodeURIComponent(value);
    if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\") || decoded.startsWith("/api/")) {
      return fallback;
    }

    return decoded;
  } catch {
    return fallback;
  }
}
