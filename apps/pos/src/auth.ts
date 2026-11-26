import type { NextAuthOptions, User as NextAuthUser } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider, { type GoogleProfile } from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { maskEmail, writeAuditLog } from "@/lib/audit-log";
import {
  createInternalSessionWindow,
  formatSessionTimestamp,
  INTERNAL_SESSION_MAX_AGE_SECONDS,
  isInternalSessionExpired
} from "@/lib/internal-session";
import {
  assertLoginNotLocked,
  LoginLockoutError,
  registerLoginFailure,
  resetLoginFailures
} from "@/lib/login-lockout";
import { prisma } from "@/lib/prisma";

const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

if (process.env.NODE_ENV === "production" && (!authSecret || authSecret.length < 32)) {
  throw new Error("AUTH_SECRET production wajib diisi dan minimal 32 karakter.");
}

type AuthSessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isSystemAdmin: boolean;
  outletId: string;
  outletSlug: string;
  twoFactorRequired: boolean;
  twoFactorEnabled: boolean;
};

export const authOptions: NextAuthOptions = {
  secret: authSecret,
  session: {
    strategy: "jwt",
    maxAge: INTERNAL_SESSION_MAX_AGE_SECONDS
  },
  jwt: {
    maxAge: INTERNAL_SESSION_MAX_AGE_SECONDS
  },
  pages: {
    signIn: "/login"
  },
  providers: [
    CredentialsProvider({
      name: "Email dan password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        const email = normalizeEmail(credentials?.email);
        const password = typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password.trim()) {
          return null;
        }

        try {
          await assertLoginNotLocked(email);
        } catch (error) {
          if (error instanceof LoginLockoutError) {
            throw new Error(error.message);
          }

          throw error;
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            memberships: {
              where: { isActive: true },
              include: { outlet: true },
              take: 1
            }
          }
        });

        if (!user || !user.isActive || !user.memberships.length) {
          return null;
        }

        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
          await registerLoginFailure(user.id);
          await writeAuditLog({
            outletId: user.memberships[0].outletId,
            userId: user.id,
            action: "LOGIN_FAILED",
            entityType: "User",
            entityId: user.id,
            metadata: { emailMasked: maskEmail(email), reason: "INVALID_PASSWORD" }
          });
          return null;
        }

        const membership = user.memberships[0];
        await resetLoginFailures(user.id);

        await writeAuditLog({
          outletId: membership.outletId,
          userId: user.id,
          action: "LOGIN_SUCCESS",
          entityType: "User",
          entityId: user.id,
          metadata: { emailMasked: maskEmail(email) }
        });

        return toAuthSessionUser(user, membership);
      }
    }),
    GoogleProvider({
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? ""
    })
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") {
        return true;
      }

      const email = getGoogleEmail(profile, user?.email);
      if (!email) {
        return "/login?error=GoogleNoEmail";
      }

      if (!isGoogleEmailVerified(profile)) {
        return "/login?error=GoogleEmailNotVerified";
      }

      const authUser = await findActiveAuthUserByEmail(email);
      if (!authUser) {
        const registeredUser = await prisma.user.findUnique({
          where: { email },
          select: { id: true, isActive: true }
        });

        return registeredUser ? "/login?error=GoogleAccountInactive" : "/login?error=GoogleAccountNotRegistered";
      }

      await writeAuditLog({
        outletId: authUser.outletId,
        userId: authUser.id,
        action: "LOGIN_SUCCESS",
        entityType: "User",
        entityId: authUser.id,
        metadata: { emailMasked: maskEmail(email), provider: "google" }
      });

      return true;
    },
    async jwt({ token, user, account, profile }) {
      if (user) {
        const authUser =
          account?.provider === "google"
            ? await findActiveAuthUserByEmail(getGoogleEmail(profile, user.email))
            : toAuthUserFromNextAuthUser(user);

        if (!authUser) {
          token.sessionExpired = true;
          return token;
        }

        const sessionWindow = createInternalSessionWindow();
        token.userId = authUser.id;
        token.name = authUser.name;
        token.email = authUser.email;
        token.role = authUser.role;
        token.isSystemAdmin = authUser.isSystemAdmin;
        token.outletId = authUser.outletId;
        token.outletSlug = authUser.outletSlug;
        token.twoFactorRequired = authUser.twoFactorRequired;
        token.twoFactorEnabled = authUser.twoFactorEnabled;
        token.twoFactorVerified = authUser.twoFactorRequired ? false : true;
        token.sessionStartedAt = sessionWindow.sessionStartedAt;
        token.sessionExpiresAt = sessionWindow.sessionExpiresAt;
        token.sessionExpired = false;
        return token;
      }

      if (isInternalSessionExpired(token.sessionExpiresAt)) {
        token.sessionExpired = true;
      }

      return token;
    },
    async session({ session, token }) {
      session.sessionStartedAt = formatSessionTimestamp(token.sessionStartedAt);
      session.sessionExpiresAt = formatSessionTimestamp(token.sessionExpiresAt);
      session.sessionExpired = Boolean(token.sessionExpired) || isInternalSessionExpired(token.sessionExpiresAt);
      session.twoFactorRequired = token.twoFactorRequired !== false;
      session.twoFactorEnabled = Boolean(token.twoFactorEnabled);
      session.twoFactorVerified = Boolean(token.twoFactorVerified);

      if (session.user && token.userId && token.outletId && token.outletSlug && token.role) {
        session.user.id = String(token.userId);
        session.user.role = token.role;
        session.user.isSystemAdmin = Boolean(token.isSystemAdmin);
        session.user.outletId = String(token.outletId);
        session.user.outletSlug = String(token.outletSlug);
        session.user.twoFactorRequired = token.twoFactorRequired !== false;
        session.user.twoFactorEnabled = Boolean(token.twoFactorEnabled);
      }
      return session;
    }
  }
};

type UserWithActiveMembership = NonNullable<Awaited<ReturnType<typeof findActiveUserWithMembership>>>;

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

async function findActiveUserWithMembership(email: string) {
  if (!email) return null;

  return prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        where: { isActive: true },
        include: { outlet: true },
        take: 1
      }
    }
  });
}

async function findActiveAuthUserByEmail(email: string) {
  const user = await findActiveUserWithMembership(email);
  if (!user || !user.isActive || !user.memberships.length) return null;
  return toAuthSessionUser(user, user.memberships[0]);
}

function toAuthSessionUser(user: UserWithActiveMembership, membership: UserWithActiveMembership["memberships"][number]): AuthSessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: membership.role,
    isSystemAdmin: user.isSystemAdmin,
    outletId: membership.outletId,
    outletSlug: membership.outlet.slug,
    twoFactorRequired: user.twoFactorRequired,
    twoFactorEnabled: user.twoFactorEnabled
  };
}

function toAuthUserFromNextAuthUser(user: NextAuthUser) {
  if (!user.role || !user.outletId || !user.outletSlug) return null;

  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email ?? "",
    role: user.role,
    isSystemAdmin: Boolean(user.isSystemAdmin),
    outletId: user.outletId,
    outletSlug: user.outletSlug,
    twoFactorRequired: user.twoFactorRequired !== false,
    twoFactorEnabled: Boolean(user.twoFactorEnabled)
  } satisfies AuthSessionUser;
}

function getGoogleEmail(profile: unknown, fallbackEmail?: string | null) {
  if (isGoogleProfile(profile)) return normalizeEmail(profile.email);
  return normalizeEmail(fallbackEmail);
}

function isGoogleEmailVerified(profile: unknown) {
  if (!isGoogleProfile(profile)) return true;
  return profile.email_verified !== false;
}

function isGoogleProfile(profile: unknown): profile is GoogleProfile {
  return Boolean(profile && typeof profile === "object");
}
