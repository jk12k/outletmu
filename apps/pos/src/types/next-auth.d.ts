import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    sessionStartedAt?: string;
    sessionExpiresAt?: string;
    sessionExpired?: boolean;
    twoFactorRequired?: boolean;
    twoFactorEnabled?: boolean;
    twoFactorVerified?: boolean;
    user: {
      id: string;
      outletId: string;
      outletSlug: string;
      role: Role;
      isSystemAdmin: boolean;
      twoFactorRequired: boolean;
      twoFactorEnabled: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
    isSystemAdmin?: boolean;
    outletId?: string;
    outletSlug?: string;
    twoFactorRequired?: boolean;
    twoFactorEnabled?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    outletId?: string;
    outletSlug?: string;
    role?: Role;
    isSystemAdmin?: boolean;
    sessionStartedAt?: number;
    sessionExpiresAt?: number;
    sessionExpired?: boolean;
    twoFactorRequired?: boolean;
    twoFactorEnabled?: boolean;
    twoFactorVerified?: boolean;
  }
}
