import type { DefaultJWT } from "next-auth/jwt";
import type { User as AppUser } from "@/features/auth/auth.types";

declare module "next-auth" {
  interface Session {
    user?: AppUser;
    authenticated: boolean;
    welcomeBonusCartelasAwarded?: number;
    welcomeBonusDeniedReason?: string | null;
    bonusGranted?: boolean;
    error?: "RefreshAccessTokenError" | "UserBlockedError";
    blockedReason?: string | null;
  }

  interface User extends AppUser {
    accessToken?: string;
    refreshToken?: string;
    deviceId?: string;
    welcomeBonusCartelasAwarded?: number;
    welcomeBonusDeniedReason?: string | null;
    bonusGranted?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    accessToken?: string;
    refreshToken?: string;
    accessTokenExpires?: number;
    deviceId?: string;
    user?: AppUser;
    welcomeBonusCartelasAwarded?: number;
    welcomeBonusDeniedReason?: string | null;
    bonusGranted?: boolean;
    error?: "RefreshAccessTokenError" | "UserBlockedError";
    blockedReason?: string | null;
  }
}
