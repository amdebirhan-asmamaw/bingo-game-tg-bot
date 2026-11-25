import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { User } from "@/features/auth/auth.types";
import {
  extractBackendErrorDetails,
  fetchWithTimeout,
  getBackendApiUrl,
  parseJwtExpiryMs,
  parseTelegramInitDataPayload,
  refreshBackendSessionDetailed,
  unwrapBackendData,
  type BackendAuthPayload,
} from "./backend-fetch";

const PUBLIC_URL =
  process.env.NEXTAUTH_URL ||
  process.env.NEXT_PUBLIC_TMA_URL ||
  "http://localhost:3000";

export const IS_HTTPS_SESSION = PUBLIC_URL.startsWith("https://");

export const SESSION_COOKIE_NAME = IS_HTTPS_SESSION
  ? "__Secure-fb.session-token"
  : "fb.session-token";

export function getNextAuthSecret(): string {
  const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  // Fail closed in production runtime; allow safe fallback during local dev or Next.js build static analysis
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error(
      "NEXTAUTH_SECRET (or AUTH_SECRET) must be set in production environments.",
    );
  }
  return "friends-bingo-dev-nextauth-secret-set-NEXTAUTH_SECRET-in-prod";
}

function throwFromBackendError(
  status: number,
  raw: unknown,
  fallback: string,
): never {
  const err = extractBackendErrorDetails(raw, fallback);
  if (status === 403 && err.code === "USER_BLOCKED") {
    throw new Error(`USER_BLOCKED|${err.reason || err.message}`);
  }
  throw new Error(err.message);
}

function extractDeviceMetaFields(credentials: Record<string, string | undefined>) {
  const platform = credentials.platform?.trim() || undefined;
  const deviceLabel = credentials.deviceLabel?.trim() || undefined;
  const userAgent = credentials.userAgent?.trim() || undefined;
  return {
    ...(platform ? { platform } : {}),
    ...(deviceLabel ? { deviceLabel } : {}),
    ...(userAgent ? { userAgent } : {}),
  };
}

function toSafeUser(user: User): User {
  return {
    id: user.id,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    role: user.role,
    status: user.status,
    gamePushMode: user.gamePushMode,
    telegramId: user.telegramId ?? null,
    telegramUsername: user.telegramUsername ?? null,
    autoMarkGranted: Boolean(user.autoMarkGranted),
    autoBingoGranted: Boolean(user.autoBingoGranted),
    autoMarkEnabled: Boolean(user.autoMarkEnabled),
    autoBingoEnabled: Boolean(user.autoBingoEnabled),
    effectiveAutoMark: user.effectiveAutoMark,
    effectiveAutoBingo: user.effectiveAutoBingo,
    featureSettingsVersion: user.featureSettingsVersion,
    hasPassword: user.hasPassword,
    telegramLinked: Boolean(user.telegramLinked ?? user.telegramId),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    wallet: user.wallet ?? null,
  };
}

export const authOptions: NextAuthOptions = {
  secret: getNextAuthSecret(),
  session: {
    strategy: "jwt",
    maxAge: 90 * 24 * 60 * 60, // 90 days (matches NestJS REFRESH_TOKEN_EXPIRES_DAYS)
  },
  cookies: {
    sessionToken: {
      name: SESSION_COOKIE_NAME,
      options: {
        httpOnly: true,
        sameSite: IS_HTTPS_SESSION ? "none" : "lax",
        path: "/",
        secure: IS_HTTPS_SESSION,
      },
    },
  },
  pages: {
    signIn: "/",
  },
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Phone & Password",
      credentials: {
        phoneNumber: { label: "Phone Number", type: "text" },
        password: { label: "Password", type: "password" },
        deviceId: { label: "Device ID", type: "text" },
        platform: { label: "Platform", type: "text" },
        deviceLabel: { label: "Device Label", type: "text" },
        userAgent: { label: "User Agent", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.phoneNumber || !credentials?.password) {
          throw new Error("Phone number and password are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const response = await fetchWithTimeout(
          `${getBackendApiUrl()}/auth/login`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phoneNumber: credentials.phoneNumber,
              password: credentials.password,
              ...(deviceId ? { deviceId } : {}),
              ...extractDeviceMetaFields(credentials),
            }),
            cache: "no-store",
          },
          15_000,
        );

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throwFromBackendError(response.status, raw, "Invalid phone number or password");
        }

        const data = unwrapBackendData<BackendAuthPayload>(raw);
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid authentication response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
          bonusGranted: data.bonusGranted,
        };
      },
    }),

    CredentialsProvider({
      id: "register",
      name: "Register Account",
      credentials: {
        fullName: { label: "Full Name", type: "text" },
        phoneNumber: { label: "Phone Number", type: "text" },
        password: { label: "Password", type: "password" },
        otp: { label: "OTP", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
        platform: { label: "Platform", type: "text" },
        deviceLabel: { label: "Device Label", type: "text" },
        userAgent: { label: "User Agent", type: "text" },
      },
      async authorize(credentials) {
        if (
          !credentials?.fullName ||
          !credentials?.phoneNumber ||
          !credentials?.password ||
          !credentials?.otp
        ) {
          throw new Error("All registration fields are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const response = await fetchWithTimeout(
          `${getBackendApiUrl()}/auth/register`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fullName: credentials.fullName.trim(),
              phoneNumber: credentials.phoneNumber,
              password: credentials.password,
              otp: credentials.otp.trim(),
              ...(deviceId ? { deviceId } : {}),
              ...extractDeviceMetaFields(credentials),
            }),
            cache: "no-store",
          },
          15_000,
        );

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throwFromBackendError(response.status, raw, "Registration failed");
        }

        const data = unwrapBackendData<BackendAuthPayload>(raw);
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid registration response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
          bonusGranted: data.bonusGranted,
        };
      },
    }),

    CredentialsProvider({
      id: "telegram",
      name: "Telegram Mini App",
      credentials: {
        initData: { label: "Init Data", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
        platform: { label: "Platform", type: "text" },
        deviceLabel: { label: "Device Label", type: "text" },
        userAgent: { label: "User Agent", type: "text" },
      },
      async authorize(credentials) {
        const rawInitData = credentials?.initData?.trim() || "";
        const deviceId = credentials?.deviceId?.trim() || undefined;
        const telegramPayload = rawInitData ? parseTelegramInitDataPayload(rawInitData) : null;

        const requestBody: Record<string, unknown> = {
          ...(deviceId ? { deviceId } : {}),
          ...extractDeviceMetaFields(credentials ?? {}),
        };

        if (rawInitData) {
          requestBody.initData = rawInitData;
        }
        if (telegramPayload) {
          requestBody.telegram = telegramPayload;
        }

        if (!rawInitData && process.env.NODE_ENV !== "production") {
          requestBody.telegram = {
            id: 999999999,
            first_name: "Dev",
            last_name: "Player",
            username: "dev_player",
            photo_url: undefined,
            auth_date: Math.floor(Date.now() / 1000),
            hash: "dev_mock_hash",
          };
        }

        if (!requestBody.initData && !requestBody.telegram) {
          throw new Error("Telegram authentication data is missing");
        }

        const response = await fetchWithTimeout(
          `${getBackendApiUrl()}/auth/telegram/start`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestBody),
            cache: "no-store",
          },
          15_000,
        );

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throwFromBackendError(response.status, raw, "Telegram authentication failed");
        }

        const data = unwrapBackendData<{
          status: "authenticated" | "needs_phone";
          ticket?: string;
          expiresAt?: string;
          accessToken?: string;
          refreshToken?: string;
          user?: User;
          welcomeBonusCartelasAwarded?: number;
          welcomeBonusDeniedReason?: string | null;
          bonusGranted?: boolean;
        }>(raw);

        if (data?.status === "needs_phone" && data.ticket) {
          // Encode challenge ticket so client switches AuthModal to link_phone view
          throw new Error(`NEEDS_PHONE|${data.ticket}|${data.expiresAt || ""}`);
        }

        if (
          data?.status !== "authenticated" ||
          !data.accessToken ||
          !data.refreshToken ||
          !data.user
        ) {
          throw new Error("Unexpected Telegram auth response");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
          bonusGranted: data.bonusGranted,
        };
      },
    }),

    CredentialsProvider({
      id: "telegram-complete",
      name: "Telegram Phone Link",
      credentials: {
        ticket: { label: "Ticket", type: "text" },
        phoneNumber: { label: "Phone Number", type: "text" },
        otp: { label: "OTP", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
        platform: { label: "Platform", type: "text" },
        deviceLabel: { label: "Device Label", type: "text" },
        userAgent: { label: "User Agent", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.ticket || !credentials?.phoneNumber || !credentials?.otp) {
          throw new Error("Ticket, phone number, and OTP are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const response = await fetchWithTimeout(
          `${getBackendApiUrl()}/auth/telegram/complete`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ticket: credentials.ticket,
              phoneNumber: credentials.phoneNumber,
              otp: credentials.otp.trim(),
              ...(deviceId ? { deviceId } : {}),
              ...extractDeviceMetaFields(credentials),
            }),
            cache: "no-store",
          },
          15_000,
        );

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throwFromBackendError(response.status, raw, "Invalid OTP code");
        }

        const data = unwrapBackendData<BackendAuthPayload>(raw);
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid link response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
          bonusGranted: data.bonusGranted,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger, session }) {
      // Initial sign-in: store tokens exclusively inside encrypted HTTP-only NextAuth JWT
      if (user) {
        const {
          accessToken,
          refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason,
          bonusGranted,
          ...safeProfile
        } = user;

        return {
          ...token,
          accessToken,
          refreshToken,
          deviceId,
          accessTokenExpires: accessToken ? parseJwtExpiryMs(accessToken) : Date.now(),
          user: toSafeUser(safeProfile as User),
          welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: welcomeBonusDeniedReason ?? null,
          bonusGranted,
          error: undefined,
          blockedReason: undefined,
        };
      }

      // Allow updating profile metadata via session update({ user })
      if (trigger === "update" && session?.user) {
        return {
          ...token,
          user: toSafeUser(session.user as User),
        };
      }

      // Return current token if access token is still fresh (30s buffer before expiry)
      if (
        token.accessToken &&
        token.accessTokenExpires &&
        Date.now() < token.accessTokenExpires - 30_000
      ) {
        return token;
      }

      // Access token expired or missing: attempt backend refresh rotation
      if (!token.refreshToken) {
        return {
          ...token,
          accessToken: undefined,
          refreshToken: undefined,
          error: "RefreshAccessTokenError",
        };
      }

      const refreshed = await refreshBackendSessionDetailed(token.refreshToken, token.deviceId);
      if (!refreshed.ok) {
        if (refreshed.blocked) {
          return {
            ...token,
            accessToken: undefined,
            refreshToken: undefined,
            error: "UserBlockedError",
            blockedReason: refreshed.reason,
          };
        }
        return {
          ...token,
          accessToken: undefined,
          refreshToken: undefined,
          error: "RefreshAccessTokenError",
        };
      }

      return {
        ...token,
        accessToken: refreshed.data.accessToken,
        refreshToken: refreshed.data.refreshToken,
        accessTokenExpires: parseJwtExpiryMs(refreshed.data.accessToken),
        user: refreshed.data.user ? toSafeUser(refreshed.data.user) : token.user,
        error: undefined,
        blockedReason: undefined,
      };
    },

    async session({ session, token }) {
      // NEVER expose accessToken or refreshToken in the client session object
      const isValid = !token.error && Boolean(token.user && token.accessToken);
      return {
        ...session,
        user: isValid ? token.user : undefined,
        authenticated: isValid,
        welcomeBonusCartelasAwarded: token.welcomeBonusCartelasAwarded,
        welcomeBonusDeniedReason: token.welcomeBonusDeniedReason ?? null,
        bonusGranted: token.bonusGranted,
        error: token.error,
        blockedReason: token.blockedReason ?? null,
      };
    },
  },

  events: {
    async signOut({ token }) {
      if (token?.refreshToken) {
        try {
          await fetchWithTimeout(
            `${getBackendApiUrl()}/auth/logout`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                refreshToken: token.refreshToken,
                ...(token.deviceId ? { deviceId: token.deviceId } : {}),
              }),
            },
            8_000,
          );
        } catch {
          // Best-effort revocation on signOut
        }
      }
    },
  },
};
