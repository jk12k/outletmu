import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

type AuditLogInput = {
  outletId: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  message?: string;
  metadata?: Prisma.InputJsonValue;
};

export async function writeAuditLog(input: AuditLogInput) {
  try {
    await prisma.auditLog.create({
      data: {
        outletId: input.outletId,
        userId: input.userId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        message: input.message,
        metadata: input.metadata
      }
    });
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Audit log failed:", error);
    }
  }
}

export function maskEmail(email?: string | null) {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return null;

  const [localPart, domain] = normalized.split("@");
  if (!localPart || !domain) {
    return maskLooseIdentifier(normalized);
  }

  const maskedLocal =
    localPart.length <= 2 ? `${localPart.charAt(0)}*` : `${localPart.charAt(0)}***${localPart.charAt(localPart.length - 1)}`;

  return `${maskedLocal}@${domain}`;
}

export function maskPhone(phone?: string | null) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (!digits) return null;

  if (digits.length <= 4) {
    return `${digits.charAt(0)}${"*".repeat(Math.max(1, digits.length - 1))}`;
  }

  if (digits.length <= 8) {
    return `${digits.slice(0, 2)}${"*".repeat(Math.max(2, digits.length - 4))}${digits.slice(-2)}`;
  }

  return `${digits.slice(0, 5)}****${digits.slice(-3)}`;
}

export function truncateAuditText(value?: string | null, max = 180) {
  const text = value?.trim();
  if (!text) return null;

  return text.length > max ? text.slice(0, max) : text;
}

function maskLooseIdentifier(value: string) {
  if (value.length <= 2) return `${value.charAt(0)}*`;
  return `${value.charAt(0)}***${value.charAt(value.length - 1)}`;
}
