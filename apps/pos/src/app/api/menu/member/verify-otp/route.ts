import { Prisma, Role } from "@prisma/client";
import {
  apiSuccess,
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  validateJsonBody
} from "@/lib/api-utils";
import { menuMemberVerifyOtpSchema } from "@/lib/api-validation";
import { writeAuditLog } from "@/lib/audit-log";
import {
  MEMBER_REGISTER_OTP_MAX_ATTEMPTS,
  MEMBER_REGISTER_OTP_PURPOSE,
  verifyMemberOtpCode
} from "@/lib/member-otp";
import { getMenuSessionTokenFromRequest, menuSessionJsonError, validateMenuSession } from "@/lib/menu-session";
import { appendMemberSessionCookies, createMemberSessionToken } from "@/lib/member-session";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitKey } from "@/lib/rate-limit";
import { requireHumanVerification } from "@/lib/human-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rateLimitedCode = "RATE_LIMITED";
const otpLockedCode = "OTP_LOCKED";
const memberAlreadyExistsCode = "MEMBER_ALREADY_EXISTS";
const memberNotFoundCode = "MEMBER_NOT_FOUND";

export async function POST(request: Request) {
  const human = requireHumanVerification(request);
  if (!human.ok) return human.response;

  const clientIp = getClientIp(request);
  const limited = checkRateLimit({
    key: rateLimitKey("menu-member-otp-verify", clientIp),
    limit: 20,
    windowMs: 10 * 60 * 1000,
    code: rateLimitedCode
  });
  if (limited) return limited;

  const parsed = await validateJsonBody(request, menuMemberVerifyOtpSchema);
  if (!parsed.ok) return parsed.response;

  const sessionToken = getMenuSessionTokenFromRequest(request);

  try {
    const sessionResult = await validateMenuSession({
      token: sessionToken,
      outletSlug: parsed.data.outletSlug
    });
    if (!sessionResult.ok) return menuSessionJsonError(sessionResult.code);

    const { outlet } = sessionResult.session;
    const { email, code, mode } = parsed.data;
    const name = parsed.data.name ?? "";
    const phone = parsed.data.phone ?? null;

    if (parsed.data.website || parsed.data.company) {
      return apiSuccess({
        success: true,
        member: null
      });
    }

    const emailLimited = checkRateLimit({
      key: rateLimitKey("menu-member-otp-verify-email", outlet.id, email),
      limit: 12,
      windowMs: 10 * 60 * 1000,
      code: rateLimitedCode
    });
    if (emailLimited) return emailLimited;

    const otp = await prisma.customerEmailOtp.findFirst({
      where: {
        outletId: outlet.id,
        email,
        purpose: MEMBER_REGISTER_OTP_PURPOSE,
        consumedAt: null
      },
      orderBy: { createdAt: "desc" }
    });

    if (!otp) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_FAILED", "OTP member tidak ditemukan.", { mode });
      return memberJsonError("OTP_INVALID", "Kode OTP tidak valid.", 400);
    }

    if (otp.expiresAt.getTime() <= Date.now()) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_FAILED", "OTP member kedaluwarsa.", { mode });
      return memberJsonError("OTP_EXPIRED", "Kode OTP sudah kedaluwarsa. Kirim ulang kode.", 400);
    }

    if (otp.attempts >= MEMBER_REGISTER_OTP_MAX_ATTEMPTS) {
      await writeMemberAudit(outlet.id, "MEMBER_OTP_FAILED", "OTP member terkunci.", { mode });
      return memberJsonError(otpLockedCode, "Terlalu banyak percobaan kode. Kirim ulang OTP.", 429);
    }

    const validCode = await verifyMemberOtpCode(code, otp.codeHash);
    if (!validCode) {
      const nextAttempts = otp.attempts + 1;
      await prisma.customerEmailOtp.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } }
      });
      await writeMemberAudit(outlet.id, "MEMBER_OTP_FAILED", "OTP member salah.", { mode, attempts: nextAttempts });

      if (nextAttempts >= MEMBER_REGISTER_OTP_MAX_ATTEMPTS) {
        return memberJsonError(otpLockedCode, "Terlalu banyak percobaan kode. Kirim ulang OTP.", 429);
      }

      return memberJsonError("OTP_INVALID", "Kode OTP tidak valid.", 400);
    }

    const member = await prisma.$transaction(async (tx) => {
      const existingByEmail = await tx.customerMember.findFirst({
        where: {
          outletId: outlet.id,
          email,
          isActive: true
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          balance: true
        }
      });

      if (mode === "login") {
        if (!existingByEmail) {
          throw new MemberRegistrationConflictError(
            "Email belum terdaftar. Silakan daftar member terlebih dahulu.",
            memberNotFoundCode,
            404
          );
        }

        await tx.customerEmailOtp.update({
          where: { id: otp.id },
          data: { consumedAt: new Date() }
        });

        return existingByEmail;
      }

      if (existingByEmail) {
        throw new MemberRegistrationConflictError(
          "Email ini sudah terdaftar. Silakan masuk dengan OTP.",
          memberAlreadyExistsCode,
          409
        );
      }

      if (phone) {
        const existingByPhone = await tx.customerMember.findUnique({
          where: {
            outletId_phone: {
              outletId: outlet.id,
              phone
            }
          },
          select: { id: true }
        });

        if (existingByPhone) {
          throw new MemberRegistrationConflictError(
            "Nomor WhatsApp sudah terdaftar sebagai member outlet ini.",
            memberAlreadyExistsCode,
            409
          );
        }
      }

      await tx.customerEmailOtp.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() }
      });

      return tx.customerMember.create({
        data: {
          outletId: outlet.id,
          name,
          phone,
          email,
          emailVerifiedAt: new Date(),
          role: Role.MEMBER
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          balance: true
        }
      });
    });

    await writeMemberAudit(outlet.id, mode === "login" ? "MEMBER_OTP_VERIFIED" : "MEMBER_REGISTERED", "OTP member terverifikasi.", {
      mode,
      memberId: member.id
    });

    const response = apiSuccess(
      {
        success: true,
        member: {
          id: member.id,
          name: member.name,
          phone: member.phone ?? undefined,
          email: member.email ?? undefined,
          role: member.role,
          balance: member.balance
        }
      },
      201
    );
    const memberSessionToken = createMemberSessionToken({
      memberId: member.id,
      outletId: outlet.id,
      menuSessionId: sessionResult.session.id,
      expiresAt: sessionResult.session.expiresAt
    });

    appendMemberSessionCookies(response, memberSessionToken, sessionResult.session.expiresAt);
    return response;
  } catch (error) {
    if (error instanceof MemberRegistrationConflictError) {
      return memberJsonError(error.code, error.message, error.status);
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return memberJsonError(memberAlreadyExistsCode, "Email atau nomor WhatsApp sudah terdaftar sebagai member outlet ini.", 409);
    }

    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("Member OTP verify failed:", error);
    }

    return jsonError("Verifikasi OTP belum bisa diproses.");
  }
}

function memberJsonError(code: string, message: string, status = 400) {
  return Response.json(
    {
      ok: false,
      code,
      message,
      error: message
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

class MemberRegistrationConflictError extends Error {
  constructor(
    message: string,
    public code = memberAlreadyExistsCode,
    public status = 409
  ) {
    super(message);
  }
}
