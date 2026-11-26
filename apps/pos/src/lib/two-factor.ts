import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";

const TOTP_ISSUER = "POSKASIR";
const RECOVERY_CODE_COUNT = 8;

export function generateTwoFactorSecret() {
  return generateSecret({ length: 20 });
}

export function createTwoFactorOtpAuthUrl(email: string, secret: string) {
  return generateURI({
    issuer: TOTP_ISSUER,
    label: email,
    secret,
    digits: 6,
    period: 30
  });
}

export async function createTwoFactorQrDataUrl(otpauthUrl: string) {
  return QRCode.toDataURL(otpauthUrl, {
    margin: 1,
    width: 240,
    errorCorrectionLevel: "M"
  });
}

export async function verifyTotpCode(secret: string | null | undefined, code: unknown) {
  const token = normalizeTotpCode(code);
  if (!secret || !token) return false;

  const result = await verify({
    secret,
    token,
    digits: 6,
    period: 30,
    epochTolerance: 30
  });

  return result.valid;
}

export function normalizeTotpCode(value: unknown) {
  if (typeof value !== "string") return "";
  const token = value.replace(/\s+/g, "");
  return /^\d{6}$/.test(token) ? token : "";
}

export function generateRecoveryCodes() {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const partA = randomBytes(4).toString("hex").toUpperCase();
    const partB = randomBytes(4).toString("hex").toUpperCase();
    return `${partA}-${partB}`;
  });
}

export function normalizeRecoveryCode(value: unknown) {
  return typeof value === "string" ? value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() : "";
}

export async function hashRecoveryCode(code: string) {
  return bcrypt.hash(normalizeRecoveryCode(code), 12);
}

export async function recoveryCodeMatches(rawCode: unknown, codeHash: string) {
  const normalized = normalizeRecoveryCode(rawCode);
  if (!normalized) return false;
  return bcrypt.compare(normalized, codeHash);
}
