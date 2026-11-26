import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";

export const MEMBER_REGISTER_OTP_PURPOSE = "MEMBER_REGISTER";
export const MEMBER_REGISTER_OTP_TTL_MS = 10 * 60 * 1000;
export const MEMBER_REGISTER_OTP_MAX_ATTEMPTS = 5;

export function createMemberOtpCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function getMemberOtpExpiresAt(now = new Date()) {
  return new Date(now.getTime() + MEMBER_REGISTER_OTP_TTL_MS);
}

export function getMemberOtpTtlSeconds() {
  return Math.floor(MEMBER_REGISTER_OTP_TTL_MS / 1000);
}

export async function hashMemberOtpCode(code: string) {
  return bcrypt.hash(code, 12);
}

export async function verifyMemberOtpCode(code: string, hash: string) {
  return bcrypt.compare(code, hash);
}

type EmailLogoVariant = {
  src: string;
  alt: string;
  width: number;
};

const MEMBER_OTP_EMAIL_LOGO_FILE = "outletmu-full-light.png";
const MEMBER_OTP_EMAIL_LOGO_WIDTH = 168;

export function buildMemberOtpEmail({
  code,
  outletName
}: {
  code: string;
  outletName: string;
}) {
  const subject = "Kode OTP Member Outletmu";
  const escapedOutletName = escapeHtml(outletName);
  const escapedCode = escapeHtml(code);
  const logo = chooseEmailLogoVariant();
  const text = [
    "Outletmu",
    "",
    "Kode OTP Member Outletmu",
    "",
    "Gunakan kode berikut untuk verifikasi pendaftaran member.",
    "",
    code,
    "",
    "Kode berlaku 10 menit.",
    "Abaikan email ini jika kamu tidak meminta kode ini.",
    "",
    `Outlet: ${outletName}`,
    "Email otomatis dari Outletmu."
  ].join("\n");
  const logoMarkup = buildEmailLogoMarkup(logo);
  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background:#f7f8f5;font-family:Arial,Helvetica,sans-serif;color:#14241e;-webkit-text-size-adjust:100%;text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">Gunakan kode OTP ini untuk verifikasi pendaftaran member Outletmu.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f7f8f5;margin:0;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:520px;background:#fffffd;border:1px solid #dfe8df;border-radius:20px;box-shadow:0 18px 50px rgba(25,60,45,0.08);overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 10px 28px;text-align:left;">
                ${logoMarkup}
              </td>
            </tr>
            <tr>
              <td style="padding:8px 28px 0 28px;">
                <h1 style="margin:0;color:#0f2f25;font-size:22px;line-height:29px;font-weight:800;letter-spacing:0;">Kode OTP Member Outletmu</h1>
                <p style="margin:8px 0 0 0;color:#53645d;font-size:14px;line-height:22px;">Gunakan kode berikut untuk verifikasi pendaftaran member.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:22px 28px 8px 28px;">
                <div style="background:#eefaf3;border:1px solid #b8e5d0;border-radius:16px;padding:22px 16px;text-align:center;">
                  <div style="font-size:11px;line-height:16px;color:#16885f;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">KODE VERIFIKASI</div>
                  <div style="font-size:38px;line-height:46px;color:#063b2b;font-weight:800;letter-spacing:11px;text-indent:11px;margin-top:8px;font-family:Arial,Helvetica,sans-serif;">${escapedCode}</div>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 28px 28px 28px;">
                <p style="margin:0;color:#33443f;font-size:13px;line-height:20px;">Kode berlaku 10 menit.</p>
                <p style="margin:6px 0 0 0;color:#667a73;font-size:13px;line-height:20px;">Abaikan email ini jika kamu tidak meminta kode ini.</p>
                <p style="margin:16px 0 0 0;color:#8a9b95;font-size:12px;line-height:18px;">Outlet: ${escapedOutletName}</p>
              </td>
            </tr>
          </table>
          <p style="max-width:520px;margin:14px auto 0 auto;color:#6e8279;font-size:12px;line-height:18px;text-align:center;">Email otomatis dari Outletmu.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

export const createMemberOtpEmail = buildMemberOtpEmail;

export function getEmailAssetBaseUrl() {
  const configuredBaseUrl = process.env.EMAIL_ASSET_BASE_URL?.trim();
  const fallbackBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();

  return normalizePublicAssetBaseUrl(configuredBaseUrl) ?? normalizePublicAssetBaseUrl(fallbackBaseUrl);
}

export function chooseEmailLogoVariant(): EmailLogoVariant | null {
  const baseUrl = getEmailAssetBaseUrl();
  if (!baseUrl) return null;

  return {
    src: `${baseUrl}/email-assets/${MEMBER_OTP_EMAIL_LOGO_FILE}`,
    alt: "Outletmu",
    width: MEMBER_OTP_EMAIL_LOGO_WIDTH
  };
}

function buildEmailLogoMarkup(logo: EmailLogoVariant | null) {
  if (!logo) {
    return `<div style="display:inline-block;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:24px;font-weight:800;color:#0b2f47;letter-spacing:0;">Outlet<span style="color:#16885f;">mu</span></div>`;
  }

  return `<img src="${escapeHtml(logo.src)}" width="${logo.width}" alt="${escapeHtml(logo.alt)}" style="display:block;width:${logo.width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;color:#16885f;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:24px;font-weight:800;">`;
}

function normalizePublicAssetBaseUrl(value?: string) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (isLocalhostAssetUrl(url)) return null;
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

function isLocalhostAssetUrl(url: URL) {
  const hostname = url.hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}
