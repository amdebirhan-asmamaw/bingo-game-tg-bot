import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { User } from "@/features/auth/auth.types";
import {
  extractBackendErrorMessage,
  getBackendApiUrl,
  parseJwtExpiryMs,
  parseTelegramInitDataPayload,
  refreshBackendSession,
  unwrapBackendData,
  type BackendAuthPayload,
} from "./backend-fetch";
import {
  IS_HTTPS_SESSION,
  SESSION_COOKIE_NAME,
  resolveSessionCookieName,
  resolveSessionCookieOptions,
} from "./session-cookie";

export { IS_HTTPS_SESSION, SESSION_COOKIE_NAME };

export function getNextAuthSecret(): string {
  const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  // Safe development fallback; production deployments must set NEXTAUTH_SECRET
  return "friends-bingo-dev-nextauth-secret-set-NEXTAUTH_SECRET-in-prod";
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
    telegramFirstName: user.telegramFirstName ?? null,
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

export function buildAuthOptions(isHttps = IS_HTTPS_SESSION): NextAuthOptions {
  return {
    secret: getNextAuthSecret(),
    useSecureCookies: isHttps,
    session: {
      strategy: "jwt",
      maxAge: 30 * 24 * 60 * 60, // 30 days (backed by NestJS refresh token)
    },
    cookies: {
      sessionToken: {
        name: resolveSessionCookieName(isHttps),
        options: resolveSessionCookieOptions(isHttps),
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
      },
      async authorize(credentials) {
        if (!credentials?.phoneNumber || !credentials?.password) {
          throw new Error("Phone number and password are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const response = await fetch(`${getBackendApiUrl()}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phoneNumber: credentials.phoneNumber,
            password: credentials.password,
            ...(deviceId ? { deviceId } : {}),
          }),
          cache: "no-store",
        });

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(extractBackendErrorMessage(raw, "Invalid phone number or password"));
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
        const response = await fetch(`${getBackendApiUrl()}/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: credentials.fullName.trim(),
            phoneNumber: credentials.phoneNumber,
            password: credentials.password,
            otp: credentials.otp.trim(),
            ...(deviceId ? { deviceId } : {}),
          }),
          cache: "no-store",
        });

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(extractBackendErrorMessage(raw, "Registration failed"));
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
        };
      },
    }),

    CredentialsProvider({
      id: "telegram",
      name: "Telegram Mini App",
      credentials: {
        initData: { label: "Init Data", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
      },
      async authorize(credentials) {
        const rawInitData = credentials?.initData?.trim() || "";
        const deviceId = credentials?.deviceId?.trim() || undefined;
        const telegramPayload = rawInitData ? parseTelegramInitDataPayload(rawInitData) : null;

        const requestBody: {
          initData?: string;
          telegram?: NonNullable<ReturnType<typeof parseTelegramInitDataPayload>>;
          deviceId?: string;
        } = {};

        if (deviceId) {
          requestBody.deviceId = deviceId;
        }
        if (rawInitData) {
          requestBody.initData = rawInitData;
        }
        if (telegramPayload) {
          requestBody.telegram = telegramPayload;
        }

        if (!requestBody.initData && !requestBody.telegram) {
          throw new Error("Open Friends Bingo inside Telegram to use Telegram sign-in.");
        }

        const response = await fetch(`${getBackendApiUrl()}/auth/telegram/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          cache: "no-store",
        });

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(extractBackendErrorMessage(raw, "Telegram authentication failed"));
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
      },
      async authorize(credentials) {
        if (!credentials?.ticket || !credentials?.phoneNumber || !credentials?.otp) {
          throw new Error("Ticket, phone number, and OTP are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const response = await fetch(`${getBackendApiUrl()}/auth/telegram/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticket: credentials.ticket,
            phoneNumber: credentials.phoneNumber,
            otp: credentials.otp.trim(),
            ...(deviceId ? { deviceId } : {}),
          }),
          cache: "no-store",
        });

        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(extractBackendErrorMessage(raw, "Invalid OTP code"));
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
          error: undefined,
        };
      }

      // Allow updating profile metadata via session update()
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

      const refreshed = await refreshBackendSession(token.refreshToken, token.deviceId);
      if (!refreshed) {
        return {
          ...token,
          accessToken: undefined,
          refreshToken: undefined,
          error: "RefreshAccessTokenError",
        };
      }

      return {
        ...token,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken,
        accessTokenExpires: parseJwtExpiryMs(refreshed.accessToken),
        user: refreshed.user ? toSafeUser(refreshed.user) : token.user,
        error: undefined,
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
        error: token.error,
      };
    },
  },

  events: {
    async signOut({ token }) {
      if (token?.refreshToken) {
        try {
          await fetch(`${getBackendApiUrl()}/auth/logout`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              refreshToken: token.refreshToken,
              ...(token.deviceId ? { deviceId: token.deviceId } : {}),
            }),
          });
        } catch {
          // Best-effort revocation on signOut
        }
      }
    },
  },
  };
}

export const authOptions: NextAuthOptions = buildAuthOptions(IS_HTTPS_SESSION);
