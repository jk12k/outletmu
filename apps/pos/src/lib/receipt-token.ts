import { randomBytes } from "crypto";

export function generateReceiptToken() {
  return randomBytes(32).toString("base64url");
}

export function normalizeReceiptToken(token: unknown) {
  if (typeof token !== "string") return "";
  const trimmed = token.trim();
  if (trimmed.length < 32 || trimmed.length > 160) return "";
  return trimmed;
}
