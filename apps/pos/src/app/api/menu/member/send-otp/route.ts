import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { menuMemberSendOtpSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import { sendEmail } from "@/lib/email";
import {
  createMemberOtpCode,
  createMemberOtpEmail,
  getMemberOtpExpiresAt,
  getMemberOtpTtlSeconds,
  hashMemberOtpCode,
  MEMBER_REGISTER_OTP_PURPOSE
} from "@/lib/member-otp";
import { getMenuSessionTokenFromRequest, menuSessionJsonError, validateMenuSession } from "@/lib/menu-session";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireHumanVerification } from "@/lib/human-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rateLimitedCode = "RATE_LIMITED";
const memberAlreadyExistsCode = "MEMBER_ALREADY_EXISTS";
const memberNotFoundCode = "MEMBER_NOT_FOUND";
const resendCooldownMs = 60 * 1000;
const minFormTimeMs = 2 * 1000;
const maxOtpPerEmailPerHour = 5;

export async function POST(request: Request) {
  const human = requireHumanVerification(request);
  if (!human.ok) return human.response;

  const clientIp = getClientIp(request);
  const parsed = await validateJsonBody(request, menuMemberSendOtpSchema);
  if (!parsed.ok) return parsed.response;

  const sessionToken = getMenuSessionTokenFromRequest(request);

  try {
    const sessionResult = await validateMenuSession({
      token: sessionToken,
      outletSlug: parsed.data.outletSlug
    });
    if (!sessionResult.ok) return menuSessionJsonError(sessionResult.code);

    const { outlet } = sessionResult.session;
    const { email, mode } = parsed.data;
    const phone = parsed.data.phone ?? null;
    const formStartedAt = parsed.data.formStartedAt ?? 0;

    if (parsed.data.website || parsed.data.company) {
      return apiSuccess({
        success: true,
        expiresInSeconds: getMemberOtpTtlSeconds(),
        message: "Kode OTP dikirim ke email."
      });
    }

    if (!formStartedAt || formStartedAt > Date.now() || Date.now() - formStartedAt < minFormTimeMs) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_RATE_LIMITED", "Form member terlalu cepat dikirim.", {
        mode,
        reason: "form_time"
      });
      return memberJsonError(rateLimitedCode, "Terlalu banyak percobaan. Coba lagi nanti.", 429);
    }

    const ipLimited = checkRateLimit({
      key: rateLimitKey("menu-member-otp-send-ip", clientIp),
      limit: 10,
      windowMs: 60 * 60 * 1000,
      code: rateLimitedCode
    });
    if (ipLimited) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_RATE_LIMITED", "Rate limit OTP member per IP.", { mode });
      return ipLimited;
    }

    const sessionLimited = checkRateLimit({
      key: rateLimitKey("menu-member-otp-send-session", sessionResult.session.id),
      limit: 3,
      windowMs: 10 * 60 * 1000,
      code: rateLimitedCode
    });
    if (sessionLimited) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_RATE_LIMITED", "Rate limit OTP member per sesi menu.", { mode });
      return sessionLimited;
    }

    const emailLimited = checkRateLimit({
      key: rateLimitKey("menu-member-otp-send-email", outlet.id, email),
      limit: 5,
      windowMs: 60 * 60 * 1000,
      code: rateLimitedCode
    });
    if (emailLimited) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_RATE_LIMITED", "Rate limit OTP member per email.", { mode });
      return emailLimited;
    }

    const existingByEmail = await prisma.customerMember.findFirst({
      where: {
        outletId: outlet.id,
        email,
        isActive: true
      },
      select: { id: true, name: true }
    });

    if (mode === "register" && existingByEmail) {
      return memberJsonError(
        memberAlreadyExistsCode,
        "Email ini sudah terdaftar. Silakan masuk dengan OTP.",
        409,
        { suggestion: "LOGIN_INSTEAD" }
      );
    }

    if (mode === "login" && !existingByEmail) {
      return memberJsonError(memberNotFoundCode, "Email belum terdaftar. Silakan daftar member terlebih dahulu.", 404);
    }

    if (mode === "register" && phone) {
      const existingByPhone = await prisma.customerMember.findUnique({
        where: {
          outletId_phone: {
            outletId: outlet.id,
            phone
          }
        },
        select: { id: true, isActive: true }
      });

      if (existingByPhone?.isActive) {
        return memberJsonError(memberAlreadyExistsCode, "Nomor WhatsApp sudah terdaftar sebagai member outlet ini.", 409);
      }
    }

    const recentOtpWindow = new Date(Date.now() - 60 * 60 * 1000);
    const [latestOtp, otpCountLastHour] = await Promise.all([
      prisma.customerEmailOtp.findFirst({
        where: {
          outletId: outlet.id,
          email,
          purpose: MEMBER_REGISTER_OTP_PURPOSE
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true }
      }),
      prisma.customerEmailOtp.count({
        where: {
          outletId: outlet.id,
          email,
          purpose: MEMBER_REGISTER_OTP_PURPOSE,
          createdAt: { gte: recentOtpWindow }
        }
      })
    ]);

    if (latestOtp && Date.now() - latestOtp.createdAt.getTime() < resendCooldownMs) {
      return memberJsonError(rateLimitedCode, "Tunggu 60 detik sebelum kirim ulang.", 429);
    }

    if (otpCountLastHour >= maxOtpPerEmailPerHour) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_RATE_LIMITED", "Rate limit OTP member per email per jam.", { mode });
      return memberJsonError(rateLimitedCode, "Terlalu banyak percobaan. Coba lagi nanti.", 429);
    }

    const code = createMemberOtpCode();
    const codeHash = await hashMemberOtpCode(code);
    const expiresAt = getMemberOtpExpiresAt();
    const otp = await prisma.customerEmailOtp.create({
      data: {
        email,
        codeHash,
        purpose: MEMBER_REGISTER_OTP_PURPOSE,
        outletId: outlet.id,
        menuSessionId: sessionResult.session.id,
        expiresAt
      },
      select: { id: true }
    });

    if (process.env.NODE_ENV !== "production") {
      console.info(`[DEV OTP] Member ${mode} OTP for ${email}: ${code}`);
    }

    try {
      const emailContent = createMemberOtpEmail({ code, outletName: outlet.name });
      await sendEmail({
        to: email,
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html
      });
    } catch (error) {
      await prisma.customerEmailOtp.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() }
      });

      if (process.env.NODE_ENV !== "production") {
        console.error("Member OTP email failed:", error);
      }

      return jsonError("Kode OTP belum bisa dikirim. Coba lagi nanti.", 503);
    }

    await writeMemberAudit(outlet.id, "MEMBER_OTP_REQUESTED", "OTP member diminta.", { mode });

    return apiSuccess({
      success: true,
      expiresInSeconds: getMemberOtpTtlSeconds(),
      message: "Kode OTP dikirim ke email."
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member OTP send failed:", error);
    }

    return jsonError("Kode OTP belum bisa dikirim. Coba lagi nanti.");
  }
}

function memberJsonError(code: string, message: string, status = 400, extra?: Record<string, unknown>) {
  return Response.json(
    {
      ok: false,
      code,
      message,
      error: message,
      ...(extra ?? {})
    },
    { status }
  );
}

async function writeMemberAudit(
  outletId: string,
  action: string,
  message: string,
  metadata: Record<string, string | number | boolean | null>
) {
  await writeAuditLog({
    outletId,
    action,
    entityType: "CustomerMember",
    message,
    metadata
  });
}
