import { writeAuditLog } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

export const LOGIN_MAX_FAILS = 5;
export const LOGIN_LOCK_MINUTES = 15;
export const LOGIN_WINDOW_MINUTES = 30;
export const TOTP_MAX_FAILS = 3;
export const TOTP_LOCK_MINUTES = 10;

export const LOGIN_LOCKED_MESSAGE = "Terlalu banyak percobaan login. Akun terkunci sementara. Coba lagi nanti.";
export const TWO_FACTOR_LOCKED_MESSAGE = "Terlalu banyak percobaan 2FA. Coba lagi nanti.";

const LOGIN_WINDOW_MS = LOGIN_WINDOW_MINUTES * 60 * 1000;

type LockoutUser = NonNullable<Awaited<ReturnType<typeof findLockoutUserById>>>;

export class LoginLockoutError extends Error {
  constructor(public readonly lockedUntil: Date) {
    super(LOGIN_LOCKED_MESSAGE);
  }
}

export class TwoFactorLockoutError extends Error {
  constructor(public readonly lockedUntil: Date) {
    super(TWO_FACTOR_LOCKED_MESSAGE);
  }
}

export async function assertLoginNotLocked(email: string) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return;

  const user = await findLockoutUserByEmail(normalizedEmail);
  if (!isLoginEligibleUser(user)) return;

  if (isFutureDate(user.lockedUntil)) {
    await writeLockoutAuditLog({
      user,
      action: "LOGIN_ACCOUNT_LOCKED",
      attempts: user.failedLoginAttempts,
      lockedUntil: user.lockedUntil,
      reason: "LOGIN_ATTEMPT_WHILE_LOCKED"
    });
    throw new LoginLockoutError(user.lockedUntil);
  }
}

export async function registerLoginFailure(userId: string) {
  const user = await findLockoutUserById(userId);
  if (!isLoginEligibleUser(user)) return;

  const now = new Date();
  const lockExpired = Boolean(user.lockedUntil && user.lockedUntil.getTime() <= now.getTime());
  const inWindow = Boolean(
    !lockExpired &&
      user.lastFailedLoginAt &&
      now.getTime() - user.lastFailedLoginAt.getTime() <= LOGIN_WINDOW_MS
  );
  const attempts = inWindow ? user.failedLoginAttempts + 1 : 1;
  const lockedUntil = attempts >= LOGIN_MAX_FAILS ? addMinutes(now, LOGIN_LOCK_MINUTES) : null;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: attempts,
      lastFailedLoginAt: now,
      lockedUntil
    }
  });

  if (lockedUntil) {
    await writeLockoutAuditLog({
      user,
      action: "LOGIN_ACCOUNT_LOCKED",
      attempts,
      lockedUntil,
      reason: "MAX_LOGIN_FAILURES"
    });
  }
}

export async function resetLoginFailures(userId: string) {
  await prisma.user.updateMany({
    where: { id: userId },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastFailedLoginAt: null
    }
  });
}

export async function assert2faNotLocked(userId: string) {
  const user = await findLockoutUserById(userId);
  if (!isLoginEligibleUser(user)) return;

  if (isFutureDate(user.twoFactorLockedUntil)) {
    await writeLockoutAuditLog({
      user,
      action: "TWO_FACTOR_ACCOUNT_LOCKED",
      attempts: user.failed2faAttempts,
      lockedUntil: user.twoFactorLockedUntil,
      reason: "TWO_FACTOR_ATTEMPT_WHILE_LOCKED"
    });
    throw new TwoFactorLockoutError(user.twoFactorLockedUntil);
  }
}

export async function register2faFailure(userId: string) {
  const user = await findLockoutUserById(userId);
  if (!isLoginEligibleUser(user)) return;

  const now = new Date();
  const lockExpired = Boolean(user.twoFactorLockedUntil && user.twoFactorLockedUntil.getTime() <= now.getTime());
  const attempts = lockExpired ? 1 : user.failed2faAttempts + 1;
  const lockedUntil = attempts >= TOTP_MAX_FAILS ? addMinutes(now, TOTP_LOCK_MINUTES) : null;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      failed2faAttempts: attempts,
      twoFactorLockedUntil: lockedUntil
    }
  });

  if (lockedUntil) {
    await writeLockoutAuditLog({
      user,
      action: "TWO_FACTOR_ACCOUNT_LOCKED",
      attempts,
      lockedUntil,
      reason: "MAX_TWO_FACTOR_FAILURES"
    });
  }
}

export async function reset2faFailures(userId: string) {
  await prisma.user.updateMany({
    where: { id: userId },
    data: {
      failed2faAttempts: 0,
      twoFactorLockedUntil: null
    }
  });
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function isFutureDate(value: Date | null | undefined): value is Date {
  return Boolean(value && value.getTime() > Date.now());
}

function isLoginEligibleUser(user: LockoutUser | null): user is LockoutUser {
  return Boolean(user?.isActive && user.memberships.length);
}

async function findLockoutUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: lockoutUserSelect
  });
}

async function findLockoutUserById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: lockoutUserSelect
  });
}

const lockoutUserSelect = {
  id: true,
  isActive: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastFailedLoginAt: true,
  failed2faAttempts: true,
  twoFactorLockedUntil: true,
  memberships: {
    where: { isActive: true },
    select: { outletId: true },
    take: 1
  }
} as const;

async function writeLockoutAuditLog({
  user,
  action,
  attempts,
  lockedUntil,
  reason
}: {
  user: LockoutUser;
  action: "LOGIN_ACCOUNT_LOCKED" | "TWO_FACTOR_ACCOUNT_LOCKED";
  attempts: number;
  lockedUntil: Date;
  reason: string;
}) {
  const outletId = user.memberships[0]?.outletId;
  if (!outletId) return;

  await writeAuditLog({
    outletId,
    userId: user.id,
    action,
    entityType: "User",
    entityId: user.id,
    metadata: {
      attempts,
      lockedUntil: lockedUntil.toISOString(),
      reason
    }
  });
}
